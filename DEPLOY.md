# Deploy SIKPSN ke sikpsn.dlhbengkalis.id

Pola sama dengan e-outsourcing: **frontend statis di GitHub Pages** + **backend Supabase (Edge Function + Postgres + Storage)**,
domain dari Hostinger.

```
Browser ── https://sikpsn.dlhbengkalis.id (GitHub Pages, repo dlhbengkalis/sikpsn)
   │  fetch + header X-Sikpsn-Session
   ▼
Supabase Edge Function  sikpsn-api  ──► Postgres (skema sikpsn) + Storage (bucket sikpsn)
   │  (mode SIKPSN Produksi)
   ▼
https://fasilitas-sikpsn.kemenlh.go.id
```

Server Express lama (`server/`) tetap bisa dipakai untuk pengembangan lokal di `http://127.0.0.1:4100`.
Jika `VITE_API_BASE` kosong, frontend otomatis memakai server lokal itu.

## 1. Supabase (akun baru, proyek gratis sendiri)

1. Daftar/masuk di <https://supabase.com> dengan **akun yang berbeda** dari perencanadlhbengkalis@gmail.com
   (batas 2 proyek gratis berlaku per akun).
2. **New organization** → paket **Free** → **New project**
   - Name: `sikpsn`
   - Region: **Southeast Asia (Singapore)**
   - Simpan kata sandi database di tempat aman.
3. Tunggu status proyek **Healthy**.
4. **SQL Editor** → New query → tempel seluruh isi `supabase/setup.sql` → **Run**.
   Hasilnya: skema `sikpsn`, 93 fasilitas Kab. Bengkalis, 2 akun demo, data contoh, dan bucket privat `sikpsn`.
5. **Edge Functions** → **Deploy a new function** → **Via Editor**
   - Nama fungsi: `sikpsn-api`
   - Ganti seluruh isi editor dengan `supabase/functions/sikpsn-api/index.ts` → **Deploy function**.
6. Buka fungsi `sikpsn-api` → **Details/Settings** → matikan **Enforce JWT Verification** → **Save**.
   (Fungsi memakai sesi sendiri; tanpa langkah ini semua permintaan ditolak 401.)
7. Uji di browser: `https://<PROJECT-REF>.supabase.co/functions/v1/sikpsn-api/api/health`
   → harus tampil `{"ok":true, ...}`.

Opsional (Edge Functions → Secrets):

| Secret | Fungsi |
| --- | --- |
| `ENABLE_LIVE` | `false` untuk mematikan mode SIKPSN Produksi |
| `ALLOWED_ORIGINS` | daftar origin yang diizinkan (default: `https://sikpsn.dlhbengkalis.id` + localhost) |

## 2. GitHub Pages

1. Repo `dlhbengkalis/sikpsn` → **Settings → General → Danger Zone → Change visibility → Public**
   (GitHub Pages gratis untuk organisasi hanya untuk repo publik; `.env.live` dan data lokal sudah di-*ignore*).
2. **Settings → Secrets and variables → Actions → Variables → New repository variable**
   - Name: `SIKPSN_API_BASE`
   - Value: `https://<PROJECT-REF>.supabase.co/functions/v1/sikpsn-api`
3. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. **Actions → Deploy GitHub Pages → Run workflow** (berikutnya otomatis setiap push ke `main`).
5. **Settings → Pages → Custom domain**: `sikpsn.dlhbengkalis.id` → Save → centang **Enforce HTTPS** setelah sertifikat terbit.

## 3. DNS Hostinger

hPanel → Domain `dlhbengkalis.id` → **DNS / Nameservers** → Add record (sama seperti `eoutsourcing`):

| Type | Name | Target | TTL |
| --- | --- | --- | --- |
| CNAME | `sikpsn` | `dlhbengkalis.github.io` | 300 |

## 4. Akun demo

| Peran | Email | Kata sandi |
| --- | --- | --- |
| Operator TPA | `operator@sikpsn.go.id` | `sikpsn123` |
| Operator TPS3R | `tps3r@sikpsn.go.id` | `sikpsn123` |

Karena situs publik, siapa pun yang tahu akun demo bisa masuk ke mode demo. Ganti kata sandi atau hapus akun demo
setelah uji coba (SQL Editor). Reset data demo: jalankan ulang bagian data demo di `supabase/setup.sql`
(mulai baris `begin;` sampai `commit;`), atau buat ulang dengan `node supabase/seed/build-seed.mjs`.

## 5. Mode SIKPSN Produksi

- Email & kata sandi operator diteruskan sekali ke `fasilitas-sikpsn.kemenlh.go.id` saat login; **kata sandi tidak disimpan**.
- Cookie sesi KemenLH disimpan di tabel `sikpsn.live_sessions` (tidak dapat diakses publik) dan kedaluwarsa 8 jam.
- Penulisan transaksi ke produksi belum diuji end-to-end: lakukan satu entri uji di fasilitas yang berwenang dulu.
- Pastikan penggunaan ini disetujui pengelola SIKPSN (KemenLH) / Diskominfo sebelum dipakai rutin.
