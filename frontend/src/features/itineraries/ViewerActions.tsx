'use client';
/**
 * The public detail page is ISR (same cached HTML for everybody), so everything that depends on WHO
 * is looking lives here: Clone, Report, admin link, login redirect for guests (ACC-10).
 * Who is looking: a plain fetch to /api/auth/me. We do NOT use apiFetch here because apiFetch
 * redirects to /login on 401, and a guest must be allowed to stay on this public page.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Button, FavouriteButton, useToast } from './ui';
import { loginHref } from '@/lib/auth-redirect';
import { itineraryApi } from './api';
import { useAction } from './useAction';

type Me = { id: string; role: string } | null;

export function ViewerActions({ id, authorId }: { id: string; authorId: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const run = useAction();
  const toast = useToast();
  const [me, setMe] = useState<Me>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch('/api/auth/me', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const u = j?.user ?? j; // works whether the backend wraps the user or not
        if (alive) setMe(u?.id ? { id: String(u.id), role: String(u.role ?? '') } : null);
      })
      .catch(() => alive && setMe(null))
      .finally(() => alive && setLoaded(true));
    return () => { alive = false; };
  }, []);

  const isOwner = !!me && !!authorId && me.id === authorId;
  const reportHref = `/report?type=itinerary&id=${id}`;

  async function clone() {
    setBusy(true);
    const created = await run(() => itineraryApi.clone(id));
    setBusy(false);
    if (created) {
      toast.success('Cloned! This is your own private copy.');
      router.push(`/itineraries/${created.id}`);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {loaded && !me && <Link href={loginHref(pathname)}><Button type="button">Log in to clone</Button></Link>}
      {me && !isOwner && <Button type="button" disabled={busy} onClick={clone}>{busy ? 'Cloning…' : 'Clone to my itineraries'}</Button>}
      {isOwner && <Link href={`/itineraries/${id}`}><Button type="button">Open my itinerary</Button></Link>}
      <FavouriteButton type="itinerary" id={id} />
      {!isOwner && <Link href={me ? reportHref : loginHref(reportHref)} className="text-sm underline">Report</Link>}
      {me?.role === 'ADMIN' && <Link href={`/admin/content?type=itinerary&id=${id}`} className="text-sm underline">Moderate (admin)</Link>}
    </div>
  );
}
