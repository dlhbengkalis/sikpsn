-- SIKPSN: jalankan SEKALI di Supabase SQL Editor proyek baru (skema + bucket + data demo).

-- SIKPSN Fasilitas Persampahan: skema khusus aplikasi.
-- Hanya diakses oleh Edge Function "sikpsn-api" (koneksi DB langsung); tidak diekspos ke PostgREST.
create schema if not exists sikpsn;
revoke all on schema sikpsn from public, anon, authenticated;

create table if not exists sikpsn.facilities (
  id text primary key,
  name text not null,
  type text not null,
  address text,
  city text,
  province text,
  created_at timestamptz not null default now()
);

create table if not exists sikpsn.users (
  id text primary key,
  email text not null unique,
  password_hash text not null,
  name text not null,
  role text not null,
  facility_id text not null references sikpsn.facilities(id),
  created_at timestamptz not null default now()
);

create table if not exists sikpsn.vehicles (
  id text primary key,
  user_id text not null references sikpsn.users(id) on delete cascade,
  license_number text not null,
  type text not null,
  capacity text,
  city_code text,
  created_at timestamptz not null default now()
);

create table if not exists sikpsn.waste_entries (
  id text primary key,
  user_id text not null references sikpsn.users(id),
  facility_id text not null references sikpsn.facilities(id),
  kind text not null check (kind in ('masuk','keluar','pemilahan')),
  occurred_at timestamptz not null,
  vehicle_id text references sikpsn.vehicles(id) on delete set null,
  source_facility_id text references sikpsn.facilities(id),
  dest_facility_id text references sikpsn.facilities(id),
  unit text not null default 'M3',
  amount double precision not null default 0,
  sorted_total double precision,
  breakdown jsonb,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists idx_entries_facility_date on sikpsn.waste_entries(facility_id, occurred_at desc);

create table if not exists sikpsn.penutupan (
  id text primary key,
  facility_id text not null references sikpsn.facilities(id),
  user_id text not null references sikpsn.users(id),
  tanggal date not null,
  luas double precision,
  files jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists sikpsn.gas_metan (
  id text primary key,
  facility_id text not null references sikpsn.facilities(id),
  user_id text not null references sikpsn.users(id),
  period text not null,
  utilized boolean not null default false,
  notes text,
  files jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (facility_id, period)
);

create table if not exists sikpsn.uji_lab (
  id text primary key,
  facility_id text not null references sikpsn.facilities(id),
  user_id text not null references sikpsn.users(id),
  tanggal date not null,
  files jsonb not null default '[]',
  created_at timestamptz not null default now()
);

-- Sesi akun demo/lokal
create table if not exists sikpsn.sessions (
  token_hash text primary key,
  user_id text not null references sikpsn.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- Sesi mode SIKPSN Produksi: hanya cookie/token sesi KemenLH (bukan kata sandi), kedaluwarsa 8 jam.
create table if not exists sikpsn.live_sessions (
  token_hash text primary key,
  data jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

do $$
declare t text;
begin
  foreach t in array array['facilities','users','vehicles','waste_entries','penutupan','gas_metan','uji_lab','sessions','live_sessions'] loop
    execute format('alter table sikpsn.%I enable row level security', t);
    execute format('revoke all on sikpsn.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- Bucket privat untuk lampiran (unduhan lewat signed URL dari Edge Function)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sikpsn', 'sikpsn', false, 1048576, array['application/pdf','image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

-- dibuat otomatis oleh build-seed.mjs; aman dijalankan ulang (reset data demo)

begin;

delete from sikpsn.sessions; delete from sikpsn.live_sessions; delete from sikpsn.uji_lab; delete from sikpsn.gas_metan; delete from sikpsn.penutupan; delete from sikpsn.waste_entries; delete from sikpsn.vehicles; delete from sikpsn.users; delete from sikpsn.facilities;

insert into sikpsn.facilities (id, name, type, address, city, province) values
  ('85160', 'Aming', 'sektorinformal', 'Bengkalis', 'Kab. Bengkalis', 'Riau'),
  ('85161', 'AYU', 'sektorinformal', 'Bathin Solapan', 'Kab. Bengkalis', 'Riau'),
  ('85162', 'BAGUS', 'sektorinformal', 'Mandau', 'Kab. Bengkalis', 'Riau'),
  ('85155', 'Bank Berseri', 'banksampahunit', 'Bathin Solapan', 'Kab. Bengkalis', 'Riau'),
  ('85143', 'Bank Sampah Alpin', 'banksampahunit', 'Wonosari', 'Kab. Bengkalis', 'Riau'),
  ('85152', 'Bank Sampah Balai Raja', 'banksampahunit', 'Pinggir', 'Kab. Bengkalis', 'Riau'),
  ('85159', 'Bank Sampah Berseri', 'banksampahinduk', 'Jl. Hasanudin Bengkalis', 'Kab. Bengkalis', 'Riau'),
  ('85158', 'Bank Sampah Bersih Itu Ibadah', 'banksampahunit', 'Bukit Batu', 'Kab. Bengkalis', 'Riau'),
  ('85154', 'Bank Sampah Bumi Hijau Recycle', 'banksampahunit', 'Air Jamban', 'Kab. Bengkalis', 'Riau'),
  ('85145', 'Bank Sampah GPS Putri Hijau', 'banksampahunit', 'Pangkalan Batang', 'Kab. Bengkalis', 'Riau'),
  ('85153', 'Bank Sampah Indah', 'banksampahunit', 'Bathin Solapan', 'Kab. Bengkalis', 'Riau'),
  ('85150', 'Bank Sampah Indah Jaya', 'banksampahunit', 'Duri', 'Kab. Bengkalis', 'Riau'),
  ('85156', 'Bank Sampah KSM Membar', 'banksampahunit', 'Mentayan', 'Kab. Bengkalis', 'Riau'),
  ('85148', 'Bank Sampah Lestari', 'banksampahunit', 'JL. Yos Sudarso', 'Kab. Bengkalis', 'Riau'),
  ('85151', 'Bank Sampah Mekar Sekuntum', 'banksampahunit', 'Kelebuk', 'Kab. Bengkalis', 'Riau'),
  ('85146', 'Bank Sampah Nurhasan', 'banksampahunit', 'JL. Kelapapati Laut', 'Kab. Bengkalis', 'Riau'),
  ('85144', 'Bank Sampah Peduli Lingkungan', 'banksampahunit', 'JL. Berancah', 'Kab. Bengkalis', 'Riau'),
  ('85149', 'Bank Sampah Pematang Pudu', 'banksampahunit', 'Mandau', 'Kab. Bengkalis', 'Riau'),
  ('85157', 'Bank Sampah Seroja', 'banksampahunit', 'Jl. Taman Sari', 'Kab. Bengkalis', 'Riau'),
  ('85147', 'Bank Sampah Suai Cahaya', 'banksampahunit', 'JL. Panglima Minal', 'Kab. Bengkalis', 'Riau'),
  ('85163', 'DAHLAN', 'sektorinformal', 'Bengkalis', 'Kab. Bengkalis', 'Riau'),
  ('85164', 'EKO', 'sektorinformal', 'Bukit Batu', 'Kab. Bengkalis', 'Riau'),
  ('85165', 'ELVIN', 'sektorinformal', 'Bukit Batu', 'Kab. Bengkalis', 'Riau'),
  ('85166', 'HASNAH', 'sektorinformal', 'Bengkalis', 'Kab. Bengkalis', 'Riau'),
  ('85167', 'HENDRI', 'sektorinformal', 'Bantan', 'Kab. Bengkalis', 'Riau'),
  ('85168', 'HOTMA', 'sektorinformal', 'Mandau', 'Kab. Bengkalis', 'Riau'),
  ('85169', 'HOTMAIDA PASARIBU', 'sektorinformal', 'Bathin Solapan', 'Kab. Bengkalis', 'Riau'),
  ('85170', 'IMAM', 'sektorinformal', 'Jl. Panglima Minal Desa Senggoro', 'Kab. Bengkalis', 'Riau'),
  ('85199', 'Insinerator Chevron', 'sumber_energi', 'Duri', 'Kab. Bengkalis', 'Riau'),
  ('85198', 'Insinerator RSUD', 'sumber_energi', 'Bengkalis', 'Kab. Bengkalis', 'Riau'),
  ('85171', 'ISHAK', 'sektorinformal', 'Bengkalis', 'Kab. Bengkalis', 'Riau'),
  ('85172', 'ISMAIL', 'sektorinformal', 'Bukit Batu', 'Kab. Bengkalis', 'Riau'),
  ('85173', 'ISNAELI', 'sektorinformal', 'Bengkalis', 'Kab. Bengkalis', 'Riau'),
  ('85174', 'JABAIDAH', 'sektorinformal', 'Bathin Solapan', 'Kab. Bengkalis', 'Riau'),
  ('85175', 'KEVIN', 'sektorinformal', 'Bukit Batu', 'Kab. Bengkalis', 'Riau'),
  ('85125', 'Komposting Bantan Tua', 'rumahkompos', 'Jl. Taman Sari', 'Kab. Bengkalis', 'Riau'),
  ('85126', 'Komposting Desa Kampung Tengah', 'rumahkompos', 'Kampung Tengah', 'Kab. Bengkalis', 'Riau'),
  ('85127', 'Komposting Desa Pangkalan Jambi', 'rumahkompos', 'Pangkalan Jambi', 'Kab. Bengkalis', 'Riau'),
  ('85128', 'Komposting Jln. Gatot Subroto', 'rumahkompos', 'JL. Gatot Subroto', 'Kab. Bengkalis', 'Riau'),
  ('85129', 'Komposting Jln. Pembangunan', 'rumahkompos', 'Jl. Pembangunan', 'Kab. Bengkalis', 'Riau'),
  ('85176', 'LISA', 'sektorinformal', 'Siak Kecil', 'Kab. Bengkalis', 'Riau'),
  ('85177', 'MARSENI BR SINALINGGA', 'sektorinformal', 'Bathin Solapan', 'Kab. Bengkalis', 'Riau'),
  ('85178', 'MASTIAR', 'sektorinformal', 'Bantan', 'Kab. Bengkalis', 'Riau'),
  ('85179', 'MIARTAULI', 'sektorinformal', 'Bathin Solapan', 'Kab. Bengkalis', 'Riau'),
  ('85180', 'MURNI', 'sektorinformal', 'Siak Kecil', 'Kab. Bengkalis', 'Riau'),
  ('85181', 'NORA', 'sektorinformal', 'Pinggir', 'Kab. Bengkalis', 'Riau'),
  ('85182', 'OKA', 'sektorinformal', 'Bathin Solapan', 'Kab. Bengkalis', 'Riau'),
  ('85132', 'Pangkalan Batang', 'rumahkompos', 'Pangkalan Batang', 'Kab. Bengkalis', 'Riau'),
  ('85183', 'RESTU MAHENDRA', 'sektorinformal', 'Jl. Panglima Minal Desa Senggoro', 'Kab. Bengkalis', 'Riau'),
  ('85184', 'RISMA', 'sektorinformal', 'Mandau', 'Kab. Bengkalis', 'Riau'),
  ('85185', 'ROSALINA', 'sektorinformal', 'Pinggir', 'Kab. Bengkalis', 'Riau'),
  ('85186', 'ROSLITAARUAN', 'sektorinformal', 'Bathin Solapan', 'Kab. Bengkalis', 'Riau'),
  ('85187', 'ROSMAWATI SIBARANI', 'sektorinformal', 'Bathin Solapan', 'Kab. Bengkalis', 'Riau'),
  ('85188', 'ROSMINA', 'sektorinformal', 'Bengkalis', 'Kab. Bengkalis', 'Riau'),
  ('85130', 'Rumah Kompos Air Jamban', 'rumahkompos', 'Air Jamban', 'Kab. Bengkalis', 'Riau'),
  ('85133', 'Rumah Kompos Desa Air Putih', 'rumahkompos', 'Jl. Panglima Minal', 'Kab. Bengkalis', 'Riau'),
  ('85134', 'Rumah Kompos Desa Bantan Tua', 'rumahkompos', 'Jl. Taman Sari', 'Kab. Bengkalis', 'Riau'),
  ('85135', 'Rumah Kompos Desa Kelebuk', 'rumahkompos', 'Kelebuk', 'Kab. Bengkalis', 'Riau'),
  ('85136', 'Rumah Kompos Desa Pangkalan Batang', 'rumahkompos', 'Jl. Utama Pangkalan Batang', 'Kab. Bengkalis', 'Riau'),
  ('85137', 'Rumah Kompos Desa Pangkalan Jambi', 'rumahkompos', 'Pangkalan Jambi', 'Kab. Bengkalis', 'Riau'),
  ('85138', 'Rumah Kompos Desa Senggoro', 'rumahkompos', 'Jl. Panglima Minal, Desa Senggoro', 'Kab. Bengkalis', 'Riau'),
  ('85139', 'Rumah Kompos Duri', 'rumahkompos', 'JL. Stadion', 'Kab. Bengkalis', 'Riau'),
  ('85140', 'Rumah Kompos Kel Air Jamban', 'rumahkompos', 'Air Jamban', 'Kab. Bengkalis', 'Riau'),
  ('85141', 'Rumah Kompos Pembangunan', 'rumahkompos', 'Jl. Pembangunan', 'Kab. Bengkalis', 'Riau'),
  ('85131', 'Rumah Maggot', 'rumahkompos', 'Jl. Wonosari', 'Kab. Bengkalis', 'Riau'),
  ('85189', 'SANIAH', 'sektorinformal', 'Sepahat', 'Kab. Bengkalis', 'Riau'),
  ('85190', 'SANNALILI', 'sektorinformal', 'Bathin Solapan', 'Kab. Bengkalis', 'Riau'),
  ('85191', 'SARNAWATI', 'sektorinformal', 'Siak Kecil', 'Kab. Bengkalis', 'Riau'),
  ('85192', 'SUKIMIN', 'sektorinformal', 'Pinggir', 'Kab. Bengkalis', 'Riau'),
  ('85142', 'TAMAN KOTA', 'rumahkompos', 'Jl. Bengkalis Kota', 'Kab. Bengkalis', 'Riau'),
  ('85193', 'TAMINI', 'sektorinformal', 'Bathin Solapan', 'Kab. Bengkalis', 'Riau'),
  ('85194', 'TENDEAN', 'sektorinformal', 'Bukit Batu', 'Kab. Bengkalis', 'Riau'),
  ('85210', 'TPA Bantan', 'tpa', 'JL. Taman Sari', 'Kab. Bengkalis', 'Riau'),
  ('85212', 'TPA Bukit Batu', 'tpa', 'JL. Lingkar', 'Kab. Bengkalis', 'Riau'),
  ('85211', 'TPA Mandau', 'tpa', 'JL. Suliki (Lintas Duri-Dumai) Km 9', 'Kab. Bengkalis', 'Riau'),
  ('85213', 'TPA Pinggir', 'tpa', 'Jl. Pelajar', 'Kab. Bengkalis', 'Riau'),
  ('85214', 'TPA Siak Kecil', 'tpa', 'Siak Kecil', 'Kab. Bengkalis', 'Riau'),
  ('85206', 'TPS 3R Balai Makam', 'tps3r', 'Balai Makam', 'Kab. Bengkalis', 'Riau'),
  ('102855', 'TPS 3R Bantan', 'tps3r', 'Bantan', 'Kab. Bengkalis', 'Riau'),
  ('102854', 'TPS3R Batu Panjang', 'tps3r', 'Batu Panjang', 'Kab. Bengkalis', 'Riau'),
  ('85205', 'TPS 3R Bukit Batu', 'tps3r', 'Bukit Batu', 'Kab. Bengkalis', 'Riau'),
  ('85208', 'TPS3R Desa Air Jamban', 'tps3r', 'Jl. Stadion Gg. SMP 3 Duri', 'Kab. Bengkalis', 'Riau'),
  ('85200', 'TPS3R Desa Air Putih', 'tps3r', 'Jl. Panglima Minal', 'Kab. Bengkalis', 'Riau'),
  ('85201', 'TPS3R Desa Mentayan', 'tps3r', 'Mentayan', 'Kab. Bengkalis', 'Riau'),
  ('85209', 'TPS3R Desa Petani', 'tps3r', 'Jl. Belading, RT.005/RW.003', 'Kab. Bengkalis', 'Riau'),
  ('85207', 'TPS 3R Pematang (PT. CPI)', 'tps3r', 'Jln. Ujung Batu-Bekasap', 'Kab. Bengkalis', 'Riau'),
  ('85202', 'TPS3R Pematang Pudu', 'tps3r', 'Duri', 'Kab. Bengkalis', 'Riau'),
  ('85204', 'TPS 3 R Rupat', 'tps3r', 'Batu Panjang Rupat', 'Kab. Bengkalis', 'Riau'),
  ('85203', 'TPS3R Senggoro', 'tps3r', 'Senggoro', 'Kab. Bengkalis', 'Riau'),
  ('85195', 'TUTIK', 'sektorinformal', 'Mandau', 'Kab. Bengkalis', 'Riau'),
  ('85196', 'WANTI', 'sektorinformal', 'Bengkalis', 'Kab. Bengkalis', 'Riau'),
  ('85197', 'YOYON', 'sektorinformal', 'Bengkalis', 'Kab. Bengkalis', 'Riau'),
  ('lainnya', 'Lainnya', 'lainnya', '', '', '');

insert into sikpsn.users (id, email, password_hash, name, role, facility_id) values
  ('usr-rina', 'operator@sikpsn.go.id', '64dca86ec023ddfde14c711a3136d4e5:8684f19ec367844481213bf8a81b9b2833fda83c3cb974ae4269c698760154f42f02db024de0370c3f671b678a3bde0f52bec80803501c31166fc577512d0b7a', 'Rina Nurhayati', 'Operator Fasilitas', '85210'),
  ('usr-agus', 'tps3r@sikpsn.go.id', 'e200e4d7c42195ffd96e865c7b225316:e5832eb6a3f400f3d36c29353d70395f91fa6160ffb632a1b124afb98d0eb680b659320a5118019ff9d4aa62e86dfb446bfcb47c26e6b58f745a6f3caffd9f0d', 'Agus Setiawan', 'Operator Fasilitas', '85206');

insert into sikpsn.vehicles (id, user_id, license_number, type, capacity, city_code) values
  ('veh-1', 'usr-rina', 'BM 8123 AB', 'Truk Compactor', '6 M³', 'Bengkalis'),
  ('veh-2', 'usr-rina', 'BM 8456 CD', 'Arm Roll', '12 M³', 'Bengkalis'),
  ('veh-3', 'usr-rina', 'BM 8790 EF', 'Pick-up', '2 M³', 'Bengkalis'),
  ('veh-4', 'usr-agus', 'BM 9012 GH', 'Truk Terbuka', '4 M³', 'Bengkalis');

insert into sikpsn.waste_entries (id, user_id, facility_id, kind, occurred_at, vehicle_id, source_facility_id, dest_facility_id, unit, amount, sorted_total, breakdown, notes, created_at) values
  ('ent-1', 'usr-rina', '85210', 'masuk', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '0 day' + interval '7 hour 45 minute') at time zone 'Asia/Jakarta', 'veh-1', '85206', null, 'M3', 24.8, 18.86, '{"daur_ulang_kaca":0.4,"daur_ulang_kain_tekstil":0.2,"daur_ulang_logam":0.35,"daur_ulang_karet_kulit":0.1,"daur_ulang_lainnya":0.15,"kerajinan_kaca":0.1,"kerajinan_kain_tekstil":0.12,"kerajinan_logam":0.08,"kerajinan_karet_kulit":0.05,"kerajinan_lainnya":0.06,"plastik_pet":1.1,"plastik_hdpe":0.8,"plastik_ldpe":0.6,"plastik_pp":0.7,"plastik_ps":0.25,"plastik_pvc":0.15,"plastik_fleksibel":0.9,"plastik_lainnya":0.3,"kertas_kardus":1.4,"kertas_karton":0.8,"kertas_hvs":0.5,"kertas_ubc":0.3,"kertas_lainnya":0.25,"lainnya_pakan_ternak":1.2,"lainnya_sisa_makanan":4.6,"lainnya_ranting_daun":2.3,"lainnya_residu":1.1}'::jsonb, 'Setoran pagi dari TPS3R.', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '0 day' + interval '7 hour 45 minute') at time zone 'Asia/Jakarta'),
  ('ent-2', 'usr-rina', '85210', 'keluar', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '0 day' + interval '13 hour 20 minute') at time zone 'Asia/Jakarta', 'veh-2', null, '85199', 'M3', 8.2, null, null, 'Pengiriman residu.', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '0 day' + interval '13 hour 20 minute') at time zone 'Asia/Jakarta'),
  ('ent-3', 'usr-rina', '85210', 'pemilahan', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '1 day' + interval '10 hour 15 minute') at time zone 'Asia/Jakarta', null, null, null, 'M3', 6.4, null, null, 'Pemilahan manual area sortir.', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '1 day' + interval '10 hour 15 minute') at time zone 'Asia/Jakarta'),
  ('ent-4', 'usr-rina', '85210', 'masuk', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '1 day' + interval '8 hour 10 minute') at time zone 'Asia/Jakarta', 'veh-2', '85143', null, 'M3', 31.2, 19.1, '{"daur_ulang_kaca":0.3,"daur_ulang_logam":0.4,"daur_ulang_lainnya":0.2,"kerajinan_kain_tekstil":0.1,"kerajinan_lainnya":0.1,"plastik_pet":1.3,"plastik_hdpe":0.9,"plastik_ldpe":0.5,"plastik_pp":0.8,"plastik_fleksibel":1,"kertas_kardus":1.6,"kertas_karton":0.7,"kertas_hvs":0.4,"kertas_ubc":0.3,"lainnya_pakan_ternak":1.4,"lainnya_sisa_makanan":5.2,"lainnya_ranting_daun":2.6,"lainnya_residu":1.3}'::jsonb, null, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '1 day' + interval '8 hour 10 minute') at time zone 'Asia/Jakarta'),
  ('ent-5', 'usr-rina', '85210', 'keluar', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '2 day' + interval '15 hour 40 minute') at time zone 'Asia/Jakarta', 'veh-1', null, '85199', 'M3', 12.5, null, null, null, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '2 day' + interval '15 hour 40 minute') at time zone 'Asia/Jakarta'),
  ('ent-6', 'usr-rina', '85210', 'masuk', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '2 day' + interval '7 hour 20 minute') at time zone 'Asia/Jakarta', 'veh-3', '85159', null, 'M3', 28.6, 11.25, '{"daur_ulang_kaca":0.25,"daur_ulang_logam":0.3,"daur_ulang_karet_kulit":0.1,"plastik_pet":0.9,"plastik_hdpe":0.6,"plastik_pp":0.5,"plastik_fleksibel":0.7,"kertas_kardus":1.1,"kertas_karton":0.5,"kertas_hvs":0.3,"lainnya_sisa_makanan":3.4,"lainnya_ranting_daun":1.8,"lainnya_residu":0.8}'::jsonb, null, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '2 day' + interval '7 hour 20 minute') at time zone 'Asia/Jakarta'),
  ('ent-7', 'usr-rina', '85210', 'pemilahan', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '3 day' + interval '11 hour 5 minute') at time zone 'Asia/Jakarta', null, null, null, 'M3', 5.8, null, null, null, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '3 day' + interval '11 hour 5 minute') at time zone 'Asia/Jakarta'),
  ('ent-8', 'usr-rina', '85210', 'masuk', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '4 day' + interval '8 hour 5 minute') at time zone 'Asia/Jakarta', 'veh-1', '85206', null, 'M3', 22.4, 18.86, '{"daur_ulang_kaca":0.4,"daur_ulang_kain_tekstil":0.2,"daur_ulang_logam":0.35,"daur_ulang_karet_kulit":0.1,"daur_ulang_lainnya":0.15,"kerajinan_kaca":0.1,"kerajinan_kain_tekstil":0.12,"kerajinan_logam":0.08,"kerajinan_karet_kulit":0.05,"kerajinan_lainnya":0.06,"plastik_pet":1.1,"plastik_hdpe":0.8,"plastik_ldpe":0.6,"plastik_pp":0.7,"plastik_ps":0.25,"plastik_pvc":0.15,"plastik_fleksibel":0.9,"plastik_lainnya":0.3,"kertas_kardus":1.4,"kertas_karton":0.8,"kertas_hvs":0.5,"kertas_ubc":0.3,"kertas_lainnya":0.25,"lainnya_pakan_ternak":1.2,"lainnya_sisa_makanan":4.6,"lainnya_ranting_daun":2.3,"lainnya_residu":1.1}'::jsonb, null, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '4 day' + interval '8 hour 5 minute') at time zone 'Asia/Jakarta'),
  ('ent-9', 'usr-rina', '85210', 'keluar', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '6 day' + interval '14 hour 30 minute') at time zone 'Asia/Jakarta', 'veh-2', null, '85125', 'M3', 3.75, null, null, 'Pengiriman bahan baku kompos.', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '6 day' + interval '14 hour 30 minute') at time zone 'Asia/Jakarta'),
  ('ent-10', 'usr-rina', '85210', 'masuk', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '8 day' + interval '9 hour 15 minute') at time zone 'Asia/Jakarta', 'veh-2', '85143', null, 'M3', 19.7, 19.1, '{"daur_ulang_kaca":0.3,"daur_ulang_logam":0.4,"daur_ulang_lainnya":0.2,"kerajinan_kain_tekstil":0.1,"kerajinan_lainnya":0.1,"plastik_pet":1.3,"plastik_hdpe":0.9,"plastik_ldpe":0.5,"plastik_pp":0.8,"plastik_fleksibel":1,"kertas_kardus":1.6,"kertas_karton":0.7,"kertas_hvs":0.4,"kertas_ubc":0.3,"lainnya_pakan_ternak":1.4,"lainnya_sisa_makanan":5.2,"lainnya_ranting_daun":2.6,"lainnya_residu":1.3}'::jsonb, null, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '8 day' + interval '9 hour 15 minute') at time zone 'Asia/Jakarta'),
  ('ent-11', 'usr-rina', '85210', 'pemilahan', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '10 day' + interval '10 hour 0 minute') at time zone 'Asia/Jakarta', null, null, null, 'TON', 2.35, null, null, null, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '10 day' + interval '10 hour 0 minute') at time zone 'Asia/Jakarta'),
  ('ent-12', 'usr-rina', '85210', 'masuk', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '12 day' + interval '7 hour 50 minute') at time zone 'Asia/Jakarta', 'veh-1', '85206', null, 'M3', 26.1, 11.25, '{"daur_ulang_kaca":0.25,"daur_ulang_logam":0.3,"daur_ulang_karet_kulit":0.1,"plastik_pet":0.9,"plastik_hdpe":0.6,"plastik_pp":0.5,"plastik_fleksibel":0.7,"kertas_kardus":1.1,"kertas_karton":0.5,"kertas_hvs":0.3,"lainnya_sisa_makanan":3.4,"lainnya_ranting_daun":1.8,"lainnya_residu":0.8}'::jsonb, null, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '12 day' + interval '7 hour 50 minute') at time zone 'Asia/Jakarta'),
  ('ent-t1', 'usr-agus', '85206', 'masuk', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '0 day' + interval '8 hour 30 minute') at time zone 'Asia/Jakarta', 'veh-4', '85159', null, 'M3', 9.4, 11.25, '{"daur_ulang_kaca":0.25,"daur_ulang_logam":0.3,"daur_ulang_karet_kulit":0.1,"plastik_pet":0.9,"plastik_hdpe":0.6,"plastik_pp":0.5,"plastik_fleksibel":0.7,"kertas_kardus":1.1,"kertas_karton":0.5,"kertas_hvs":0.3,"lainnya_sisa_makanan":3.4,"lainnya_ranting_daun":1.8,"lainnya_residu":0.8}'::jsonb, null, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '0 day' + interval '8 hour 30 minute') at time zone 'Asia/Jakarta'),
  ('ent-t2', 'usr-agus', '85206', 'pemilahan', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '1 day' + interval '13 hour 15 minute') at time zone 'Asia/Jakarta', null, null, null, 'M3', 4.2, null, null, null, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '1 day' + interval '13 hour 15 minute') at time zone 'Asia/Jakarta'),
  ('ent-t3', 'usr-agus', '85206', 'keluar', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '2 day' + interval '9 hour 45 minute') at time zone 'Asia/Jakarta', 'veh-4', null, '85210', 'M3', 3.1, null, null, null, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '2 day' + interval '9 hour 45 minute') at time zone 'Asia/Jakarta');

insert into sikpsn.penutupan (id, facility_id, user_id, tanggal, luas, files, created_at, updated_at) values
  ('pen-1', '85210', 'usr-rina', (now() at time zone 'Asia/Jakarta')::date - 2, 150.5, '[{"name":"demo-penutupan-1.pdf","original_name":"berita-acara-penutupan-harian.pdf","size":0,"type":"application/pdf"}]'::jsonb, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '2 day' + interval '8 hour 0 minute') at time zone 'Asia/Jakarta', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '2 day' + interval '8 hour 0 minute') at time zone 'Asia/Jakarta'),
  ('pen-2', '85210', 'usr-rina', (now() at time zone 'Asia/Jakarta')::date - 9, 142.0, '[{"name":"demo-penutupan-2.pdf","original_name":"berita-acara-penutupan-harian.pdf","size":0,"type":"application/pdf"}]'::jsonb, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '9 day' + interval '8 hour 0 minute') at time zone 'Asia/Jakarta', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '9 day' + interval '8 hour 0 minute') at time zone 'Asia/Jakarta'),
  ('pen-3', '85210', 'usr-rina', (now() at time zone 'Asia/Jakarta')::date - 16, 138.75, '[]', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '16 day' + interval '8 hour 0 minute') at time zone 'Asia/Jakarta', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '16 day' + interval '8 hour 0 minute') at time zone 'Asia/Jakarta');

insert into sikpsn.gas_metan (id, facility_id, user_id, period, utilized, notes, files, created_at, updated_at) values
  ('gas-1', '85210', 'usr-rina', to_char((now() at time zone 'Asia/Jakarta') - interval '0 month', 'YYYY-MM'), true, 'Dimanfaatkan untuk pembangkit listrik 5 kW.', '[{"name":"demo-gas-metan.pdf","original_name":"laporan-pemanfaatan-gas-metan.pdf","size":0,"type":"application/pdf"}]'::jsonb, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '1 day' + interval '8 hour 0 minute') at time zone 'Asia/Jakarta', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '1 day' + interval '8 hour 0 minute') at time zone 'Asia/Jakarta'),
  ('gas-2', '85210', 'usr-rina', to_char((now() at time zone 'Asia/Jakarta') - interval '1 month', 'YYYY-MM'), true, 'Dimanfaatkan untuk kebutuhan listrik area sortir.', '[]', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '32 day' + interval '8 hour 0 minute') at time zone 'Asia/Jakarta', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '32 day' + interval '8 hour 0 minute') at time zone 'Asia/Jakarta'),
  ('gas-3', '85210', 'usr-rina', to_char((now() at time zone 'Asia/Jakarta') - interval '2 month', 'YYYY-MM'), false, 'Tidak dimanfaatkan, kandungan metan di bawah ambang.', '[]', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '63 day' + interval '8 hour 0 minute') at time zone 'Asia/Jakarta', (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '63 day' + interval '8 hour 0 minute') at time zone 'Asia/Jakarta');

insert into sikpsn.uji_lab (id, facility_id, user_id, tanggal, files, created_at) values
  ('lab-1', '85210', 'usr-rina', (now() at time zone 'Asia/Jakarta')::date - 7, '[{"name":"demo-uji-lab-1.pdf","original_name":"laporan-uji-lab-kualitas-air.pdf","size":0,"type":"application/pdf"}]'::jsonb, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '7 day' + interval '8 hour 0 minute') at time zone 'Asia/Jakarta'),
  ('lab-2', '85210', 'usr-rina', (now() at time zone 'Asia/Jakarta')::date - 21, '[{"name":"demo-uji-lab-2.pdf","original_name":"laporan-uji-lab-kualitas-air.pdf","size":0,"type":"application/pdf"}]'::jsonb, (date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '21 day' + interval '8 hour 0 minute') at time zone 'Asia/Jakarta');

commit;
