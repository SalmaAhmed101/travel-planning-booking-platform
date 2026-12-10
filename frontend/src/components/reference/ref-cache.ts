// Owner: M7 (Req: GEN-12, FLT-02). Cached reference-data loaders.
import { apiFetch } from '@/lib/api';

export interface ReferenceCountry {
  code: string;
  name: string;
  currency: string;
}

export interface ReferenceCity {
  city_id: string;
  name: string;
  country_code: string;
}

export interface ReferenceAirport {
  iata_code: string;
  name: string;
  city_id: string;
  country_code: string;
  time_zone: string;
}

let countriesPromise: Promise<ReferenceCountry[]> | null = null;
let citiesPromise: Promise<ReferenceCity[]> | null = null;
let airportsPromise: Promise<ReferenceAirport[]> | null = null;
let currenciesPromise: Promise<string[]> | null = null;

export function loadCountries(): Promise<ReferenceCountry[]> {
  if (!countriesPromise) {
    countriesPromise = apiFetch<ReferenceCountry[]>('/api/countries')
      .then((list) => [...list].sort((a, b) => a.name.localeCompare(b.name)))
      .catch((err) => {
        countriesPromise = null;
        throw err;
      });
  }
  return countriesPromise;
}

export function loadCities(): Promise<ReferenceCity[]> {
  if (!citiesPromise) {
    citiesPromise = apiFetch<ReferenceCity[]>('/api/cities')
      .then((list) => [...list].sort((a, b) => a.name.localeCompare(b.name)))
      .catch((err) => {
        citiesPromise = null;
        throw err;
      });
  }
  return citiesPromise;
}

export function loadAirports(): Promise<ReferenceAirport[]> {
  if (!airportsPromise) {
    airportsPromise = apiFetch<ReferenceAirport[]>('/api/airports')
      .then((list) =>
        [...list].sort((a, b) => a.iata_code.localeCompare(b.iata_code)),
      )
      .catch((err) => {
        airportsPromise = null;
        throw err;
      });
  }
  return airportsPromise;
}

export function loadCurrencies(): Promise<string[]> {
  if (!currenciesPromise) {
    currenciesPromise = apiFetch<string[]>('/api/currencies')
      .then((list) => [...list].sort((a, b) => a.localeCompare(b)))
      .catch((err) => {
        currenciesPromise = null;
        throw err;
      });
  }
  return currenciesPromise;
}