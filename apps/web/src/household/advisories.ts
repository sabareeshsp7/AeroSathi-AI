import type { Household, Member } from '@aerosathi/contracts';

export function memberAdvisories(member: Member) {
  const advice: string[] = [];
  if (member.ageGroup === 'child')
    advice.push('Check local air conditions before school travel and outdoor play.');
  if (member.ageGroup === 'senior')
    advice.push('Check local conditions before outings and keep a backup plan for flexible trips.');
  if (member.sensitivity === 'extra_caution')
    advice.push('Use your extra-caution preference when comparing outdoor time windows.');
  if (member.occupation === 'outdoor_worker')
    advice.push(
      'Outdoor work increases time spent in ambient air; check hourly conditions and take indoor breaks when available.',
    );
  if (member.activities.some((activity) => activity.kind === 'exercise'))
    advice.push('Compare the forecast around exercise time and keep an indoor alternative.');
  if (member.activities.some((activity) => activity.flexibility === 'fixed'))
    advice.push(
      'Check conditions before fixed commitments so you have time to adjust how you travel.',
    );
  if (member.commuteMode === 'walk' || member.commuteMode === 'cycle')
    advice.push('Compare travel times and alternatives before starting an active commute.');
  return advice.length
    ? advice
    : [
        'Check current conditions before outdoor activities. Add routine details for more tailored planning notes.',
      ];
}

export function householdSummary(profile: Household) {
  const counts = { child: 0, adult: 0, senior: 0 };
  let flexibleActivities = 0;
  let fixedActivities = 0;
  for (const member of profile.members) {
    counts[member.ageGroup]++;
    for (const activity of member.activities) {
      if (activity.flexibility === 'flexible') flexibleActivities++;
      else fixedActivities++;
    }
  }
  const homeNotes: string[] = [];
  if (profile.home.smokeSources.length)
    homeNotes.push('Review ways to reduce the indoor smoke sources selected in this profile.');
  if (profile.home.ventilation === 'limited')
    homeNotes.push(
      'Review ventilation options and check outdoor conditions before airing out rooms.',
    );
  if (profile.home.purifier === 'available')
    homeNotes.push('Keep the purifier filter maintenance schedule handy.');
  return { counts, flexibleActivities, fixedActivities, homeNotes };
}
