// Owner: M1 — Day-0 UI Kit showcase
//smoke-test page
'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { TextArea } from '@/components/ui/TextArea';
import { Select } from '@/components/ui/Select';
import { Checkbox } from '@/components/ui/Checkbox';
import { FormField } from '@/components/ui/FormField';
import { Card } from '@/components/ui/Card';
import { Badge, BookingStatusBadge } from '@/components/ui/Badge';
import { Tabs } from '@/components/ui/Tabs';
import { Modal } from '@/components/ui/Modal';
import { DataTable } from '@/components/ui/DataTable';

export default function DevUiPage() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">
          UI Kit Showcase
        </h1>
        <p className="text-sm text-muted">
          Shared Day-0 components and travel palette tokens.
        </p>
      </div>

      <Card className="space-y-4">
        <h2 className="text-base font-semibold">Buttons &amp; Badges</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button loading>Loading</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <Badge variant="neutral">Neutral</Badge>
          <Badge variant="primary">Primary</Badge>
          <Badge variant="success">Success</Badge>
          <Badge variant="warning">Warning</Badge>
          <Badge variant="danger">Danger</Badge>
          <BookingStatusBadge status="PENDING_PAYMENT" />
          <BookingStatusBadge status="CONFIRMED" />
          <BookingStatusBadge status="CANCELLED" />
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-base font-semibold">Form Controls</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Destination" required>
            <Input placeholder="e.g. Cairo, Egypt" />
          </FormField>
          <FormField label="Cabin Class" error="Please select a cabin class">
            <Select hasError defaultValue="">
              <option value="" disabled>
                Choose class...
              </option>
              <option value="ECONOMY">Economy</option>
              <option value="BUSINESS">Business</option>
            </Select>
          </FormField>
        </div>
        <FormField label="Notes" hint="Optional travel preferences">
          <TextArea rows={3} placeholder="Window seat preferred..." />
        </FormField>
        <Checkbox id="terms" label="I agree to the fare rules and conditions" />
      </Card>

      <Card className="space-y-4">
        <h2 className="text-base font-semibold">Tabs &amp; Modal</h2>
        <Tabs
          tabs={[
            {
              id: 'overview',
              label: 'Overview',
              content: (
                <p className="text-sm text-muted">
                  Overview tab panel content.
                </p>
              ),
            },
            {
              id: 'policies',
              label: 'Policies',
              content: (
                <p className="text-sm text-muted">
                  Cancellation and baggage rules.
                </p>
              ),
            },
          ]}
        />
        <div>
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            Open Sample Modal
          </Button>
        </div>
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Sample Modal"
        >
          <p className="text-sm text-muted">
            Press Escape or click outside to close.
          </p>
        </Modal>
      </Card>

      <DataTable
        columns={[
          { key: 'code', header: 'Flight' },
          { key: 'route', header: 'Route' },
          { key: 'status', header: 'Status' },
        ]}
        rows={[
          { id: '1', code: 'MS 777', route: 'CAI → LHR', status: 'Scheduled' },
          { id: '2', code: 'MS 985', route: 'CAI → JFK', status: 'Boarding' },
        ]}
      />
    </div>
  );
}
