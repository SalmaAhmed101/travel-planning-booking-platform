'use client';
/** Client-side calls (mutations + client refetches). All through apiFetch (cookies, refresh, 401). */
import { apiFetch } from '@/lib/api';
import {
  activityPayload, budgetPayload, dayPayload, IMAGE_FIELD, itineraryPayload, normalizeItinerary,
  normalizeSummary, reorderPayload, transportPayload, visibilityPayload,
  type ActivityValues, type BudgetValues, type ItineraryFormValues, type TransportValues,
} from './contract';
import type { BudgetSummary, Itinerary, Visibility } from './types';

const J = (method: string, json?: unknown) => ({ method, json });

export const itineraryApi = {
  async get(id: string): Promise<Itinerary> {
    return normalizeItinerary(await apiFetch<unknown>(`/api/itineraries/${id}`));
  },
  async create(v: ItineraryFormValues): Promise<Itinerary> {
    return normalizeItinerary(await apiFetch<unknown>('/api/itineraries', J('POST', itineraryPayload(v))));
  },
  async update(id: string, v: ItineraryFormValues) {
    return apiFetch<unknown>(`/api/itineraries/${id}`, J('PATCH', itineraryPayload(v)));
  },
  async setVisibility(id: string, v: Visibility) {
    return apiFetch<unknown>(`/api/itineraries/${id}`, J('PATCH', visibilityPayload(v)));
  },
  async remove(id: string) {
    return apiFetch<unknown>(`/api/itineraries/${id}`, J('DELETE'));
  },
  async clone(id: string): Promise<Itinerary> {
    return normalizeItinerary(await apiFetch<unknown>(`/api/itineraries/${id}/clone`, J('POST')));
  },
  async summary(id: string, currency: string): Promise<BudgetSummary> {
    const q = new URLSearchParams({ currency }).toString();
    return normalizeSummary(await apiFetch<unknown>(`/api/itineraries/${id}/budget-summary?${q}`));
  },

  /* days */
  addDay: (id: string, v: { city: string; title: string }) =>
    apiFetch<unknown>(`/api/itineraries/${id}/days`, J('POST', dayPayload(v))),
  updateDay: (id: string, dayId: string, v: { city: string; title: string }) =>
    apiFetch<unknown>(`/api/itineraries/${id}/days/${dayId}`, J('PATCH', dayPayload(v))),
  removeDay: (id: string, dayId: string) =>
    apiFetch<unknown>(`/api/itineraries/${id}/days/${dayId}`, J('DELETE')),
  reorderDays: (id: string, dayIds: string[]) =>
    apiFetch<unknown>(`/api/itineraries/${id}/days/reorder`, J('PATCH', reorderPayload(dayIds))),

  /* activities */
  addActivity: (id: string, dayId: string, v: ActivityValues) =>
    apiFetch<unknown>(`/api/itineraries/${id}/days/${dayId}/activities`, J('POST', activityPayload(v))),
  updateActivity: (activityId: string, v: ActivityValues) =>
    apiFetch<unknown>(`/api/activities/${activityId}`, J('PATCH', activityPayload(v))),
  removeActivity: (activityId: string) => apiFetch<unknown>(`/api/activities/${activityId}`, J('DELETE')),
   async uploadActivityImages(activityId: string, files: File[]): Promise<void> {
    // the backend accepts ONE file per request (field name "file"), so upload them one after another;
    // the first failure throws, and the ImageUploader shows the backend's message
    for (const file of files) {
      const fd = new FormData();
      fd.append(IMAGE_FIELD, file);
      await apiFetch<unknown>(`/api/activities/${activityId}/images`, { method: 'POST', body: fd });
    }
  },
  removeActivityImage: (activityId: string, imageId: string) =>
    apiFetch<unknown>(`/api/activities/${activityId}/images/${imageId}`, J('DELETE')),

  /* budgets */
  addBudget: (id: string, dayId: string, v: BudgetValues) =>
    apiFetch<unknown>(`/api/itineraries/${id}/days/${dayId}/budgets`, J('POST', budgetPayload(v))),
  updateBudget: (budgetId: string, v: BudgetValues) =>
    apiFetch<unknown>(`/api/budgets/${budgetId}`, J('PATCH', budgetPayload(v))),
  removeBudget: (budgetId: string) => apiFetch<unknown>(`/api/budgets/${budgetId}`, J('DELETE')),

  /* transport */
  addTransport: (id: string, v: TransportValues) =>
    apiFetch<unknown>(`/api/itineraries/${id}/transport-costs`, J('POST', transportPayload(v))),
  updateTransport: (tid: string, v: TransportValues) =>
    apiFetch<unknown>(`/api/transport-costs/${tid}`, J('PATCH', transportPayload(v))),
  removeTransport: (tid: string) => apiFetch<unknown>(`/api/transport-costs/${tid}`, J('DELETE')),
};
