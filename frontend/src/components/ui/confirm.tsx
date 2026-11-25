// Day-0 stub — Owner: M2 (Req: GEN-03)
'use client';

import React, { createContext, useContext } from 'react';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn>(async (opts) =>
  typeof window !== 'undefined' ? window.confirm(opts.message) : false,
);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export function useConfirm(): ConfirmFn {
  return useContext(ConfirmContext);
}
