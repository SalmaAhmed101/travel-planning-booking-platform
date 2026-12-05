// Owner: M5 (Req: PAY-04)
import React from 'react';
import { DEFAULT_CURRENCY, formatMoney } from '@/lib/format';

export function Money({
  amount,
  currency = DEFAULT_CURRENCY,
}: {
  amount: number;
  currency?: string;
}) {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const normalizedCurrency = (currency || DEFAULT_CURRENCY).toUpperCase();

  return (
    <span className="tabular-nums font-medium">
      {formatMoney(safeAmount, normalizedCurrency)}
    </span>
  );
}