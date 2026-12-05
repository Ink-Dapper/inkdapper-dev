import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Megaphone, Plus, Users } from 'lucide-react';
import { api, dateTime, num } from '../api';
import { Card, PageHeader, PageLoader, ErrorBox, Button, StatusBadge, ChannelIcon, EmptyState, useAsync, useAction } from '../components/ui';

export const AUDIENCES = [
  { value: 'buyers', label: 'Customers who have ordered' },
  { value: 'no_orders', label: 'Signed up but never ordered' },
  { value: 'inactive', label: 'Lapsed customers (no recent order)' },
  { value: 'all_customers', label: 'All registered customers' },
  { value: 'newsletter', label: 'Newsletter subscribers' },
  { value: 'test', label: 'Test list (enter manually)' },
];
export const audienceLabel = (a) => AUDIENCES.find((x) => x.value === a?.type)?.label || a?.type;

export default function Campaigns() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useAsync(() => api.get('/app/campaigns'), []);
  const { busy, run } = useAction();

  React.useEffect(() => {
    if (!data?.items?.some((c) => c.status === 'sending' || c.status === 'scheduled')) return;
    const t = setInterval(() => reload({ silent: true }), 15000);
    return () => clearInterval(t);
  }, [data, reload]);

  const create = () =>
    run('new', () => api.post('/app/campaigns', { name: 'New campaign', channel: 'email', audience: { type: 'buyers', inactiveDays: 60 } })).then(
      (r) => r && navigate(`/campaigns/${r.campaign._id}`)
    );

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading && !data) return <PageLoader />;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        icon={Megaphone}
        title="Campaigns"
        subtitle="One-off broadcasts — festival sales, new drops, restocks. AI writes the copy, Autopilot handles opt-outs, quiet hours and the daily message limit."
        actions={
          <Button icon={Plus} loading={busy === 'new'} onClick={create}>
            New campaign
          </Button>
        }
      />
      <Card>
        {data.items.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-400">
                  <th className="px-5 py-3 font-semibold">Campaign</th>
                  <th className="px-3 py-3 font-semibold">Audience</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">Delivered</th>
                  <th className="px-5 py-3 font-semibold">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {data.items.map((c) => (
                  <tr key={c._id} className="cursor-pointer hover:bg-gray-50/70" onClick={() => navigate(`/campaigns/${c._id}`)}>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <ChannelIcon channel={c.channel} />
                        <div>
                          <Link to={`/campaigns/${c._id}`} className="font-semibold text-gray-900 hover:text-orange-600">
                            {c.name}
                          </Link>
                          <p className="max-w-xs truncate text-xs text-gray-400">{c.subject || c.whatsappCampaign || '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-gray-600">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-gray-400" /> {audienceLabel(c.audience)}
                      </span>
                    </td>
                    <td className="px-3 py-3.5">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-3 py-3.5 text-gray-600">
                      {c.stats?.targeted ? (
                        <span>
                          <b className="text-gray-900">{num(c.stats.sent + c.stats.simulated)}</b> / {num(c.stats.targeted)}
                          {c.stats.failed ? <span className="text-red-500"> · {c.stats.failed} failed</span> : null}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-gray-500">{dateTime(c.completedAt || c.scheduledAt || c.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={Megaphone}
            title="No campaigns yet"
            action={
              <Button icon={Plus} onClick={create}>
                Create your first campaign
              </Button>
            }
          >
            Try a "New drop" email to customers who have ordered, or a Pongal/Diwali offer on WhatsApp.
          </EmptyState>
        )}
      </Card>
    </div>
  );
}
