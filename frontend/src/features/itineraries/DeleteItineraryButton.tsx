'use client';
import { useRouter } from 'next/navigation';
import { Button, useConfirm } from './ui';
import { itineraryApi } from './api';
import { useAction } from './useAction';

export function DeleteItineraryButton({ id, title }: { id: string; title: string }) {
  const confirm = useConfirm();
  const run = useAction();
  const router = useRouter();
  return (
    <Button
      type="button"
      variant="danger"
      onClick={async () => {
        const ok = await confirm({
          title: 'Delete this itinerary?',
          message: `"${title}" and all its days, activities and budgets will be permanently deleted.`,
          confirmLabel: 'Delete itinerary',
          danger: true,
        });
        if (!ok) return;
        const done = await run(() => itineraryApi.remove(id), 'Itinerary deleted.');
        if (done !== undefined) router.push('/itineraries');
      }}
    >
      Delete
    </Button>
  );
}
