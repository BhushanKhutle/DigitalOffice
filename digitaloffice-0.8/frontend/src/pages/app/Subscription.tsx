import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';
import type { Plan } from '../../lib/types';

export default function Subscription() {
  const [plans, setPlans] = useState<Plan[]>([]);

  useEffect(() => {
    api<Plan[]>('/plans').then(setPlans).catch(() => undefined);
  }, []);

  return (
    <>
      <PageHeader title="Subscription" subtitle="Current plan: Free" />
      <Alert kind="info">
        Online payments (Razorpay / Cashfree) are scheduled for Phase 4. All business tools are unlocked during development.
      </Alert>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-5">
        {plans.map((p) => (
          <Card key={p.code} title={p.name} actions={p.code === 'FREE' ? <Badge tone="green">Current</Badge> : null}>
            <div className="text-2xl font-bold">&#8377;{(p.pricePaise / 100).toLocaleString('en-IN')}<span className="text-sm font-normal text-slate-500">/year</span></div>
            <ul className="mt-3 space-y-1 text-sm text-slate-600">
              {p.features.map((f) => (
                <li key={f.code}>
                  {f.name}
                  {f.display && f.display !== 'Yes' && <span className="text-slate-400"> ({f.display})</span>}
                </li>
              ))}
            </ul>
            <Button className="mt-4 w-full" disabled>{p.code === 'FREE' ? 'Active' : 'Upgrade (coming soon)'}</Button>
          </Card>
        ))}
      </div>
    </>
  );
}
