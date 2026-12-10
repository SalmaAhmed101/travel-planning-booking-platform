'use client';
/** ITN-20: Public / Private toggle + the "Hidden" badge shown to the owner (GEN-10). */
import { Badge, Checkbox } from './ui';
import { itineraryApi } from './api';
import { useAction } from './useAction';
import type { Itinerary } from './types';

export function VisibilityToggle({ itinerary, onChanged }: { itinerary: Itinerary; onChanged: () => Promise<void> }) {
  const run = useAction();
  const isPublic = itinerary.visibility === 'public';
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2">
        <Checkbox
          checked={isPublic}
          onChange={async (e) => {
            const next = e.target.checked ? 'public' : 'private';
            if ((await run(() => itineraryApi.setVisibility(itinerary.id, next), next === 'public' ? 'Itinerary is now public.' : 'Itinerary is now private.')) !== undefined) await onChanged();
          }}
        />
        <span>Public — anyone can find and view this itinerary</span>
      </label>
      <p className="text-sm text-gray-500">{isPublic ? 'Shown in public search.' : 'Only you can see it.'}</p>
      {itinerary.hidden && (
        <p className="flex items-center gap-2 text-sm">
          <Badge>Hidden</Badge> An administrator hid this itinerary from other users. Only you can see it.
        </p>
      )}
    </div>
  );
}
