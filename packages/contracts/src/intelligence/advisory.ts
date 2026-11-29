import { indianCategory } from './cpcb-aqi.js';

export function householdAdvisory(
  value: number | null,
  sensitiveHousehold: boolean,
  fresh: boolean,
) {
  const category = value === null || !fresh ? null : indianCategory(value);
  if (!category || value === null)
    return {
      level: 'insufficient',
      message: 'Check a current local air-quality bulletin before planning outdoor activity.',
    } as const;
  if (value > 300 || (sensitiveHousehold && value > 200))
    return {
      level: 'high_caution',
      message:
        'Consider postponing strenuous outdoor activity and follow local public health guidance.',
    } as const;
  if (value > 200 || (sensitiveHousehold && value > 100))
    return {
      level: 'caution',
      message: 'Consider shortening or rescheduling strenuous outdoor activity.',
    } as const;
  return {
    level: 'check_conditions',
    message: 'Check conditions close to departure and account for individual sensitivity.',
  } as const;
}
