import React from 'react';
import Link from 'next/link';
import { ROUTES } from '@/lib/nav';

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border bg-surface">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-6 text-xs text-muted sm:flex-row sm:px-6 lg:px-8">
        <p>© {new Date().getFullYear()} Safarny — Travel Planning &amp; Booking Platform</p>
        <div className="flex flex-wrap items-center gap-5">
          <Link href={ROUTES.flights} className="hover:text-foreground">
            Flights
          </Link>
          <Link href={ROUTES.hotels} className="hover:text-foreground">
            Hotels
          </Link>
          <Link href={ROUTES.exploreItineraries} className="hover:text-foreground">
            Explore Itineraries
          </Link>
          <Link href={ROUTES.blog} className="hover:text-foreground">
            Travel Blog
          </Link>
        </div>
      </div>
    </footer>
  );
}