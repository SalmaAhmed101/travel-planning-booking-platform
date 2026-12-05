import { Card } from '@/components/ui/Card';
import { BackToFlights } from '@/features/flights/FlightDetailsView';

export default function FlightNotFound() {
  return (
    <Card className="mx-auto max-w-xl space-y-3">
      <h1 className="text-2xl font-semibold">Flight unavailable</h1>
      <p className="text-sm text-muted">
        This flight could not be found or is no longer available to view.
      </p>
      <BackToFlights />
    </Card>
  );
}
