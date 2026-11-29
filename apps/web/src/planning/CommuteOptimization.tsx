/**
 * @module CommuteOptimization
 * @description Displays daily commute operational CO2e proxy estimates and lower-emission
 * transit comparisons for a household member inside the Routine Planner.
 */
import { emissionFactors, tripEmissions, type Member } from '@aerosathi/contracts';

const formatted = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });

/**
 * Renders a round-trip operational CO2e proxy summary for a member with a configured commute.
 * Uses UK DESNZ 2026 proxy factors with explicit regional applicability disclosures.
 */
export function CommuteOptimization({ member }: { member: Member }) {
  if (member.commuteMode === 'none' || member.distanceKm === null) return null;
  const roundTripKm = member.distanceKm * 2;
  const mappedMode =
    member.commuteMode === 'public_transit'
      ? 'bus'
      : member.commuteMode === 'walk' ||
          member.commuteMode === 'cycle' ||
          member.commuteMode === 'car'
        ? member.commuteMode
        : null;
  const currentEmissions = mappedMode
    ? tripEmissions(
        {
          mode: mappedMode,
          distanceKm: roundTripKm,
          durationMinutes: 60,
          occupancy: 1,
          convenience: 'unspecified',
          outdoorMinutes: null,
        },
        true,
      )
    : null;
  const busEmissions = tripEmissions(
    {
      mode: 'bus',
      distanceKm: roundTripKm,
      durationMinutes: 60,
      occupancy: 1,
      convenience: 'unspecified',
      outdoorMinutes: null,
    },
    true,
  );
  return (
    <section className="panel" aria-label="Daily commute carbon context">
      <h3>Daily commute emissions context</h3>
      <p>
        Round-trip distance: <strong>{formatted.format(roundTripKm)} km</strong> (mode:{' '}
        {member.commuteMode.replace('_', ' ')}).
      </p>
      {currentEmissions !== null ? (
        <p>
          Estimated round-trip operational proxy:{' '}
          <strong>{formatted.format(currentEmissions)} kg CO2e</strong> (estimated ·{' '}
          {mappedMode === 'walk' || mappedMode === 'cycle'
            ? 'zero tailpipe emissions'
            : emissionFactors.car.region}
          ).
          {mappedMode === 'car' && busEmissions !== null && (
            <>
              {' '}
              Switching to bus proxy is estimated at{' '}
              <strong>{formatted.format(busEmissions)} kg CO2e</strong> (~
              {formatted.format(currentEmissions - busEmissions)} kg CO2e lower), though outdoor
              wait exposure depends on local conditions.
            </>
          )}
        </p>
      ) : (
        <p>
          No standard emission factor is configured for this mode. Compare specific trips and
          exposure tradeoffs in <a href="/smart-commute">Smart Commute</a>.
        </p>
      )}
      <p className="small">
        Proxy factors exclude upstream fuel and vehicle manufacture; compare outdoor exposure
        separately in <a href="/smart-commute">Smart Commute</a>.
      </p>
    </section>
  );
}
