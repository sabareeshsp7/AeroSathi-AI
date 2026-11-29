import type { Household } from '@aerosathi/contracts';
import { householdSummary, memberAdvisories } from './advisories';
import {
  activityLabels,
  ageLabels,
  commuteLabels,
  languageLabels,
  occupationLabels,
  purifierLabels,
  sensitivityLabels,
  ventilationLabels,
} from './copy';

export function ProfileCards({ profile }: { profile: Household }) {
  const summary = householdSummary(profile);
  return (
    <>
      <section className="panel">
        <h2>Household summary</h2>
        <p>
          {profile.city} · {profile.members.length}{' '}
          {profile.members.length === 1 ? 'member' : 'members'} · {languageLabels[profile.language]}
        </p>
        <dl className="household-facts">
          <div>
            <dt>Age groups</dt>
            <dd>
              {summary.counts.child} children · {summary.counts.adult} adults ·{' '}
              {summary.counts.senior} seniors
            </dd>
          </div>
          <div>
            <dt>Weekly commitments</dt>
            <dd>
              {summary.fixedActivities} fixed · {summary.flexibleActivities} flexible
            </dd>
          </div>
          <div>
            <dt>Home environment</dt>
            <dd>
              {ventilationLabels[profile.home.ventilation]} · Air purifier:{' '}
              {purifierLabels[profile.home.purifier].toLowerCase()}
            </dd>
          </div>
        </dl>
        {summary.homeNotes.length > 0 && (
          <ul>
            {summary.homeNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}
        <p>
          Planning suggestions are based on local profile preferences.{' '}
          <a href="/dashboard">Check environmental conditions</a> before acting.
        </p>
      </section>
      <section className="household-advisories" aria-label="Individual advisories">
        {profile.members.map((member, index) => (
          <article className="panel" key={index}>
            <h3>
              Member {index + 1} · {ageLabels[member.ageGroup]}
            </h3>
            <p>
              {sensitivityLabels[member.sensitivity]}
              {member.occupation !== 'unspecified'
                ? ` · ${occupationLabels[member.occupation]}`
                : ''}
              {' · '}
              {commuteLabels[member.commuteMode]}
              {member.distanceKm !== null ? ` · ${member.distanceKm} km one way` : ''}
            </p>
            {member.activities.length > 0 && (
              <p>
                Activities:{' '}
                {[
                  ...new Set(member.activities.map((activity) => activityLabels[activity.kind])),
                ].join(', ')}
              </p>
            )}
            <ul>
              {memberAdvisories(member).map((advice) => (
                <li key={advice}>{advice}</li>
              ))}
            </ul>
          </article>
        ))}
      </section>
    </>
  );
}
