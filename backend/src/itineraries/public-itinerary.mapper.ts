import {
  ItineraryExtras,
  ItineraryLean,
  toItineraryResponse,
  toItinerarySummary,
} from './itinerary.mapper';

// Public list item: summary + who wrote it
export function toPublicSummary(it: ItineraryLean, authorName: string | null) {
  const { isHidden: _hidden, ...summary } = toItinerarySummary(it);
  return { ...summary, author: { id: String(it.ownerId), name: authorName } };
}

// Public detail: the full itinerary + who wrote it (no ownerId / isHidden)
export function toPublicDetail(
  it: ItineraryLean,
  extras: ItineraryExtras,
  authorName: string | null,
) {
  const {
    ownerId: _owner,
    isHidden: _hidden,
    ...detail
  } = toItineraryResponse(it, extras);
  return { ...detail, author: { id: String(it.ownerId), name: authorName } };
}
