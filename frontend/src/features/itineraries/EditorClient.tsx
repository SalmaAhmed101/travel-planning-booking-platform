'use client';
/**
 * The itinerary editor (client). After EVERY mutation we refetch the whole itinerary so that
 * numbering, dates, groups and totals always match the backend (ITN-05/07/08, description 6.5).
 */
import { useCallback, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import {
  DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from 'lucide-react';
import { Button, Card, useConfirm, useToast } from './ui';
import { itineraryApi } from './api';
import { useAction } from './useAction';
import { addDaysISO, cityLabel, countryName, groupDays } from './grouping';
import { MAX_DAYS, type Day, type Itinerary } from './types';
import { ItineraryForm } from './ItineraryForm';
import { DayForm } from './DayForm';
import { ActivityPanel } from './ActivityPanel';
import { BudgetPanel } from './BudgetPanel';
import { TransportPanel } from './TransportPanel';
import { VisibilityToggle } from './VisibilityToggle';
import { DeleteItineraryButton } from './DeleteItineraryButton';

function SortableDay({ id, children }: { id: string; children: (handle: React.ReactNode) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style: CSSProperties = {
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    transition,
    opacity: isDragging ? 0.6 : 1,
  };
  const handle = (
    <button type="button" aria-label="Drag to reorder day" className="cursor-grab touch-none p-1" {...attributes} {...listeners}>
      <GripVertical size={18} />
    </button>
  );
  return <li ref={setNodeRef} style={style}>{children(handle)}</li>;
}

export function EditorClient({ initial, defaultCurrency }: { initial: Itinerary; defaultCurrency: string }) {
  const [it, setIt] = useState<Itinerary>(initial);
  const [openDays, setOpenDays] = useState<Record<string, boolean>>({});
  const run = useAction();
  const confirm = useConfirm();
  const toast = useToast();

  const refresh = useCallback(async () => {
    await run(async () => setIt(await itineraryApi.get(initial.id)));
  }, [run, initial.id]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function applyOrder(next: Day[]) {
    // optimistic renumbering, then the backend result replaces it
    setIt((prev) => ({ ...prev, days: next.map((d, i) => ({ ...d, dayNumber: i + 1 })) }));
    await run(() => itineraryApi.reorderDays(it.id, next.map((d) => d.id)), 'Days reordered.');
    await refresh();
  }
  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const from = it.days.findIndex((d) => d.id === active.id);
    const to = it.days.findIndex((d) => d.id === over.id);
    if (from < 0 || to < 0) return;
    void applyOrder(arrayMove(it.days, from, to));
  }
  function move(index: number, dir: -1 | 1) {
    const to = index + dir;
    if (to < 0 || to >= it.days.length) return;
    void applyOrder(arrayMove(it.days, index, to));
  }

  async function removeDay(day: Day) {
    const ok = await confirm({
      title: `Delete day ${day.dayNumber}?`,
      message: 'Its activities and budget entries are deleted too. Later days move up and dates are recalculated.',
      confirmLabel: 'Delete day', danger: true,
    });
    if (!ok) return;
    if ((await run(() => itineraryApi.removeDay(it.id, day.id), 'Day deleted.')) !== undefined) await refresh();
  }

  const singleCountry = it.countries.length === 1 ? it.countries[0] : undefined;
  const groups = groupDays(it.days);
  const atLimit = it.days.length >= MAX_DAYS;
  const nextDate = addDaysISO(it.startDate, it.days.length);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <nav aria-label="Breadcrumb" className="text-sm text-gray-500">
            <Link href="/itineraries" className="hover:underline">My itineraries</Link> /{' '}
            <Link href={`/itineraries/${it.id}`} className="hover:underline">{it.title}</Link> / Edit
          </nav>
          <h1 className="text-2xl font-bold">Edit itinerary</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/itineraries/${it.id}`}><Button type="button">Done — view itinerary</Button></Link>
          <DeleteItineraryButton id={it.id} title={it.title} />
        </div>
      </header>

      <Card className="space-y-6 p-4 sm:p-6">
        <h2 className="text-lg font-semibold">Details</h2>
        <ItineraryForm mode="edit" itineraryId={it.id} onSaved={refresh}
          initial={{ title: it.title, countries: it.countries, startDate: it.startDate }} />
        <VisibilityToggle itinerary={it} onChanged={refresh} />
      </Card>

      <section className="space-y-4" aria-label="Days">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Days ({it.days.length}/{MAX_DAYS})</h2>
          <p className="text-sm text-gray-500">{groups.length} city group{groups.length === 1 ? '' : 's'}</p>
        </div>

        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={it.days.map((d) => d.id)} strategy={verticalListSortingStrategy}>
            <ol className="space-y-4">
              {it.days.map((day, index) => {
                const open = openDays[day.id] ?? false;
                return (
                  <SortableDay key={day.id} id={day.id}>
                    {(handle) => (
                      <Card className="p-3 sm:p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          {handle}
                          <h3 className="font-semibold">Day {day.dayNumber}</h3>
                          <span className="text-sm text-gray-500">{day.date}</span>
                          <span className="text-sm text-gray-600">· {cityLabel(day.city)}{day.title ? ` — ${day.title}` : ''}</span>
                          <span className="ml-auto flex flex-wrap gap-1">
                            <Button type="button" aria-label="Move day up" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={16} /></Button>
                            <Button type="button" aria-label="Move day down" disabled={index === it.days.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16} /></Button>
                            <Button type="button" onClick={() => setOpenDays((o) => ({ ...o, [day.id]: !open }))}>{open ? 'Collapse' : 'Edit day'}</Button>
                            <Button type="button" variant="danger" aria-label={`Delete day ${day.dayNumber}`} onClick={() => removeDay(day)}><Trash2 size={16} /></Button>
                          </span>
                        </div>
                        {open && (
                          <div className="mt-4 space-y-6 border-t border-gray-200 pt-4">
                            <DayForm
                              initial={{ city: day.city, title: day.title }}
                              country={singleCountry}
                              submitLabel="Save day"
                              onSubmit={async (v) => { await itineraryApi.updateDay(it.id, day.id, v); toast.success('Day saved.'); await refresh(); }}
                            />
                            <ActivityPanel itineraryId={it.id} day={day} onChanged={refresh} />
                            <BudgetPanel itineraryId={it.id} day={day} defaultCurrency={defaultCurrency} onChanged={refresh} />
                          </div>
                        )}
                      </Card>
                    )}
                  </SortableDay>
                );
              })}
            </ol>
          </SortableContext>
        </DndContext>

        {it.days.length === 0 && <p className="text-sm text-gray-500">No days yet — add the first one below.</p>}

        <Card className="space-y-3 p-4 sm:p-6">
          <h3 className="font-semibold">Add day {it.days.length + 1}{nextDate ? ` (${nextDate})` : ''}</h3>
          {atLimit ? (
            <p className="text-sm text-red-600">An itinerary can have at most {MAX_DAYS} days.</p>
          ) : (
            <DayForm
              country={singleCountry}
              submitLabel="Add day"
              resetOnSuccess
              onSubmit={async (v) => { await itineraryApi.addDay(it.id, v); toast.success('Day added.'); await refresh(); }}
            />
          )}
        </Card>
      </section>

      <TransportPanel itineraryId={it.id} costs={it.transportCosts} defaultCurrency={defaultCurrency} onChanged={refresh} />
      <p className="text-xs text-gray-400">Countries: {it.countries.map(countryName).join(', ')}</p>
    </div>
  );
}
