export type Role = 'admin' | 'auditor' | 'technician';

export interface User {
  id: number;
  username: string;
  role: Role;
  is_active: boolean;
}

export interface Pallet {
  id: number;
  pallet_number: string;
  barcode: string;
  product_name: string;
  quantity: number;
  status?: string;
  location: string | null;
  loaded_at: string;
  loaded_by: string;
  unloaded_at?: string | null;
}

export interface Location {
  code: string;
  row: number;
  col: string;
  is_transfer: boolean;
  occupied: boolean;
  pallet: Pallet | null;
}

export interface WarehouseResponse {
  locations: Location[];
  summary: { occupied: number; free: number; total_storage: number };
  updated_at: string;
}

export interface Shuttle {
  identifier: string;
  status: string;
  battery_percent: number;
  updated_at: string;
}

export interface DashboardResponse {
  current: { occupied: number; free: number; total_storage: number; occupancy_percent: number };
  history: Array<{ date: string; occupied: number; free: number; total_storage: number }>;
  pallets: Pallet[];
  recent_events: Array<{
    id?: number;
    type: string;
    user: string;
    timestamp: string;
    pallet_number: string;
    product_name?: string;
    quantity?: number;
    location: string;
  }>;
  shuttle?: Shuttle;
  definitions: string;
}

export interface ApiError extends Error {
  status: number;
  code?: string;
  fields?: Record<string, string[]>;
}
