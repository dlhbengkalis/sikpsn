export type Kind = 'masuk' | 'pemilahan' | 'keluar';

export interface Facility {
  id: string;
  name: string;
  type: string;
  type_label: string;
  address?: string;
  city?: string;
  province?: string;
}

export interface Vehicle {
  id: string;
  license_number: string;
  type: string;
  capacity?: string;
  city_code?: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  facility_id: string;
}

export interface TpaStatus {
  is_tpa: boolean;
  inputs_enabled: boolean;
  period: string;
  gas_metan_id: string | null;
  updated_at: string | null;
  message: string | null;
}

export interface Bootstrap {
  mode?: 'local' | 'live';
  user: User;
  facility: Facility;
  facilities: Facility[];
  vehicles: Vehicle[];
  facility_type_labels: Record<string, string>;
  tpa_status: TpaStatus;
  stats_available?: boolean;
  today: string;
}

export interface Entry {
  id: string;
  kind: Kind;
  occurred_at: string;
  unit: 'M3' | 'TON' | 'KG';
  amount: number;
  sorted_total: number | null;
  notes: string;
  breakdown: Record<string, number>;
  vehicle: { id: string; license_number: string; type: string; capacity?: string } | null;
  source_facility: Facility | null;
  dest_facility: Facility | null;
  created_at: string;
}

export interface StatsBucket {
  count: number;
  total: number;
}

export interface DashboardData {
  mode?: 'local' | 'live';
  user: User;
  facility: Facility;
  tpa_status: TpaStatus;
  stats: { masuk: StatsBucket; keluar: StatsBucket; pemilahan: StatsBucket };
  stats_available?: boolean;
  recent: Entry[];
}

export interface PageResult {
  mode?: 'local' | 'live';
  filters_supported?: boolean;
  data: Entry[];
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface UploadedFile {
  name: string;
  original_name: string;
  size: number;
  type: string;
  url: string;
}

export interface Penutupan {
  id: string;
  tanggal: string;
  luas: number | null;
  files: UploadedFile[];
  created_at: string;
  updated_at: string;
}

export interface GasMetan {
  id: string;
  period: string;
  utilized: boolean;
  notes: string;
  files: UploadedFile[];
  created_at: string;
  updated_at: string;
}

export interface UjiLab {
  id: string;
  tanggal: string;
  files: UploadedFile[];
  created_at: string;
}
