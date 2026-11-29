import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from './Workspace';
import { pages } from './routes';
import { AQIBadge, ForecastChart } from './components';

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
});
