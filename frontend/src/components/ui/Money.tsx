// Day-0 stub — Owner: M5 (Req: PAY-04)
import React from 'react';

export function Money({
  amount,
  currency = 'USD',
}: {
  amount: number;
  currency?: string;
}) {
  return (
    <span>
      {currency} {amount}
    </span>
  );
}