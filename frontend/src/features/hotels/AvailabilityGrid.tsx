// Owner: M4 (Req: HTL-08)
import clsx from 'clsx';
import { formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { eachNight } from './dates';
import { AvailabilityRoom, AvailabilitySegment } from './availability-types';

function cellStyle(seg: AvailabilitySegment | undefined): string {
  switch (seg?.status) {
    case 'AVAILABLE':
      return 'bg-success/15 text-success';
    case 'BLOCKED':
      return 'bg-danger/15 text-danger';
    case 'BOOKED':
      return seg.reservationStatus === 'Pending Payment'
        ? 'bg-warning/20 text-warning'
        : 'bg-primary/15 text-primary';
    default:
      return 'bg-surface-muted text-muted';
  }
}

function cellLabel(seg: AvailabilitySegment | undefined): string {
  switch (seg?.status) {
    case 'AVAILABLE':
      return 'Free';
    case 'BLOCKED':
      return 'Blocked';
    case 'BOOKED':
      return seg.reference ? `#${seg.reference.slice(-5).toUpperCase()}` : 'Booked';
    default:
      return '-';
  }
}

function cellTitle(seg: AvailabilitySegment | undefined): string {
  switch (seg?.status) {
    case 'AVAILABLE':
      return 'Available';
    case 'BLOCKED':
      return seg.reason ? `Blocked: ${seg.reason}` : 'Blocked';
    case 'BOOKED':
      return `Booked (${seg.reservationStatus ?? 'Reserved'}), reference ${seg.reference ?? ''}`;
    default:
      return 'Not offered for booking';
  }
}

export function AvailabilityGrid({
  rooms,
  from,
  to,
}: {
  rooms: AvailabilityRoom[];
  from: string;
  to: string;
}) {
  const nights = eachNight(from, to);

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-3 text-xs" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-success/30" aria-hidden="true" /> Available
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-primary/30" aria-hidden="true" /> Booked (confirmed)
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-warning/40" aria-hidden="true" /> Booked (pending payment)
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-danger/30" aria-hidden="true" /> Blocked
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-surface-muted" aria-hidden="true" /> Not offered
        </li>
      </ul>

      <div className="w-full overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full border-collapse text-xs">
          <caption className="sr-only">
            Room availability from {formatDate(from)} to {formatDate(to)}
          </caption>
          <thead>
            <tr className="border-b border-border bg-surface-muted/70 text-muted">
              <th
                scope="col"
                className="sticky left-0 z-10 min-w-40 bg-surface-muted px-3 py-2 text-left font-semibold"
              >
                Room
              </th>
              {nights.map((night) => (
                <th key={night} scope="col" className="min-w-16 px-1 py-2 text-center font-medium">
                  <span className="block">{formatDate(night, 'd MMM')}</span>
                  <span className="block font-normal">{formatDate(night, 'EEE')}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rooms.map((room) => {
              const byNight = new Map<string, AvailabilitySegment>();
              for (const seg of room.segments) {
                for (const night of eachNight(seg.from, seg.to)) byNight.set(night, seg);
              }
              return (
                <tr key={room.roomId}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-surface px-3 py-2 text-left font-medium text-foreground"
                  >
                    <span className="block">{room.roomNumber}</span>
                    <span className="block text-[11px] font-normal text-muted">{room.type}</span>
                    {!room.isActive && <Badge className="mt-1">Inactive</Badge>}
                  </th>
                  {nights.map((night) => {
                    const seg = byNight.get(night);
                    return (
                      <td key={night} className="p-0.5">
                        <div
                          title={cellTitle(seg)}
                          className={clsx(
                            'flex h-9 items-center justify-center rounded px-1 text-center font-medium',
                            cellStyle(seg),
                          )}
                        >
                          <span aria-hidden="true">{cellLabel(seg)}</span>
                          <span className="sr-only">{cellTitle(seg)}</span>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
