import { cityLabel, groupSubtotalFromSummary, groupSubtotalNative } from './grouping';
import { CATEGORY_LABEL, type BudgetSummary, type CityGroup } from './types';
import { Card } from './ui';

/** ITN-09: consecutive days in one city, with day count and budget subtotal. Server-safe (no hooks). */
export function CityGroups({ groups, summary }: { groups: CityGroup[]; summary?: BudgetSummary | null }) {
  if (groups.length === 0) return null;
  return (
    <div className="space-y-6">
      {groups.map((g) => {
        const converted = groupSubtotalFromSummary(g, summary ?? null);
        const native = converted == null ? groupSubtotalNative(g) : null;
        return (
          <Card key={g.key} className="p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-gray-200 pb-2">
              <h3 className="text-lg font-semibold">{cityLabel(g.city)}</h3>
              <p className="text-sm text-gray-600">
                {g.days.length} day{g.days.length === 1 ? '' : 's'} (day {g.firstDay}
                {g.lastDay !== g.firstDay ? `–${g.lastDay}` : ''}) ·{' '}
                {converted != null && summary
                  ? <>Subtotal <strong>{converted.toFixed(2)} {summary.currency}</strong></>
                  : native
                    ? <>Subtotal <strong>{native.amount.toFixed(2)} {native.currency}</strong></>
                    : 'No budget yet'}
              </p>
            </div>
            <ol className="mt-3 space-y-4">
              {g.days.map((d) => (
                <li key={d.id}>
                  <p className="font-medium">Day {d.dayNumber} <span className="font-normal text-gray-500">· {d.date}</span></p>
                  {d.title && <p className="text-sm text-gray-600">{d.title}</p>}
                  {d.activities.length > 0 && (
                    <ul className="mt-1 list-disc pl-5 text-sm">
                      {d.activities.map((a) => (
                        <li key={a.id}>
                          {a.startTime && <span className="text-gray-500">{a.startTime}{a.endTime ? `–${a.endTime}` : ''} </span>}{a.name}
                          {a.location && <span className="text-gray-500"> · {a.location}</span>}
                          {a.description && <span className="block text-gray-600">{a.description}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {d.budgets.length > 0 && (
                    <p className="mt-1 text-xs text-gray-500">
                      {d.budgets.map((b) => `${CATEGORY_LABEL[b.category]} ${b.amount} ${b.currency}`).join(' · ')}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </Card>
        );
      })}
    </div>
  );
}
