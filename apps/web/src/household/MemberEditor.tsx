import { MAX_ACTIVITIES, type Activity, type Member } from '@aerosathi/contracts';
import { Choice } from './Fields';
import {
  activityLabels,
  ageLabels,
  commuteLabels,
  dayLabels,
  flexibilityLabels,
  occupationLabels,
  sensitivityLabels,
} from './copy';

export type DraftMember = Omit<Member, 'ageGroup'> & { ageGroup: Member['ageGroup'] | '' };
const newActivity: Activity = {
  kind: 'work',
  days: 'weekdays',
  start: '09:00',
  durationMinutes: 60,
  flexibility: 'fixed',
};

export function MemberEditor({
  member,
  index,
  update,
  remove,
}: {
  member: DraftMember;
  index: number;
  update: (member: DraftMember) => void;
  remove?: () => void;
}) {
  function updateActivity(activityIndex: number, changed: Partial<Activity>) {
    update({
      ...member,
      activities: member.activities.map((item, i) =>
        i === activityIndex ? { ...item, ...changed } : item,
      ),
    });
  }
  return (
    <fieldset className="household-member">
      <legend>Member {index + 1}</legend>
      <div className="household-grid">
        <Choice
          label="Age group"
          value={member.ageGroup}
          options={ageLabels}
          required
          onChange={(ageGroup) => update({ ...member, ageGroup })}
        />
        <Choice
          label="Pollution sensitivity preference"
          value={member.sensitivity}
          options={sensitivityLabels}
          onChange={(sensitivity) => update({ ...member, sensitivity })}
        />
        <Choice
          label="Occupation / daily setting"
          value={member.occupation}
          options={occupationLabels}
          onChange={(occupation) => update({ ...member, occupation })}
        />
        <Choice
          label="Commuting mode"
          value={member.commuteMode}
          options={commuteLabels}
          onChange={(commuteMode) =>
            update({
              ...member,
              commuteMode,
              distanceKm: commuteMode === 'none' ? null : member.distanceKm,
            })
          }
        />
        {member.commuteMode !== 'none' && (
          <label className="household-field">
            Approximate one-way distance (km)
            <input
              type="number"
              min="0.1"
              max="500"
              step="any"
              required
              value={member.distanceKm ?? ''}
              onChange={(event) =>
                update({
                  ...member,
                  distanceKm: event.target.value === '' ? null : event.target.valueAsNumber,
                })
              }
            />
          </label>
        )}
      </div>
      <div className="household-activities">
        <h3>Weekly activities</h3>
        <p>Use approximate local times for school, work, exercise, and other commitments.</p>
        {member.activities.map((activity, activityIndex) => (
          <fieldset key={activityIndex} className="activity">
            <legend>Activity {activityIndex + 1}</legend>
            <div className="household-grid">
              <Choice
                label="Activity type"
                value={activity.kind}
                options={activityLabels}
                onChange={(kind) => updateActivity(activityIndex, { kind })}
              />
              <Choice
                label="Days"
                value={activity.days}
                options={dayLabels}
                onChange={(days) => updateActivity(activityIndex, { days })}
              />
              <label className="household-field">
                Local start time
                <input
                  type="time"
                  required
                  value={activity.start}
                  onChange={(event) => updateActivity(activityIndex, { start: event.target.value })}
                />
              </label>
              <label className="household-field">
                Duration (minutes)
                <input
                  type="number"
                  min="5"
                  max="1440"
                  required
                  value={activity.durationMinutes || ''}
                  onChange={(event) =>
                    updateActivity(activityIndex, {
                      durationMinutes: event.target.value === '' ? 0 : event.target.valueAsNumber,
                    })
                  }
                />
              </label>
              <Choice
                label="Timing flexibility"
                value={activity.flexibility}
                options={flexibilityLabels}
                onChange={(flexibility) => updateActivity(activityIndex, { flexibility })}
              />
            </div>
            <button
              className="button"
              type="button"
              onClick={() =>
                update({
                  ...member,
                  activities: member.activities.filter((_, i) => i !== activityIndex),
                })
              }
            >
              Remove activity {activityIndex + 1}
            </button>
          </fieldset>
        ))}
        {member.activities.length < MAX_ACTIVITIES && (
          <button
            className="button"
            type="button"
            onClick={() => update({ ...member, activities: [...member.activities, newActivity] })}
          >
            Add activity
          </button>
        )}
      </div>
      {remove && (
        <button className="button danger" type="button" onClick={remove}>
          Remove member {index + 1}
        </button>
      )}
    </fieldset>
  );
}
