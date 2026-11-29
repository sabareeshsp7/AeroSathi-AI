import { z } from 'zod';
import { Citation, AiTopic, type AiTopic as Topic } from '../../../../packages/contracts/src/ai.js';

const Document = Citation.extend({ content: z.string(), tags: z.array(AiTopic) });
const documents = z.array(Document).parse([
  {
    id: 'epa-home-filtration',
    title: 'US EPA Guide to Air Cleaners in the Home',
    url: 'https://www.epa.gov/indoor-air-quality-iaq/guide-air-cleaners-home',
    reviewedOn: '2026-11-29',
    geography: 'United States',
    tags: ['indoor'],
    content:
      'Select particle filtration with a clean-air delivery rate suitable for the room. Change filters as instructed and avoid air cleaners that intentionally generate ozone.',
  },
  {
    id: 'epa-cleaner-room',
    title: 'US EPA How to Create a Cleaner Air Room at Home',
    url: 'https://www.epa.gov/wildfires/how-create-cleaner-air-room-home',
    reviewedOn: '2026-11-29',
    geography: 'United States',
    tags: ['indoor'],
    content:
      'During outdoor smoke episodes, reduce activities that generate indoor particles and use room-sized particle filtration where available. Consider indoor heat and safety when reducing outdoor smoke entry.',
  },
  {
    id: 'cpcb-national-aqi',
    title: 'CPCB National Air Quality Index',
    url: 'https://www.cpcb.nic.in/displaypdf.php?id=bmF0aW9uYWwtYWlyLXF1YWxpdHktaW5kZXgvQWJvdXRfQVFJLnBkZg',
    reviewedOn: '2026-11-29',
    geography: 'India',
    tags: ['aqi', 'outdoor'],
    content:
      'India uses a location-specific AQI based on pollutant sub-indices and qualifying averaged station readings. Compare index standards, dates and sources before interpreting a value.',
  },
  {
    id: 'who-personal-interventions',
    title: 'WHO: Air pollution personal interventions and risk communication',
    url: 'https://www.who.int/news-room/questions-and-answers/item/air-pollution-personal-interventions-and-risk-communication',
    reviewedOn: '2026-11-29',
    geography: 'Global',
    tags: ['outdoor', 'schedule', 'commute', 'indoor'],
    content:
      'Changing when or where outdoor activities take place can change exposure. Indoor benefit depends on indoor pollution sources and outdoor infiltration. Individual choices complement emission reduction at the source.',
  },
  {
    id: 'india-ncdc-air-advisory',
    title: 'India NCDC: Health Advisory on Air Pollution',
    url: 'https://ncdc.mohfw.gov.in/uploads/pdf/Enclosure%201.%20DO%20letter%20from%20Secretary%2C%20DoHFW%20to%20CS_AP%20Advisory_2025.pdf',
    reviewedOn: '2026-11-29',
    geography: 'India',
    tags: ['outdoor', 'schedule', 'aqi', 'commute', 'indoor'],
    content:
      'Consult local air quality information and adapt outdoor exertion as conditions change. Reduce indoor sources of smoke and use appropriate filtration and ventilation.',
  },
  {
    id: 'epa-indoor-air',
    title: 'US EPA: Improving Indoor Air Quality',
    url: 'https://www.epa.gov/indoor-air-quality-iaq/improving-indoor-air-quality',
    reviewedOn: '2026-11-29',
    geography: 'United States',
    tags: ['indoor'],
    content:
      'Reducing indoor emissions is generally the first step. Ventilation can dilute indoor pollutants when incoming air is suitable. Filtration is a supplement and performance varies by equipment and pollutant.',
  },
]);

export function retrieveKnowledge(topic: Topic, required: readonly string[]) {
  return documents
    .filter((doc) => doc.tags.includes(topic) || required.includes(doc.id))
    .sort(
      (a, b) =>
        Number(required.includes(b.id)) - Number(required.includes(a.id)) ||
        a.id.localeCompare(b.id),
    );
}
