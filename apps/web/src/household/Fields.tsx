import { useId } from 'react';
import { useLanguage } from '../locale-core';

export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  required,
}: {
  label: string;
  value: T | '';
  options: Record<T, string>;
  onChange: (value: T) => void;
  required?: boolean;
}) {
  const id = useId();
  const { t } = useLanguage();
  return (
    <label className="household-field" htmlFor={id}>
      {t(label)}
      <select
        id={id}
        value={value}
        required={required}
        onChange={(event) => {
          const next = event.currentTarget.value;
          if (Object.hasOwn(options, next)) onChange(next as T);
        }}
      >
        {value === '' && (
          <option value="" disabled>
            {t('Choose an option')}
          </option>
        )}
        {(Object.keys(options) as T[]).map((key) => (
          <option key={key} value={key}>
            {t(options[key])}
          </option>
        ))}
      </select>
    </label>
  );
}
