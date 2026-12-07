'use client';

import { Download } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ApiError } from '@/lib/api';
import { loginHref } from '@/lib/auth-redirect';
import { fetchPassengerCsv } from './passenger-csv';

export function FlightPassengerExport({
  flightId,
  returnPath,
}: {
  flightId: string;
  returnPath: string;
}) {
  const inProgress = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [started, setStarted] = useState(false);

  async function download() {
    if (inProgress.current) return;
    inProgress.current = true;
    setPending(true);
    setError('');
    setStarted(false);
    try {
      const { filename, blob } = await fetchPassengerCsv(flightId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      try {
        link.click();
        setStarted(true);
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        window.location.assign(loginHref(returnPath));
      } else {
        setError(
          failure instanceof Error
            ? failure.message
            : 'The passenger export could not be downloaded. Try again.',
        );
      }
    } finally {
      inProgress.current = false;
      setPending(false);
    }
  }

  return (
    <div className="max-w-full space-y-2">
      <Button variant="secondary" loading={pending} onClick={() => void download()}>
        <Download size={16} aria-hidden="true" /> {pending ? 'Downloading CSV…' : 'Download CSV'}
      </Button>
      {error && (
        <p role="alert" className="max-w-xs text-xs text-danger">
          {error}
        </p>
      )}
      {started && (
        <p role="status" className="text-xs text-success">
          CSV download started.
        </p>
      )}
    </div>
  );
}
