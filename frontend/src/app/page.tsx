import type { Metadata } from 'next';
import Link from 'next/link';
import { Plane, Hotel, Map, BookOpen, Compass } from 'lucide-react';

// Rendering: Static (SSG). No per-user data here; the Header (leader) shows the login state.
export const metadata: Metadata = {
  title: 'Travel Planning & Booking — flights, hotels and itineraries in one place',
  description:
    'Search flights and hotels, book with secure payment, plan your trip day by day with budgets in any currency, and get inspired by traveller blogs and public itineraries.',
  openGraph: {
    title: 'Travel Planning & Booking Platform',
    description: 'Flights, hotels, itineraries and travel stories in one place.',
    type: 'website',
  },
};

const LINKS = [
  { href: '/flights', title: 'Search flights', text: 'One-way or round trip, with local airport times and clear baggage rules.', Icon: Plane },
  { href: '/hotels', title: 'Search hotels', text: 'Compare rooms for your dates and book several rooms in one go.', Icon: Hotel },
  { href: '/explore/itineraries', title: 'Public itineraries', text: 'Browse trip plans from other travellers and clone one as your own.', Icon: Map },
  { href: '/blog', title: 'Travel blog', text: 'Read stories and tips, or share your own adventures.', Icon: BookOpen },
];

export default function HomePage() {
  return (
    <main>
      <section className="bg-gradient-to-b from-sky-50 to-white px-4 py-16 text-center sm:py-24">
        <div className="mx-auto max-w-3xl space-y-6">
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Plan the whole trip in one place</h1>
          <p className="text-lg text-gray-600">
            Find flights and hotels, build a day-by-day itinerary with a budget in your own currency, and share it with the world.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/flights" className="rounded bg-sky-600 px-5 py-3 font-medium text-white hover:bg-sky-700">Search flights</Link>
            <Link href="/hotels" className="rounded border border-sky-600 px-5 py-3 font-medium text-sky-700 hover:bg-sky-50">Search hotels</Link>
          </div>
          <p className="text-sm text-gray-500">
            <Link href="/itineraries/new" className="inline-flex items-center gap-1 underline"><Compass size={14} /> Start a new itinerary</Link>
          </p>
        </div>
      </section>

      <section aria-label="What you can do" className="mx-auto grid max-w-5xl gap-4 px-4 py-12 sm:grid-cols-2">
        {LINKS.map(({ href, title, text, Icon }) => (
          <Link key={href} href={href} className="flex gap-4 rounded-lg border border-gray-200 p-5 transition hover:border-sky-400 hover:shadow-sm">
            <Icon aria-hidden className="mt-1 shrink-0 text-sky-600" />
            <span>
              <span className="block text-lg font-semibold">{title}</span>
              <span className="block text-sm text-gray-600">{text}</span>
            </span>
          </Link>
        ))}
      </section>

      <section aria-label="How it works" className="mx-auto max-w-3xl px-4 pb-16">
        <h2 className="mb-4 text-center text-2xl font-bold">How it works</h2>
        <ol className="space-y-3 text-gray-700">
          <li><strong>1. Search</strong> flights and hotels without an account.</li>
          <li><strong>2. Book</strong> — log in, review the policies and pay securely.</li>
          <li><strong>3. Plan</strong> your itinerary day by day and track the budget in any currency.</li>
        </ol>
      </section>
    </main>
  );
}
