'use client';

import React, { useState } from 'react';
import { apiFetch, Button, Card, CardContent, CardHeader, CardTitle, Input, useErp } from '@retail-erp/ui';

export function CashRegisterView() {
  const { pushToast } = useErp();
  const [registerId, setRegisterId] = useState('');
  const [openingRupees, setOpeningRupees] = useState('2000');
  const [sessionId, setSessionId] = useState('');
  const [countedRupees, setCountedRupees] = useState('2000');

  async function openShift(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ id: string }>('/pos/cash-sessions/open', {
        method: 'POST',
        body: { registerId, openingMinor: Math.round(Number(openingRupees) * 100) },
      });
      setSessionId(res.id);
      pushToast({ title: 'Cash shift opened', description: `Session ${res.id.slice(0, 8)}`, variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Failed to open shift', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    }
  }

  async function closeShift(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/pos/cash-sessions/close', {
        method: 'POST',
        body: { sessionId, countedMinor: Math.round(Number(countedRupees) * 100) },
      });
      pushToast({ title: 'Day closing recorded', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Day closing failed', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    }
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Open Cashier Shift</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={openShift} className="space-y-3">
            <Input required placeholder="Register UUID" value={registerId} onChange={(e) => setRegisterId(e.target.value)} />
            <Input required type="number" min="0" step="0.01" placeholder="Opening Float (INR)" value={openingRupees} onChange={(e) => setOpeningRupees(e.target.value)} />
            <Button type="submit">Open Shift</Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Close Shift & Day Closing</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={closeShift} className="space-y-3">
            <Input required placeholder="Cash Session UUID" value={sessionId} onChange={(e) => setSessionId(e.target.value)} />
            <Input required type="number" min="0" step="0.01" placeholder="Counted Cash (INR)" value={countedRupees} onChange={(e) => setCountedRupees(e.target.value)} />
            <Button type="submit" variant="secondary">Submit Day Closing</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
