import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { HouseholdBasics, type Household } from '@aerosathi/contracts';
import { readHouseholds } from '../household/storage';
import { environmentalQuery, locations, series, current } from '../environment/api';

export function useLocalProfiles() {
  const [state, setState] = useState<{ profiles: Household[]; unavailable: boolean }>();
  useEffect(() => {
    let active = true;
    void readHouseholds()
      .then((store) => {
        if (active) setState({ profiles: store.profiles, unavailable: false });
      })
      .catch(() => {
        if (active) setState({ profiles: [], unavailable: true });
      });
    return () => {
      active = false;
    };
  }, []);
  return state;
}

export function usePlanningClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function usePlanningArea(city: string, kind: 'forecast' | 'current', includeWeather = true) {
  const name = HouseholdBasics.shape.city.safeParse(city);
  const place = useQuery(
    environmentalQuery('locations/search', { q: city }, locations, name.success, 3_600_000),
  );
  const match = place.data?.data.find(
    (result) => result.country_code === 'IN' && result.name.toLowerCase() === city.toLowerCase(),
  );
  const query = match
    ? { lat: match.latitude.toFixed(4), lon: match.longitude.toFixed(4), city: match.name }
    : {};
  const air = useQuery(
    environmentalQuery(
      'air-quality/forecast',
      query,
      series,
      Boolean(match) && kind === 'forecast',
    ),
  );
  const weather = useQuery(
    environmentalQuery(
      'weather/forecast',
      query,
      series,
      Boolean(match) && kind === 'forecast' && includeWeather,
    ),
  );
  const outdoor = useQuery(
    environmentalQuery('air-quality/current', query, current, Boolean(match) && kind === 'current'),
  );
  const requested = kind === 'forecast' ? (includeWeather ? [air, weather] : [air]) : [outdoor];
  return {
    point: match ? { latitude: match.latitude, longitude: match.longitude } : null,
    air,
    weather,
    outdoor,
    validCity: name.success,
    pending: Boolean(
      city && (place.isFetching || (match && requested.some((item) => item.isFetching))),
    ),
    broken: Boolean(city && (place.isError || (match && requested.some((item) => item.isError)))),
    missingLocation: Boolean(city && place.isSuccess && !match),
    refresh: () => {
      if (match) for (const item of requested) void item.refetch();
      else if (name.success) void place.refetch();
    },
  };
}
