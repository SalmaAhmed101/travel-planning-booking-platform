'use client';
/** GEN-15: the living UI-kit page. Every kit component in every state, so the team (and the examiner) can see consistency. */
import { useState, type ReactNode } from 'react';
import {
  AirportSelect, Badge, Button, Card, Checkbox, CitySelect, CountrySelect, CurrencySelect, EmptyState,
  ErrorState, FormField, Input, Money, Pagination, Select, Skeleton, TextArea, useConfirm, useToast,
} from './ui';

export const USABILITY_CHECKLIST: { group: string; items: string[] }[] = [
  { group: 'Clear labels', items: [
    'Every input has a visible label (placeholder is never the only label).',
    'Buttons say what they do ("Create itinerary", "Delete day"), never just "Submit" or "OK".',
    'Dates are shown in one format; flight times always in the airport’s own time zone.',
  ]},
  { group: 'Visible primary actions', items: [
    'Each page has exactly one obvious primary button; secondary actions look quieter.',
    'Destructive actions are visually distinct (danger style) and always ask first.',
    'Primary actions stay reachable at 375 px without horizontal scrolling.',
  ]},
  { group: 'Short workflows', items: [
    'Search → select → passengers/guests → pay is never more than 4 steps; the current step is visible.',
    'Creating an itinerary takes 1 form, then lands directly in the editor.',
    'Filters keep the user’s other criteria when one changes; back/cancel never loses unrelated data.',
  ]},
  { group: 'Feedback and recovery', items: [
    'Loading skeletons on every list/detail; error state with Retry; empty state with a next step.',
    'Success and failure toasts after every save/delete; field errors appear under the field.',
    'Guests who hit a restricted action are sent to login and return to that action afterwards.',
  ]},
];
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="border-b border-gray-200 pb-1 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
export function UiKitDemo() {
  const toast = useToast();
  const confirm = useConfirm();
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [airport, setAirport] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [checked, setChecked] = useState(true);
  const [retries, setRetries] = useState(0);

  
  return (
    <div className="space-y-10">
      <Section title="Buttons">
        <div className="flex flex-wrap gap-3">
          <Button type="button">Primary</Button>
          <Button type="button" variant="danger">Danger</Button>
          <Button type="button" disabled>Disabled</Button>
        </div>
      </Section>

      <Section title="Form fields">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Text input"><Input placeholder="Type here" /></FormField>
          <FormField label="Input with a backend error" error="Email already registered"><Input defaultValue="a@b.com" /></FormField>
          <FormField label="Select"><Select defaultValue="a"><option value="a">Option A</option><option value="b">Option B</option></Select></FormField>
          <FormField label="Text area"><TextArea rows={2} /></FormField>
          <label className="flex items-center gap-2"><Checkbox checked={checked} onChange={(e) => setChecked(e.target.checked)} /> Checkbox</label>
        </div>
      </Section>

      <Section title="Reference pickers (GEN-12)">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Country"><CountrySelect value={country} onChange={setCountry} /></FormField>
          <FormField label="City"><CitySelect value={city} onChange={setCity} country={country || undefined} /></FormField>
          <FormField label="Airport"><AirportSelect value={airport} onChange={setAirport} /></FormField>
          <FormField label="Currency"><CurrencySelect value={currency} onChange={setCurrency} /></FormField>
        </div>
      </Section>

      <Section title="Badges, cards, money">
        <div className="flex flex-wrap items-center gap-3">
          <Badge>Public</Badge><Badge>Private</Badge><Badge>Hidden</Badge><Badge>Confirmed</Badge>
          <span>Price: <strong><Money amount={1234.5} currency="USD" /></strong></span>
        </div>
        <Card className="p-4">A card — the container used for every list item and form section.</Card>
      </Section>

      <Section title="Feedback: toasts and confirmation (GEN-03, GEN-16)">
        <div className="flex flex-wrap gap-3">
          <Button type="button" onClick={() => toast.success('Saved successfully.')}>Success toast</Button>
          <Button type="button" onClick={() => toast.error('Something went wrong.')}>Error toast</Button>
          <Button type="button" onClick={async () => toast.success((await confirm({ title: 'Delete this item?', message: 'This cannot be undone.', confirmLabel: 'Delete', danger: true })) ? 'Confirmed' : 'Cancelled')}>
            Confirm dialog
          </Button>
        </div>
      </Section>

      <Section title="States: loading, empty, error">
        <Skeleton lines={3} />
        <EmptyState title="Nothing here yet" message="Empty states explain what to do next." action={<Button type="button">Primary action</Button>} />
        <ErrorState message={`Could not load this section.${retries ? ` (retried ${retries}×)` : ''}`} onRetry={() => setRetries((r) => r + 1)} />
      </Section>

      <Section title="Pagination (writes ?page=)">
        <Pagination page={1} totalPages={5} />
      </Section>

      <Section title="Usability checklist (GEN-15)">
        <div className="grid gap-4 md:grid-cols-2">
          {USABILITY_CHECKLIST.map((g) => (
            <Card key={g.group} className="p-4">
              <h3 className="mb-2 font-semibold">{g.group}</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm">{g.items.map((i) => <li key={i}>{i}</li>)}</ul>
            </Card>
          ))}
        </div>
      </Section>
    </div>
  );
}
