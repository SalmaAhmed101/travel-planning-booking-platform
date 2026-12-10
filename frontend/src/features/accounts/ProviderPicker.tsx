// Owner: M2 (Req: ACC-13)
// Search-as-you-type list of active hotels or airlines from GET /api/admin/providers.
'use client';

import React, { useEffect, useId, useState } from 'react';
import clsx from 'clsx';
import { Check, Search, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Input } from '@/components/ui/Input';
import {
  providerDetails,
  type AdminProvider,
  type AdminProvidersPage,
  type ProviderKind,
} from './admin-providers';

export interface PickedProvider {
  id: string;
  name: string;
}

interface Result {
  key: string;
  items: AdminProvider[];
  total: number;
  error: boolean;
}

export function ProviderPicker({
  type,
  value,
  onChange,
  hasError,
  inputId,
}: {
  type: ProviderKind;
  value: PickedProvider | null;
  onChange: (provider: PickedProvider | null) => void;
  hasError?: boolean;
  inputId: string;
}) {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const search = query.trim();
  const key = `${type}|${search}`;
  const loading = result?.key !== key;
  const noun = type === 'hotel' ? 'hotel' : 'airline';

  useEffect(() => {
    if (value) return; // nothing to search while one is chosen
    let cancelled = false;
    const timer = setTimeout(
      async () => {
        const q = new URLSearchParams({ type, status: 'active' });
        if (search) q.set('search', search);
        try {
          const res = await apiFetch<AdminProvidersPage>(`/api/admin/providers?${q.toString()}`);
          if (!cancelled) setResult({ key, items: res.items, total: res.total, error: false });
        } catch {
          if (!cancelled) setResult({ key, items: [], total: 0, error: true });
        }
      },
      search ? 250 : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key, type, search, value]);

  if (value) {
    return (
      <div
        className={clsx(
          'flex items-center justify-between gap-3 rounded-lg border bg-surface px-3 py-2',
          hasError ? 'border-danger' : 'border-border',
        )}
      >
        <span className="flex items-center gap-2 text-sm text-foreground">
          <Check className="h-4 w-4 text-success" aria-hidden="true" />
          <span className="font-medium">{value.name}</span>
        </span>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted hover:bg-surface-muted hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" /> Change
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
        <Input
          id={inputId}
          type="search"
          placeholder={`Search ${noun}s by name`}
          className="pl-9"
          autoComplete="off"
          hasError={hasError}
          aria-controls={listId}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div
        id={listId}
        role="listbox"
        aria-label={`Active ${noun}s`}
        aria-busy={loading}
        className="max-h-60 overflow-y-auto rounded-lg border border-border bg-surface"
      >
        {loading ? (
          <p className="px-3 py-3 text-sm text-muted">Loading {noun}s…</p>
        ) : result?.error ? (
          <p className="px-3 py-3 text-sm text-danger">
            The {noun}s could not be loaded.
          </p>
        ) : result && result.items.length === 0 ? (
          <p className="px-3 py-3 text-sm text-muted">
            No active {noun}s{search ? ` match “${search}”` : ''}.
          </p>
        ) : (
          <>
            {result?.items.map((p) => (
              <button
                key={p.id}
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => onChange({ id: p.id, name: p.name })}
                className="flex w-full items-center justify-between gap-3 border-b border-border px-3 py-2 text-left last:border-b-0 hover:bg-surface-muted focus:bg-surface-muted focus:outline-none"
              >
                <span>
                  <span className="block text-sm font-medium text-foreground">{p.name}</span>
                  <span className="block text-xs text-muted">{providerDetails(p)}</span>
                </span>
                <span className="shrink-0 text-xs text-muted">
                  {p.moderatorCount} moderator{p.moderatorCount === 1 ? '' : 's'}
                </span>
              </button>
            ))}
            {result && result.total > result.items.length && (
              <p className="px-3 py-2 text-xs text-muted">
                Showing {result.items.length} of {result.total}. Type to narrow
                the list.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
