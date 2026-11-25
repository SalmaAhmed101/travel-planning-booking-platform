// Owner: M1 (Req: GEN-14, GEN-15)
'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import { MENUS } from '@/lib/nav';

export function AdminSidebar() {
  const pathname = usePathname();
  const items = MENUS.ADMIN;

  return (
    <aside
      aria-label="Admin navigation"
      className="w-full shrink-0 border-b border-border bg-surface p-4 lg:w-60 lg:border-r lg:border-b-0"
    >
      <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted">
        Administration
      </p>
      <nav className="flex flex-row gap-1 overflow-x-auto lg:flex-col">
        {items.map((item) => {
          const isActive =
            item.href === '/admin'
              ? pathname === '/admin'
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={clsx(
                'whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted hover:bg-surface-muted hover:text-foreground',
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
