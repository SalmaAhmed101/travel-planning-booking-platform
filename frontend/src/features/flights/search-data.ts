import { ApiError } from '@/lib/api';
import { serverFetch } from '@/lib/server-api';
import type { SearchErrors, SearchField } from './search-query';
import type { FlightSearchPage, ReferenceAirport } from './search-types';

export async function loadAirports() {
  try {
    const airports = await serverFetch<ReferenceAirport[]>('/api/airports', { auth: false });
    if (!Array.isArray(airports) || airports.length === 0) {
      throw new Error('Missing airport reference data');
    }
    return {
      airports: airports
        .map(({ _id, iata_code, name, country_code, time_zone }) => ({
          _id,
          iata_code,
          name,
          country_code,
          time_zone,
        }))
        .sort((left, right) => left.iata_code.localeCompare(right.iata_code)),
    };
  } catch {
    return {
      airports: [],
      error: 'Airport data is unavailable. Try again to load the airport choices.',
    };
  }
}

export async function loadFlightResults(query: string) {
  try {
    const page = await serverFetch<FlightSearchPage>('/api/flights/search?' + query, {
      auth: false,
    });
    if (
      !page ||
      !Array.isArray(page.data) ||
      !Number.isSafeInteger(page.total) ||
      !Number.isSafeInteger(page.page) ||
      !Number.isSafeInteger(page.totalPages)
    ) {
      throw new Error('Invalid flight search response');
    }
    return { page };
  } catch (error) {
    const fields: SearchErrors = {};
    const inputError = error instanceof ApiError && [400, 404, 422].includes(error.status);
    if (inputError) {
      for (const detail of error.details ?? []) {
        const field =
          detail.property === 'passengers' ? 'adults' : (detail.property as SearchField);
        const message = detail.constraints && Object.values(detail.constraints)[0];
        if (message) fields[field] = message;
      }
    }
    return {
      error: inputError
        ? error.message
        : 'Flight search is temporarily unavailable. Try again in a moment.',
      fields,
    };
  }
}
