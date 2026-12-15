import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import type { Plan } from '../lib/types';

// Fallback so the page renders even if the API is down (matches V2 seed data).
const FALLBACK: Plan[] = [
  { code: 'FREE', name: 'Free', pricePaise: 0, billingPeriod: 'YEARLY', features: [] },
  { code: 'STARTER', name: 'Starter', pricePaise: 9900, billingPeriod: 'YEARLY', features: [] },
  { code: 'BUSINESS', name: 'Business', pricePaise: 49900, billingPeriod: 'YEARLY', features: [] },
  { code: 'BUSINESS_PLUS', name: 'Business Plus', pricePaise: 99900, billingPeriod: 'YEARLY', features: [] },
];

export default function Pricing() {
  const [plans, setPlans] = useState<Plan[]>(FALLBACK);

  useEffect(() => {
    api<Plan[]>('/plans').then(setPlans).catch(() => undefined);
  }, []);

  const allFeatures = Array.from(
    new Map(plans.flatMap((p) => p.features).map((f) => [f.code, f.name])).entries(),
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-14">
      <h1 className="text-3xl font-bold">Simple annual pricing</h1>
      <p className="mt-2 text-slate-600">Office editors are free forever. Pay only for cloud and business features.</p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4 sm:gap-5">
        {plans.map((p) => (
          <div key={p.code} className={`rounded-xl border bg-white p-6 shadow-sm ${p.code === 'BUSINESS' ? 'border-indigo-500 ring-1 ring-indigo-500' : 'border-slate-200'}`}>
            <h2 className="font-semibold">{p.name}</h2>
            <div className="mt-3 text-3xl font-bold">
              &#8377;{(p.pricePaise / 100).toLocaleString('en-IN')}
              <span className="text-sm font-normal text-slate-500">/year</span>
            </div>
            {p.description && <p className="mt-2 text-sm text-slate-500">{p.description}</p>}
            <Link to={p.code === 'FREE' ? '/sheet' : '/login'} className="mt-5 flex min-h-11 items-center justify-center rounded-md bg-indigo-600 px-4 py-2 text-center text-sm font-medium text-white hover:bg-indigo-700">
              {p.code === 'FREE' ? 'Start free' : 'Get started'}
            </Link>
          </div>
        ))}
      </div>

      {allFeatures.length > 0 && (
        <div className="mt-10 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="bg-slate-50">
                <th className="px-4 py-3 text-left">Feature</th>
                {plans.map((p) => <th key={p.code} className="px-4 py-3 text-center">{p.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {allFeatures.map(([code, name]) => (
                <tr key={code} className="border-t border-slate-100">
                  <td className="px-4 py-2">{name}</td>
                  {plans.map((p) => {
                    const f = p.features.find((x) => x.code === code);
                    return (
                      <td key={p.code} className="px-4 py-2 text-center">
                        {f ? <span className="text-emerald-700">{f.display ?? 'Yes'}</span> : <span className="text-slate-300">-</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 text-xs text-slate-500">Prices are illustrative and exclude GST. Final pricing will be confirmed before launch.</p>
    </div>
  );
}
