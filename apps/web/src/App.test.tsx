import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from './Workspace';
import { pages } from './routes';
import { CommuteOptimization } from './planning/CommuteOptimization';
import { LanguageProvider } from './locale';
import { PanelState, Readings, Sources } from './environment/panels';
import {
  AQIBadge,
  DataUnavailable,
  EmptyState,
  ErrorState,
  ForecastChart,
  FreshnessIndicator,
  LoadingSkeleton,
  PollutantCard,
  RecommendationCard,
  SelectField,
} from './components';

describe('App', () => {
  it('is a component without fabricating environmental values', () => {
    const html = renderToStaticMarkup(<App pathname="/" />);
    expect(html).toContain('Understand the air.');
    expect(html).toContain('header-navigation');
    expect(html).not.toContain('See environmental data sources');
  });

  it.each(pages)(
    'renders %s with the active navigation link and pending status',
    (title, slug, pending) => {
      const html = renderToStaticMarkup(<App pathname={'/' + slug} />);
      expect(html).toContain(`<h1>${slug === 'dashboard' ? 'Delhi' : title}</h1>`);
      expect(html).toContain('aria-current="page"');
      if (['dashboard', 'air-quality', 'forecast', 'pollution-map'].includes(slug)) {
        expect(html).toContain('Search for a city');
      } else if (['my-family', 'settings'].includes(slug)) {
        expect(html).toContain('Loading households');
      } else if (slug === 'routine-planner') {
        expect(html).toContain('Loading local household schedules');
      } else if (slug === 'indoor-air') {
        expect(html).toContain('Purifier sizing calculator');
      } else if (slug === 'smart-commute') {
        expect(html).toContain('Compare one-way trips');
      } else if (slug === 'what-if') {
        expect(html).toContain('Choose what to change');
      } else if (slug === 'smog-intelligence') {
        expect(html).toContain('Regional environmental context');
      } else if (slug === 'my-impact') {
        expect(html).toContain('Completed activity log');
      } else if (slug === 'community') {
        expect(html).toContain('Share a count voluntarily');
      } else if (slug === 'assistant') {
        expect(html).toContain('Ask about air quality');
      } else if (slug === 'alerts') {
        expect(html).toContain('Notification center');
      } else if (slug === 'data-sources') expect(html).toContain('Environmental providers');
      else expect(html).toContain(pending);
    },
  );

  it('handles an unknown route', () => {
    expect(renderToStaticMarkup(<App pathname="/missing" />)).toContain('Page not found');
  });

  it('labels the supplied AQI standard and handles an empty forecast', () => {
    expect(renderToStaticMarkup(<AQIBadge standard="US" value={5} category="Good" />)).toContain(
      'US AQI',
    );
    expect(
      renderToStaticMarkup(
        <ForecastChart title="PM2.5" unit="µg/m³" points={[]}>
          {null}
        </ForecastChart>,
      ),
    ).toContain('No forecast values');
  });

  it('renders all five UI states and provenance primitives accessibly', () => {
    expect(renderToStaticMarkup(<LoadingSkeleton label="Loading" />)).toContain('role="status"');
    expect(renderToStaticMarkup(<EmptyState title="Empty" description="None" />)).toContain('None');
    const errorHtml = renderToStaticMarkup(
      <ErrorState title="Failed" description="Try again" onRetry={() => undefined} />,
    );
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('Retry');
    expect(renderToStaticMarkup(<DataUnavailable description="Pending" />)).toContain(
      'Unavailable',
    );
    expect(
      renderToStaticMarkup(<FreshnessIndicator timestamp="2026-11-30T00:00:00Z" cached />),
    ).toContain('Cached');
    expect(
      renderToStaticMarkup(
        <PollutantCard name="PM2.5" value={42} unit="µg/m³">
          <span>Observed</span>
        </PollutantCard>,
      ),
    ).toContain('42 µg/m³');
    expect(
      renderToStaticMarkup(
        <RecommendationCard
          title="Shift walk"
          description="Move to morning"
          impact="Lower exposure"
        />,
      ),
    ).toContain('Lower exposure');
    expect(
      renderToStaticMarkup(
        <SelectField label="Assistant mode" value="chat" onChange={() => undefined}>
          <option value="chat">Chat</option>
        </SelectField>,
      ),
    ).toContain('<label');
  });

  it('renders CommuteOptimization for car, walk, none, and unconfigured modes', () => {
    const base = {
      ageGroup: 'adult' as const,
      sensitivity: 'standard' as const,
      occupation: 'indoor_office' as const,
      activities: [],
    };
    expect(
      renderToStaticMarkup(
        <CommuteOptimization member={{ ...base, commuteMode: 'none', distanceKm: null }} />,
      ),
    ).toBe('');
    const carHtml = renderToStaticMarkup(
      <CommuteOptimization member={{ ...base, commuteMode: 'car', distanceKm: 10 }} />,
    );
    expect(carHtml).toContain('20 km');
    expect(carHtml).toContain('Switching to bus proxy');
    expect(
      renderToStaticMarkup(
        <CommuteOptimization member={{ ...base, commuteMode: 'walk', distanceKm: 2 }} />,
      ),
    ).toContain('zero tailpipe emissions');
    expect(
      renderToStaticMarkup(
        <CommuteOptimization member={{ ...base, commuteMode: 'motorcycle', distanceKm: 5 }} />,
      ),
    ).toContain('No standard emission factor is configured');
  });

  it('renders PanelState, Readings, and Sources across empty, loading, and error states', () => {
    const baseQuery = {
      isPending: false,
      isError: false,
      data: undefined,
      error: null,
      refetch: async () => undefined,
    };
    expect(
      renderToStaticMarkup(
        <LanguageProvider>
          <PanelState query={{ ...baseQuery, isPending: true }} label="weather" />
        </LanguageProvider>,
      ),
    ).toContain('role="status"');
    expect(
      renderToStaticMarkup(
        <LanguageProvider>
          <PanelState query={{ ...baseQuery, isError: true }} label="weather" />
        </LanguageProvider>,
      ),
    ).toContain('Retry');
    expect(
      renderToStaticMarkup(
        <LanguageProvider>
          <Readings data={[]} timezone="Asia/Kolkata" />
        </LanguageProvider>,
      ),
    ).toContain('No readings returned.');
    expect(
      renderToStaticMarkup(
        <LanguageProvider>
          <Sources data={[]} timezone="Asia/Kolkata" />
        </LanguageProvider>,
      ),
    ).toContain('Source and freshness details appear');
  });
});
