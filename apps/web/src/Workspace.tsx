import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { DataUnavailable, PageHeader } from './components';
import { groups, pages } from './routes';
import { EnvironmentalDashboard } from './environment/Dashboard';
import { Households } from './household/Households';
import { Assistant } from './assistant/Assistant';
import { PlanningShell } from './planning/PlanningShell';
import { Routine } from './planning/Routine';
import { Indoor } from './planning/Indoor';
import { Commute } from './transport/Commute';
import { Simulator } from './transport/Simulator';
import { Smog } from './intelligence/Smog';
import { Impact } from './intelligence/Impact';
import { Community } from './intelligence/Community';
import { LanguagePicker, LanguageProvider } from './locale';
import { useLanguage } from './locale-core';
import { Alerts, AlertsRuntime } from './alerts/Alerts';
import { InstallApp, OfflineStatus } from './pwa';
const Demo = lazy(() => import('./demo/Demo').then(({ Demo }) => ({ default: Demo })));

function Brand() {
  return (
    <a className="brand" href="/">
      <b aria-hidden="true">A</b> AeroSathi AI
    </a>
  );
}

function Navigation({ slug, explore }: { slug: string; explore: boolean }) {
  const { t } = useLanguage();
  return (
    <div className="dropdown-links">
      {groups
        .filter((group) => explore === (group.name === 'Explore'))
        .map((group) => (
          <section key={group.name}>
            <p className="eyebrow">{t(group.name)}</p>
            {group.pages.map(([name, path]) => (
              <a key={path} href={'/' + path} aria-current={slug === path ? 'page' : undefined}>
                {t(name)}
              </a>
            ))}
          </section>
        ))}
    </div>
  );
}

const environmentalViews = ['dashboard', 'air-quality', 'forecast', 'pollution-map'];

function AppHeader({ slug }: { slug: string }) {
  const { t } = useLanguage();
  const trigger = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState<'explore' | 'more' | null>(null);
  useEffect(() => {
    if (!expanded) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Element && !event.target.closest('.header-dropdown'))
        setExpanded(null);
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExpanded(null);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', keyboard);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', keyboard);
    };
  }, [expanded]);
  function dropdown(name: 'explore' | 'more') {
    const label = t(name === 'explore' ? 'Explore' : 'More');
    return (
      <div className="header-dropdown">
        <button
          className="header-action"
          type="button"
          aria-expanded={expanded === name}
          aria-controls={name + '-links'}
          onClick={(event) => {
            trigger.current = event.currentTarget;
            setExpanded(expanded === name ? null : name);
          }}
        >
          {label} <span aria-hidden="true">⌄</span>
        </button>
        <div className="header-dropdown-panel" id={name + '-links'} hidden={expanded !== name}>
          <Navigation slug={slug} explore={name === 'explore'} />
        </div>
      </div>
    );
  }
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Brand />
        <nav className="header-navigation" aria-label={t('Workspace')}>
          {dropdown('explore')}
          <a href="/routine-planner" aria-current={slug === 'routine-planner' ? 'page' : undefined}>
            {t('AI Routine Planner')}
          </a>
          <a href="/assistant" aria-current={slug === 'assistant' ? 'page' : undefined}>
            {t('AI Assistant')}
          </a>
          {dropdown('more')}
        </nav>
        <div className="header-tools">
          <LanguagePicker />
          <a
            className="header-alerts"
            href="/alerts"
            aria-label={t('Notifications')}
            aria-current={slug === 'alerts' ? 'page' : undefined}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
            </svg>
          </a>
        </div>
      </div>
    </header>
  );
}

function Workspace({ slug }: { slug: string }) {
  const { t } = useLanguage();
  const environmental = environmentalViews.includes(slug);
  const household = slug === 'my-family' || slug === 'settings';
  const assistant = slug === 'assistant' || slug === 'routine-planner' || slug === 'indoor-air';
  const [title, , description] = pages.find((page) => page[1] === slug) ?? [
    'Page not found',
    '',
    'Choose a page from the workspace navigation.',
  ];
  return (
    <div className="workspace">
      <div className="workspace-body">
        <AppHeader slug={slug} />
        <main id="main" tabIndex={-1} className="content">
          {slug !== 'dashboard' && <PageHeader title={t(title)} />}
          <OfflineStatus />
          {slug === 'settings' && <InstallApp />}
          {slug === 'data-sources' && (
            <section className="panel">
              <h2>{t('Environmental providers')}</h2>
              <p>Station observations and modeled forecasts have separate labels and timestamps.</p>
              <div className="row">
                {['CPCB via Data.gov.in', 'OpenAQ', 'Open-Meteo', 'NASA FIRMS'].map((source) => (
                  <span className="badge" key={source}>
                    {source}
                  </span>
                ))}
              </div>
              <p id="map-attribution">
                Map data © OpenStreetMap contributors. Open Database License.
              </p>
            </section>
          )}
          {environmental ? (
            <EnvironmentalDashboard view={slug} />
          ) : household ? (
            <Households privacyOnly={slug === 'settings'} />
          ) : slug === 'routine-planner' ? (
            <PlanningShell>
              <Routine />
            </PlanningShell>
          ) : slug === 'indoor-air' ? (
            <PlanningShell>
              <Indoor />
            </PlanningShell>
          ) : slug === 'smart-commute' ? (
            <PlanningShell>
              <Commute />
            </PlanningShell>
          ) : slug === 'what-if' ? (
            <PlanningShell>
              <Simulator />
            </PlanningShell>
          ) : slug === 'smog-intelligence' ? (
            <PlanningShell>
              <Smog />
            </PlanningShell>
          ) : slug === 'my-impact' ? (
            <PlanningShell>
              <Impact />
            </PlanningShell>
          ) : slug === 'community' ? (
            <PlanningShell>
              <Community />
            </PlanningShell>
          ) : assistant ? (
            <Assistant />
          ) : slug === 'alerts' ? (
            <Alerts />
          ) : slug === 'data-sources' ? (
            <a href="/dashboard">View source and freshness details on the dashboard</a>
          ) : (
            <DataUnavailable description={description} />
          )}
        </main>
      </div>
    </div>
  );
}

function Landing() {
  const { t } = useLanguage();
  return (
    <>
      <AppHeader slug="" />
      <main id="main" tabIndex={-1} className="landing">
        <OfflineStatus />
        <section className="hero">
          <div>
            <p className="eyebrow">{t('Urban air quality assistant')}</p>
            <h1>
              {t('Understand the air.')}
              <br />
              {t('Plan your day.')}
            </h1>
            <p>Explore local air quality and plan around pollution with your household in mind.</p>
            <div className="row landing-actions">
              <a className="button primary" href="/dashboard">
                {t('Open dashboard')} →
              </a>
              <a className="button" href="/demo">
                Open illustrative demo
              </a>
            </div>
          </div>
        </section>
        <section className="features" aria-label="Explore AeroSathi">
          {pages
            .filter(([, path]) => ['air-quality', 'forecast', 'my-family'].includes(path))
            .map(([title, path, description]) => (
              <article className="panel" key={path}>
                <h2>
                  <a href={'/' + path}>{t(title)} →</a>
                </h2>
                <p>{description}</p>
              </article>
            ))}
        </section>
      </main>
    </>
  );
}

function LocalizedApp({ pathname }: { pathname: string }) {
  const slug = pathname.replace(/^\/|\/$/g, '');
  const { t } = useLanguage();
  return (
    <>
      <a className="skip" href="#main">
        {t('Skip to content')}
      </a>
      {slug === 'demo' ? (
        <Suspense
          fallback={
            <main id="main" role="status">
              Loading illustrative demo…
            </main>
          }
        >
          <Demo />
        </Suspense>
      ) : (
        <>
          <AlertsRuntime />
          {slug ? <Workspace slug={slug} /> : <Landing />}
        </>
      )}
    </>
  );
}

class AppErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <main id="main" className="content" role="alert">
          <section className="panel">
            <h1>Something went wrong</h1>
            <p>An unexpected display error occurred. Reload the page or return to the dashboard.</p>
            <div className="row">
              <a className="button primary" href="/dashboard">
                Open dashboard
              </a>
              <button
                type="button"
                className="button"
                onClick={() => this.setState({ hasError: false })}
              >
                Try again
              </button>
            </div>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

export function App({ pathname = window.location.pathname }: { pathname?: string }) {
  return (
    <AppErrorBoundary>
      <LanguageProvider>
        <LocalizedApp pathname={pathname} />
      </LanguageProvider>
    </AppErrorBoundary>
  );
}
