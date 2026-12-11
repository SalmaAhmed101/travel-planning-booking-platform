import { ApiError } from '@/lib/api';

export function passengerCsvFilename(disposition: string | null, flightId: string) {
  const match = /(?:^|;)\s*filename\s*=\s*(?:"([^"]+)"|([^;]+))/i.exec(disposition ?? '');
  const filename = (match?.[1] ?? match?.[2])?.trim();
  return filename && /^[\w. -]+\.csv$/i.test(filename)
    ? filename
    : `flight-${flightId}-passengers.csv`;
}

export async function fetchPassengerCsv(flightId: string) {
  // apiFetch decodes successful bodies as text or JSON. Keep the attachment bytes and headers.
  const requestCsv = () =>
    fetch(`/api/flights/${encodeURIComponent(flightId)}/passengers/export`, {
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'text/csv' },
    });

  let response = await requestCsv();
  if (response.status === 401) {
    const refresh = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
    if (refresh.ok) response = await requestCsv();
  }

  if (!response.ok) {
    const message = [403, 404].includes(response.status)
      ? 'The passenger export is unavailable for this account or flight.'
      : 'The passenger export could not be downloaded. Try again.';
    throw new ApiError(response.status, message);
  }

  const contentType = response.headers.get('content-type');
  if (contentType?.split(';')[0].trim().toLowerCase() !== 'text/csv') {
    throw new Error('The server returned an unexpected export format. Try again.');
  }

  return {
    filename: passengerCsvFilename(response.headers.get('content-disposition'), flightId),
    blob: await response.blob(),
  };
}
