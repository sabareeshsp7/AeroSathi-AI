import { useState, type FormEvent } from 'react';
import { HouseholdBasics } from '@aerosathi/contracts';
import { LoadingSkeleton } from '../components';
import type { useTransportForecast } from './data';

export function ForecastInput({ city, load }: { city: string; load: (city: string) => void }) {
  const [input, setInput] = useState(city);
  const [invalid, setInvalid] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = HouseholdBasics.shape.city.safeParse(input);
    setInvalid(!result.success);
    if (result.success) load(result.data);
  }
  return (
    <form className="row" onSubmit={submit}>
      <label className="household-field">
        Forecast city
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="e.g. Delhi"
          required
          maxLength={80}
        />
      </label>
      <button className="button" type="submit">
        Load city forecast
      </button>
      {invalid && <p role="alert">Enter an Indian city name without an address.</p>}
    </form>
  );
}

export function ForecastState({
  data,
  city,
}: {
  data: ReturnType<typeof useTransportForecast>;
  city: string;
}) {
  return (
    <>
      {data.pending && <LoadingSkeleton label="Loading regional forecast" />}
      {(data.broken || data.missingLocation) && (
        <p role="status">
          A regional forecast is unavailable for {city}. Exposure comparisons may be unavailable.
        </p>
      )}
    </>
  );
}

export function NumberInput({
  label,
  value,
  update,
  max,
  min = 0,
  integer = false,
}: {
  label: string;
  value: string;
  update: (value: string) => void;
  max: number;
  min?: number;
  integer?: boolean;
}) {
  return (
    <label className="household-field">
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={integer ? '1' : 'any'}
        value={value}
        onChange={(event) => update(event.target.value)}
      />
    </label>
  );
}
