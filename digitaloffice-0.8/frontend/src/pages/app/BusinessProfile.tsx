import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Field, inputCls, PageHeader } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useBusiness } from '../../lib/business';
import { STATES } from '../../lib/states';
import type { Business } from '../../lib/types';
import { DocumentLayoutSettings } from './DocumentLayoutSettings';

type Form = Omit<Business, 'id' | 'logoDataUrl' | 'documentSettings'>;

const empty: Form = {
  name: '', legalName: '', gstin: '', stateCode: '', addressLine1: '', addressLine2: '', city: '',
  pincode: '', phone: '', email: '', invoicePrefix: 'INV', bankDetails: '',
};

export default function BusinessProfile() {
  const { business, businesses, refresh, setActive } = useBusiness();
  const navigate = useNavigate();
  const [form, setForm] = useState<Form>(empty);
  const [creatingNew, setCreatingNew] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const isNew = creatingNew || !business;

  // Scroll to the layout section when opened via /app/business#layout
  useEffect(() => {
    if (window.location.hash === '#layout' && business) {
      setTimeout(() => document.getElementById('layout')?.scrollIntoView({ behavior: 'smooth' }), 100);
    }
  }, [business?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (business && !creatingNew) {
      const f = { ...empty };
      (Object.keys(empty) as (keyof Form)[]).forEach((k) => {
        f[k] = (business[k] as string | undefined) ?? '';
      });
      setForm(f);
    } else {
      setForm(empty);
    }
  }, [business, creatingNew]);

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const onGstin = (v: string) => {
    const g = v.toUpperCase();
    setForm((f) => ({ ...f, gstin: g, stateCode: /^\d{2}/.test(g) ? g.slice(0, 2) : f.stateCode }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (isNew) {
        const created = await api<Business>('/businesses', { method: 'POST', body: form });
        await refresh();
        setActive(created.id);
        setCreatingNew(false);
        navigate('/app');
      } else {
        await api<Business>(`/businesses/${business!.id}`, { method: 'PUT', body: form });
        await refresh();
        setMsg({ kind: 'success', text: 'Business profile saved.' });
      }
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title={isNew ? 'Set up your business' : 'Business profile'}
        subtitle={businesses.length === 0 ? 'Add your business details once. They appear on every invoice.' : undefined}
        actions={
          business && !creatingNew ? (
            <Button variant="secondary" onClick={() => setCreatingNew(true)}>Add another business</Button>
          ) : creatingNew ? (
            <Button variant="secondary" onClick={() => setCreatingNew(false)}>Cancel</Button>
          ) : null
        }
      />
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <form onSubmit={submit}>
        <Card>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Business / shop name *">
              <input className={inputCls} value={form.name} onChange={set('name')} required maxLength={200} />
            </Field>
            <Field label="Legal name">
              <input className={inputCls} value={form.legalName} onChange={set('legalName')} maxLength={200} />
            </Field>
            <Field label="GSTIN" hint="Leave blank if not GST-registered">
              <input className={inputCls} value={form.gstin} onChange={(e) => onGstin(e.target.value)} maxLength={15} placeholder="27ABCDE1234F1Z5" />
            </Field>
            <Field label="State *" hint="Used to decide CGST+SGST vs IGST">
              <select className={inputCls} value={form.stateCode} onChange={set('stateCode')} required>
                <option value="">Select state</option>
                {STATES.map((s) => (
                  <option key={s.code} value={s.code}>{s.code} - {s.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Address line 1">
              <input className={inputCls} value={form.addressLine1} onChange={set('addressLine1')} />
            </Field>
            <Field label="Address line 2">
              <input className={inputCls} value={form.addressLine2} onChange={set('addressLine2')} />
            </Field>
            <Field label="City">
              <input className={inputCls} value={form.city} onChange={set('city')} />
            </Field>
            <Field label="PIN code">
              <input className={inputCls} value={form.pincode} onChange={set('pincode')} maxLength={6} inputMode="numeric" />
            </Field>
            <Field label="Phone">
              <input className={inputCls} value={form.phone} onChange={set('phone')} />
            </Field>
            <Field label="Email">
              <input className={inputCls} type="email" value={form.email} onChange={set('email')} />
            </Field>
            <Field label="Invoice prefix" hint="Up to 5 letters/digits, e.g. INV -> INV/26-27/0001">
              <input className={inputCls} value={form.invoicePrefix} onChange={set('invoicePrefix')} maxLength={5} />
            </Field>
            <Field label="Bank details (printed on invoice)">
              <textarea className={inputCls} rows={3} value={form.bankDetails} onChange={set('bankDetails')} placeholder="Bank, A/c no, IFSC, UPI ID" />
            </Field>
          </div>
          <div className="mt-6 flex justify-end">
            <Button type="submit" disabled={busy}>{busy ? 'Saving...' : isNew ? 'Create business' : 'Save changes'}</Button>
          </div>
        </Card>
      </form>
      {!isNew && <DocumentLayoutSettings />}
    </>
  );
}
