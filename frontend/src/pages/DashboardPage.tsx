import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { IconArrowDownLeft, IconArrowUpRight, IconSearch } from '@tabler/icons-react';
import { apiRequest } from '../api/client';
import type { DashboardResponse, Pallet } from '../api/types';
import { ErrorState, LoadingState, PageHeader } from '../components/AppShell';

export function DashboardPage() {
  const query = useQuery({ queryKey: ['dashboard'], queryFn: () => apiRequest<DashboardResponse>('/api/dashboard/'), refetchInterval: () => document.visibilityState === 'visible' ? 15000 : false, refetchOnWindowFocus: true, refetchOnReconnect: true });
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<keyof Pallet>('pallet_number');
  const [ascending, setAscending] = useState(true);
  const pallets = useMemo(() => {
    const records = (query.data?.pallets ?? []).filter((pallet) => `${pallet.pallet_number} ${pallet.barcode} ${pallet.product_name} ${pallet.location ?? ''}`.toLowerCase().includes(search.toLowerCase()));
    return records.sort((a, b) => String(a[sortBy] ?? '').localeCompare(String(b[sortBy] ?? ''), undefined, { numeric: true }) * (ascending ? 1 : -1));
  }, [query.data, search, sortBy, ascending]);
  if (query.isLoading) return <LoadingState label="Preparing warehouse insights…" />;
  if (query.isError || !query.data) return <ErrorState message={(query.error as Error)?.message ?? 'Dashboard data is unavailable.'} retry={() => void query.refetch()} />;
  const data = query.data;
  const chartData = data.history.map((item) => ({ ...item, day: new Date(`${item.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) }));
  const setSort = (field: keyof Pallet) => {
    if (sortBy === field) setAscending(!ascending);
    else { setSortBy(field); setAscending(true); }
  };
  return <section><PageHeader eyebrow="WAREHOUSE INSIGHTS" title="Dashboard" description="Current capacity and stock activity at a glance." />
    <div className="kpi-grid">
      <article className="kpi-card"><div className="kpi-icon kpi-red"><IconArrowUpRight size={19} /></div><span>Occupied</span><strong data-testid="kpi-occupied">{data.current.occupied}</strong><small>storage locations</small></article>
      <article className="kpi-card"><div className="kpi-icon kpi-green"><IconArrowDownLeft size={19} /></div><span>Free</span><strong data-testid="kpi-free">{data.current.free}</strong><small>storage locations</small></article>
      <article className="kpi-card"><div className="kpi-icon kpi-blue">⌂</div><span>Total capacity</span><strong>{data.current.total_storage}</strong><small>storage locations</small></article>
      <article className="kpi-card"><div className="kpi-icon kpi-purple">%</div><span>Occupancy</span><strong>{Math.round(data.current.occupancy_percent)}<small className="percent-sign">%</small></strong><small>of total capacity</small></article>
    </div>
    <div className="dashboard-two-col">
      <article className="content-card chart-card"><div className="section-heading"><div><h2>Occupancy history</h2><p>Storage use over the last seven days</p></div><span className="chart-period">7 DAYS</span></div>
        <div className="chart-container" data-testid="occupancy-chart" role="img" aria-label="Bar chart showing occupied and free storage locations over the past seven days"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 10, right: 12, left: -20, bottom: 4 }} barCategoryGap="30%"><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#e9edf3" /><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: '#778196', fontSize: 11 }} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#778196', fontSize: 11 }} /><Tooltip cursor={{ fill: '#f5f7fa' }} /><Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 10 }} /><Bar dataKey="occupied" name="Occupied" stackId="capacity" fill="#df6c60" radius={[0, 0, 0, 0]} /><Bar dataKey="free" name="Free" stackId="capacity" fill="#3ba77c" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
        <p className="chart-caption">{data.definitions || 'Today is live; previous days are end-of-day sample data.'}</p>
      </article>
      <article className="content-card activity-card"><div className="section-heading"><div><h2>Recent activity</h2><p>Latest pallet movements</p></div></div>
        {data.recent_events.length ? <ul className="activity-list">{data.recent_events.slice(0, 8).map((event, index) => <li key={event.id ?? `${event.timestamp}-${index}`}><span className={`activity-icon ${event.type.toLowerCase()}`}>{event.type.toLowerCase() === 'load' ? <IconArrowDownLeft size={17} /> : <IconArrowUpRight size={17} />}</span><div><strong>{event.type === 'LOAD' ? 'Pallet loaded' : 'Pallet unloaded'}</strong><span>{event.pallet_number} · {event.location}</span><small>{event.user} · {event.timestamp ? new Date(event.timestamp).toLocaleString() : '—'}</small></div></li>)}</ul> : <div className="empty-state">No pallet activity yet.</div>}
      </article>
    </div>
    <article className="content-card pallet-table-card"><div className="section-heading"><div><h2>In-stock pallets</h2><p>{data.pallets.length} pallets currently in the warehouse</p></div><label className="table-search"><IconSearch size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search pallets…" aria-label="Search pallets" /></label></div>
      <div className="table-scroll"><table><thead><tr>{([['pallet_number', 'Pallet number'], ['barcode', 'Barcode'], ['product_name', 'Product'], ['quantity', 'Quantity'], ['location', 'Location'], ['loaded_at', 'Loaded at'], ['loaded_by', 'Loaded by']] as const).map(([field, label]) => <th key={field}><button className="sort-button" onClick={() => setSort(field)}>{label}{sortBy === field ? (ascending ? ' ↑' : ' ↓') : ''}</button></th>)}</tr></thead><tbody>
        {pallets.length ? pallets.map((pallet) => <tr key={pallet.id}><td className="table-strong">{pallet.pallet_number}</td><td>{pallet.barcode}</td><td>{pallet.product_name}</td><td>{pallet.quantity.toLocaleString()}</td><td><span className="location-tag">{pallet.location || '—'}</span></td><td>{pallet.loaded_at ? new Date(pallet.loaded_at).toLocaleString() : '—'}</td><td>{pallet.loaded_by || '—'}</td></tr>) : <tr><td colSpan={7} className="empty-row">No matching pallets.</td></tr>}
      </tbody></table></div>
    </article>
  </section>;
}
