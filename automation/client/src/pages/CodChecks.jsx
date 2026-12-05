import React, { useState } from 'react';
import { ShieldCheck, Copy, Phone, MessageCircle } from 'lucide-react';
import { api, dateTime, inr } from '../api';
import { Card, PageHeader, PageLoader, ErrorBox, StatusBadge, EmptyState, Tabs, Select, useAsync, useAction, useToast } from '../components/ui';

const waLink = (phone) => {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.length === 10) d = `91${d}`;
  return `https://wa.me/${d}`;
};

export default function CodChecks() {
  const [tab, setTab] = useState('');
  const { data, error, loading, reload } = useAsync(() => api.get(`/app/cod${tab ? `?status=${tab}` : ''}`), [tab]);
  const { run } = useAction();
  const toast = useToast();

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const c = data?.counts || {};
  const total = Object.values(c).reduce((a, b) => a + b, 0);

  const setStatus = (item, status) => run(item._id, () => api.patch(`/app/cod/${item._id}`, { status }), 'Updated').then(() => reload({ silent: true }));

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        icon={ShieldCheck}
        title="COD verification"
        subtitle="Every Cash-on-Delivery order gets a one-tap confirm link. Ship confirmed orders first; call the ones that did not answer; cancel the ones the customer cancelled in Admin → Orders."
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: '', label: 'All', count: total },
          { value: 'pending', label: 'Waiting', count: c.pending || 0 },
          { value: 'confirmed', label: 'Confirmed', count: c.confirmed || 0 },
          { value: 'no_response', label: 'No response', count: c.no_response || 0 },
          { value: 'cancelled', label: 'Cancelled', count: c.cancelled || 0 },
        ]}
      />
      <Card>
        {loading && !data ? (
          <PageLoader />
        ) : data.items.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-400">
                  <th className="px-5 py-3 font-semibold">Order</th>
                  <th className="px-3 py-3 font-semibold">Customer</th>
                  <th className="px-3 py-3 font-semibold">Amount</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {data.items.map((i) => (
                  <tr key={i._id}>
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-xs font-semibold text-gray-900">#{i.orderId.slice(-6).toUpperCase()}</p>
                      <p className="text-xs text-gray-400">{dateTime(i.createdAt)}</p>
                    </td>
                    <td className="px-3 py-3.5">
                      <p className="font-medium text-gray-800">{i.customerName || '—'}</p>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-gray-500">
                        {i.phone && (
                          <>
                            <a href={`tel:${i.phone}`} className="inline-flex items-center gap-1 hover:text-orange-600">
                              <Phone className="h-3 w-3" /> {i.phone}
                            </a>
                            <a href={waLink(i.phone)} target="_blank" rel="noreferrer" className="text-emerald-600 hover:text-emerald-700" title="WhatsApp">
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 font-semibold text-gray-900">{inr(i.amount)}</td>
                    <td className="px-3 py-3.5">
                      <StatusBadge status={i.status} />
                      {i.cancelReason && <p className="mt-1 max-w-[180px] text-xs text-gray-400">{i.cancelReason}</p>}
                      {i.escalatedAt && i.status === 'pending' && <p className="mt-1 text-xs text-amber-600">flagged to you</p>}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <Select
                          className="!w-36 !py-1.5 text-xs"
                          value={i.status}
                          onChange={(e) => setStatus(i, e.target.value)}
                          options={[
                            { value: 'pending', label: 'Waiting' },
                            { value: 'confirmed', label: 'Confirmed (call)' },
                            { value: 'no_response', label: 'No response' },
                            { value: 'cancelled', label: 'Cancelled' },
                          ]}
                        />
                        <button
                          title="Copy confirm link"
                          className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                          onClick={() => navigator.clipboard.writeText(i.link).then(() => toast('Confirm link copied — paste it in WhatsApp'))}
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={ShieldCheck} title="No COD orders to verify">
            Switch on “COD Order Verification” — new Cash-on-Delivery orders will show up here.
          </EmptyState>
        )}
      </Card>
    </div>
  );
}
