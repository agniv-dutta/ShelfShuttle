import { useQuery } from '@tanstack/react-query';
import { IconBattery, IconRefresh, IconTruck } from '@tabler/icons-react';
import { apiRequest } from '../api/client';
import type { Shuttle } from '../api/types';
import { ErrorState, LoadingState, PageHeader } from '../components/AppShell';

export function ShuttlePage() {
  const query = useQuery({ queryKey: ['shuttle'], queryFn: () => apiRequest<Shuttle>('/api/shuttle/'), refetchInterval: () => document.visibilityState === 'visible' ? 5000 : false, refetchOnWindowFocus: true, refetchOnReconnect: true });
  if (query.isLoading) return <LoadingState label="Checking shuttle status…" />;
  if (query.isError || !query.data) return <ErrorState message={(query.error as Error)?.message ?? 'Shuttle status is unavailable.'} retry={() => void query.refetch()} />;
  const shuttle = query.data;
  const low = shuttle.battery_percent < 20;
  return <section><PageHeader eyebrow="FLEET STATUS" title="Shuttle" description="Live status of the warehouse transfer shuttle." actions={<span className="last-updated"><IconRefresh size={15} /> Refreshes every 5 seconds</span>} />
    <article className="shuttle-card">
      <div className="shuttle-card-top"><div className="shuttle-symbol"><IconTruck size={30} stroke={1.6} /></div><span className={`status-pill status-${shuttle.status.toLowerCase()}`}><i />{shuttle.status}</span></div>
      <div className="shuttle-info"><span className="eyebrow">SHUTTLE IDENTIFIER</span><h2>{shuttle.identifier}</h2><p>Warehouse floor transfer unit</p></div>
      <div className="battery-section"><div className="battery-label"><span><IconBattery size={19} /> Battery level</span><strong className={low ? 'battery-low' : ''}>{shuttle.battery_percent}%</strong></div><div className="battery-track"><div className={`battery-fill ${low ? 'battery-fill-low' : ''}`} style={{ width: `${Math.min(100, Math.max(0, shuttle.battery_percent))}%` }} /></div>{low && <p className="battery-warning">Low battery — attention may be required.</p>}</div>
      <div className="shuttle-card-foot"><span>Current status</span><strong>{shuttle.status}</strong><span>Last updated</span><strong>{shuttle.updated_at ? new Date(shuttle.updated_at).toLocaleString() : '—'}</strong></div>
    </article>
  </section>;
}
