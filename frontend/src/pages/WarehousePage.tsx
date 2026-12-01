import { Fragment, useMemo, useState, type FormEvent } from 'react';
import { Modal } from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconArrowDownToArc, IconArrowUpFromArc, IconBox, IconRefresh, IconTransfer } from '@tabler/icons-react';
import { apiRequest } from '../api/client';
import type { ApiError, Location, WarehouseResponse } from '../api/types';
import { useAuth } from '../auth/useAuth';
import { ErrorState, Feedback, LoadingState, PageHeader } from '../components/AppShell';

type LoadFields = { pallet_number: string; barcode: string; product_name: string; quantity: string; location: string };
const emptyLoad: LoadFields = { pallet_number: '', barcode: '', product_name: '', quantity: '1', location: '' };

export function WarehousePage() {
  const { hasRole } = useAuth();
  const canOperate = hasRole('admin', 'technician');
  const client = useQueryClient();
  const [selected, setSelected] = useState<Location | null>(null);
  const [loadOpen, setLoadOpen] = useState(false);
  const [unloadOpen, setUnloadOpen] = useState(false);
  const [fields, setFields] = useState<LoadFields>(emptyLoad);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const mapQuery = useQuery({
    queryKey: ['warehouse'],
    queryFn: () => apiRequest<WarehouseResponse>('/api/warehouse/'),
    refetchInterval: () => document.visibilityState === 'visible' ? 3000 : false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
  const warehouse = mapQuery.data;
  const locations = useMemo(() => warehouse?.locations ?? [], [warehouse]);
  const freeLocations = locations.filter((item) => !item.is_transfer && !item.occupied);
  const openLoad = (location = '') => {
    setFields({ ...emptyLoad, location });
    setFieldErrors({});
    setError('');
    setLoadOpen(true);
  };
  const refreshAfterAction = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['warehouse'] }),
      client.invalidateQueries({ queryKey: ['dashboard'] }),
      client.invalidateQueries({ queryKey: ['pallets'] }),
    ]);
  };
  const loadMutation = useMutation({
    mutationFn: (payload: Omit<LoadFields, 'quantity'> & { quantity: number }) =>
      apiRequest('/api/operations/load/', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: async () => {
      const { pallet_number, location } = fields;
      setLoadOpen(false);
      setSuccess(`Pallet ${pallet_number.trim()} loaded to ${location}.`);
      setError('');
      await refreshAfterAction();
    },
    onError: (reason: ApiError) => {
      const message = reason instanceof TypeError
        ? 'Unable to reach the warehouse server. The map will retry automatically.'
        : reason.message || 'Unable to load pallet.';
      setError(reason.status === 409
        ? `${reason.message || 'The warehouse state changed.'} Refreshing the map in case another operator changed this location.`
        : message);
      if (reason.fields) {
        const mapped: Record<string, string> = {};
        Object.entries(reason.fields).forEach(([key, messages]) => { mapped[key] = messages[0] ?? 'Invalid value'; });
        setFieldErrors(mapped);
      }
      if (reason.status === 409) void refreshAfterAction();
    },
  });
  const unloadMutation = useMutation({
    mutationFn: (location: string) => apiRequest('/api/operations/unload/', { method: 'POST', body: JSON.stringify({ location }) }),
    onSuccess: async () => {
      setUnloadOpen(false);
      setSelected(null);
      setSuccess(`Pallet returned from ${selected?.code} to A1 and removed from stock.`);
      setError('');
      await refreshAfterAction();
    },
    onError: (reason: ApiError) => {
      const message = reason instanceof TypeError
        ? 'Unable to reach the warehouse server. The map will retry automatically.'
        : reason.message || 'Unable to unload pallet.';
      setError(reason.status === 409 ? `${reason.message || 'This pallet may already have been unloaded.'} The map has been refreshed.` : message);
      if (reason.status === 409) void refreshAfterAction();
    },
  });

  function validate(): boolean {
    const errors: Record<string, string> = {};
    const palletNumber = fields.pallet_number.trim();
    const barcode = fields.barcode.trim();
    const product = fields.product_name.trim();
    if (!palletNumber) errors.pallet_number = 'Enter a pallet number.';
    else if (palletNumber.length > 32 || !/^[A-Za-z0-9_-]+$/.test(palletNumber)) errors.pallet_number = 'Use 1–32 letters, numbers, hyphens or underscores.';
    if (!barcode) errors.barcode = 'Enter a barcode.';
    else if (barcode.length < 4 || barcode.length > 64 || !/^[A-Za-z0-9_-]+$/.test(barcode)) errors.barcode = 'Use 4–64 letters, numbers, hyphens or underscores.';
    if (!product) errors.product_name = 'Enter a product name.';
    else if (product.length > 120) errors.product_name = 'Product name must be at most 120 characters.';
    const quantity = Number(fields.quantity);
    if (!fields.quantity || !Number.isInteger(quantity) || quantity < 1 || quantity > 100000) errors.quantity = 'Enter a whole number from 1 to 100,000.';
    if (!fields.location) errors.location = 'Choose a free storage location.';
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  function submitLoad(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!validate()) return;
    loadMutation.mutate({
      pallet_number: fields.pallet_number.trim(),
      barcode: fields.barcode.trim(),
      product_name: fields.product_name.trim(),
      quantity: Number(fields.quantity),
      location: fields.location,
    });
  }

  if (mapQuery.isLoading) return <LoadingState label="Connecting to the warehouse…" />;
  if (!warehouse) return <ErrorState message={(mapQuery.error as Error)?.message ?? 'The warehouse map is not available.'} retry={() => void mapQuery.refetch()} />;

  const ordered = [...locations].sort((a, b) => a.row - b.row || a.col.localeCompare(b.col));
  const updatedTime = warehouse.updated_at ? new Date(warehouse.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';

  return <section>
    <PageHeader eyebrow="LIVE FLOOR OVERVIEW" title="Warehouse map" description="Monitor storage occupancy and manage pallets across the warehouse floor."
      actions={<><span className="last-updated"><IconRefresh size={15} /> Updated {updatedTime}{mapQuery.isFetching ? ' · syncing' : ''}</span>{canOperate && <button className="button button-primary" data-testid="load-button" onClick={() => openLoad()}><IconArrowDownToArc size={18} /> Load pallet</button>}</>} />
    <Feedback message={success} />
    <Feedback message={error} kind="error" />
    {mapQuery.isError && <div className="offline-indicator"><span className="status-dot status-dot-warn" /> Live updates paused — reconnecting when the server is available.</div>}
    <div className="summary-row">
      <div className="summary-card"><span className="summary-icon summary-icon-occupied"><IconBox size={19} /></span><div><span className="summary-label">Occupied</span><strong data-testid="summary-occupied">{warehouse.summary.occupied}</strong></div><span className="summary-suffix">locations</span></div>
      <div className="summary-card"><span className="summary-icon summary-icon-free"><IconTransfer size={19} /></span><div><span className="summary-label">Available</span><strong data-testid="summary-free">{warehouse.summary.free}</strong></div><span className="summary-suffix">locations</span></div>
      <div className="summary-card"><span className="summary-icon summary-icon-total"><IconBuildingWarehouseFallback /></span><div><span className="summary-label">Storage capacity</span><strong>{warehouse.summary.total_storage}</strong></div><span className="summary-suffix">locations</span></div>
    </div>
    <div className="map-panel">
      <div className="map-panel-heading"><div><h2>Floor layout</h2><p>Select a location to inspect its status and pallet details.</p></div><div className="map-legend" data-testid="map-legend"><span><i className="legend-dot legend-free" />Free</span><span><i className="legend-dot legend-occupied" />Occupied</span><span><i className="legend-dot legend-transfer" />Transfer point</span></div></div>
      <div className="map-wrap">
        <div className="map-grid" aria-label="Warehouse locations">
          <div className="grid-corner" />
          {['A', 'B', 'C', 'D', 'E'].map((col) => <div className="grid-col-label" key={col}>{col}</div>)}
          {Array.from({ length: 5 }, (_, row) => <Fragment key={`row-${row}`}>
            <div className="grid-row-label">{row + 1}</div>
            {['A', 'B', 'C', 'D', 'E'].map((col) => {
              const code = `${col}${row + 1}`;
              const location = ordered.find((item) => item.code === code);
              if (!location) return <div key={code} className="warehouse-cell cell-unavailable" />;
              const state = location.is_transfer ? 'transfer' : location.occupied ? 'occupied' : 'free';
              const cellLabel = location.is_transfer ? `${code}, transfer point` : `${code}, ${location.occupied ? `occupied, pallet ${location.pallet?.pallet_number ?? ''}` : 'free'}`;
              return <button key={code} type="button" aria-label={cellLabel} data-testid={`cell-${code}`} className={`warehouse-cell cell-${state}`} onClick={() => { setSelected(location); setSuccess(''); setError(''); }}>
                <span className="cell-code">{code}</span>
                {location.is_transfer ? <><IconTransfer size={21} /><span className="cell-state">Transfer point</span></> :
                  <><span className="cell-state">{location.occupied ? 'Occupied' : 'Free'}</span>{location.occupied && <span className="cell-pallet">{location.pallet?.pallet_number || location.pallet?.product_name || 'Pallet'}</span>}</>}
              </button>;
            })}
          </Fragment>)}
        </div>
      </div>
      <div className="map-footnote"><span><span className="live-dot" /> Updates automatically every 3 seconds</span><span>Transfer point A1 is not a storage location</span></div>
    </div>

    <Modal opened={Boolean(selected)} onClose={() => setSelected(null)} title={<span className="modal-title">Location {selected?.code}</span>} centered radius="md" size="md">
      {selected && <div className="location-details">
        {selected.is_transfer ? <div className="transfer-card"><IconTransfer size={21} /><div><strong>Transfer point</strong><span>Pallets enter and leave warehouse stock here.</span></div></div> :
          selected.pallet ? <><div className="detail-state"><span className="status-dot status-dot-danger" /> Occupied</div><dl className="detail-list">
            <div><dt>Pallet number</dt><dd>{selected.pallet.pallet_number}</dd></div><div><dt>Barcode</dt><dd>{selected.pallet.barcode}</dd></div>
            <div><dt>Product</dt><dd>{selected.pallet.product_name}</dd></div><div><dt>Quantity</dt><dd>{selected.pallet.quantity.toLocaleString()}</dd></div>
            <div><dt>Location</dt><dd>{selected.code}</dd></div><div><dt>Loaded at</dt><dd>{selected.pallet.loaded_at ? new Date(selected.pallet.loaded_at).toLocaleString() : '—'}</dd></div>
            <div><dt>Loaded by</dt><dd>{selected.pallet.loaded_by || '—'}</dd></div>
          </dl></> : <div className="free-location-card"><span className="status-dot status-dot-success" /><strong>Free</strong><p>This storage location is ready for a pallet.</p></div>}
        <div className="modal-actions">{canOperate && !selected.is_transfer && (selected.occupied
          ? <button className="button button-danger" data-testid="unload-button" onClick={() => setUnloadOpen(true)}><IconArrowUpFromArc size={17} /> Unload pallet</button>
          : <button className="button button-primary" onClick={() => openLoad(selected.code)}><IconArrowDownToArc size={17} /> Load here</button>)}
          <button className="button button-secondary" onClick={() => setSelected(null)}>Close</button>
        </div>
      </div>}
    </Modal>

    <Modal opened={loadOpen} onClose={() => { if (!loadMutation.isPending) setLoadOpen(false); }} title={<span className="modal-title">Load a pallet</span>} centered radius="md" size="md">
      <form className="form-stack load-form" data-testid="load-dialog" onSubmit={submitLoad} noValidate>
        <p className="modal-description">Enter pallet details and choose an available storage location.</p>
        <label>Pallet number<input data-testid="field-pallet-number" value={fields.pallet_number} onChange={(e) => setFields({ ...fields, pallet_number: e.target.value })} placeholder="e.g. PAL-102" />{fieldErrors.pallet_number && <small className="field-error">{fieldErrors.pallet_number}</small>}</label>
        <label>Barcode<input data-testid="field-barcode" value={fields.barcode} onChange={(e) => setFields({ ...fields, barcode: e.target.value })} placeholder="4–64 characters" />{fieldErrors.barcode && <small className="field-error">{fieldErrors.barcode}</small>}</label>
        <label>Item / product name<input data-testid="field-product" value={fields.product_name} onChange={(e) => setFields({ ...fields, product_name: e.target.value })} placeholder="Product name" />{fieldErrors.product_name && <small className="field-error">{fieldErrors.product_name}</small>}</label>
        <label>Quantity<input data-testid="field-quantity" type="number" min="1" max="100000" value={fields.quantity} onChange={(e) => setFields({ ...fields, quantity: e.target.value })} />{fieldErrors.quantity && <small className="field-error">{fieldErrors.quantity}</small>}</label>
        <label>Destination location<select data-testid="field-location" value={fields.location} onChange={(e) => setFields({ ...fields, location: e.target.value })}><option value="">Select a free location</option>{freeLocations.map((location) => <option key={location.code} value={location.code}>{location.code}</option>)}</select>{fieldErrors.location && <small className="field-error">{fieldErrors.location}</small>}</label>
        {error && <div role="alert" className="inline-error">{error}</div>}
        <div className="modal-actions"><button className="button button-primary" data-testid="load-submit" type="submit" disabled={loadMutation.isPending}>{loadMutation.isPending && <span className="spinner spinner-white" />}{loadMutation.isPending ? 'Loading pallet…' : 'Confirm load'}</button><button type="button" className="button button-secondary" onClick={() => setLoadOpen(false)} disabled={loadMutation.isPending}>Cancel</button></div>
      </form>
    </Modal>

    <Modal opened={unloadOpen} onClose={() => setUnloadOpen(false)} title={<span className="modal-title">Unload pallet?</span>} centered radius="md" size="sm">
      {selected?.pallet && <div className="form-stack"><p className="modal-description"><strong>{selected.pallet.pallet_number}</strong> · {selected.pallet.product_name} · Qty {selected.pallet.quantity} · {selected.code}<br /><br />Return this pallet to A1 and remove it from current stock?</p>{error && <div role="alert" className="inline-error">{error}</div>}<div className="modal-actions"><button className="button button-danger" data-testid="unload-confirm" disabled={unloadMutation.isPending} onClick={() => unloadMutation.mutate(selected.code)}>{unloadMutation.isPending ? 'Unloading…' : 'Confirm unload'}</button><button className="button button-secondary" onClick={() => setUnloadOpen(false)}>Cancel</button></div></div>}
    </Modal>
  </section>;
}

function IconBuildingWarehouseFallback() {
  return <span className="total-icon" aria-hidden="true">⌂</span>;
}
