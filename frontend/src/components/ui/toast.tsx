// Day-0 stub — Owner: M4 (Req: GEN-16)
'use client';

import React, { createContext, useContext } from 'react';

interface ToastApi {
  success: (msg: string) => void;
  error: (msg: string) => void;
}

const ToastContext = createContext<ToastApi>({
  success: () => {},
  error: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export function useToast(): ToastApi {
  return useContext(ToastContext);
}