# SIKPSN · Fasilitas Persampahan (versi web)

Adaptasi web dari aplikasi Android **FasilitasPersampahan** (`com.fasilitaspersampahan`), aplikasi operator
fasilitas pengelolaan sampah untuk **SIKPSN — Sistem Informasi Kinerja Pengelolaan Sampah Nasional**,
Kementerian Lingkungan Hidup.

Aplikasi asli adalah React Native + Hermes. Versi ini membangun ulang layar, alur, istilah, dan struktur
data yang sama sebagai aplikasi web full-stack yang dapat dijalankan di peramban desktop maupun ponsel.

![Dashboard demo](screenshots/02-dashboard-desktop.png)

![Form login produksi](screenshots/16-login-produksi.png)

## Fitur

| Layar | Kemampuan |
| --- | --- |
| Masuk | Dua mode: **demo lokal** dan **SIKPSN produksi** lewat form email/kata sandi di web; sesi cookie httpOnly |
| Dashboard | Sapaan pengguna, kartu fasilitas, aksi cepat, ringkasan bulan ini, 5 input terbaru, banner kunci TPA |
| Input Sampah Masuk | Kendaraan (opsional), sumber fasilitas dengan pencarian + filter jenis (TPA/TPS3R/Bank Sampah/Kompos/Sumber Energi/Sektor Informal), tanggal & jam, unit (M³/TON/KG), jumlah sampah, rincian pemilahan 5 kelompok, catatan |
| Input Pemilahan | Tanggal & jam, unit, total sampah yang dipilah, catatan |
| Input Sampah Keluar | Kendaraan, tujuan fasilitas (wajib), tanggal & jam, unit, jumlah, rincian opsional |
| Data Input | Daftar seluruh pencatatan, filter jenis, pencarian, paginasi, detail lengkap |
| Detail Data | Ringkasan, rincian pemilahan, rincian TPA (organik/anorganik/recovery), kendaraan, fasilitas, catatan, cetak |
| Data TPA | Status input terbuka/terkunci, tab Penutupan Harian, Gas Metan, Uji Lab (mode demo; mode produksi belum diaktifkan) |
| Penutupan Harian | Tambah/edit/hapus, tanggal, luas, unggah hingga 10 foto/PDF (maks. 1 MB/file) |
| Gas Metan | Data per periode bulan, status dimanfaatkan/tidak, keterangan, lampiran; memperbarui data bulan berjalan membuka input TPA |
| Uji Lab | Tanggal + tepat 1 file PDF (maks. 1 MB), daftar dan hapus |
| Profil | Identitas pengguna, informasi fasilitas, status sesi, keluar |

Tampilan responsif mengikuti pola aplikasi asli: kartu fasilitas biru, aksen per jenis input, aksi
simpan di bawah, serta navigasi bawah pada ponsel.

## Teknologi

- **Frontend:** React 19, TypeScript, Vite 6, React Router 7, CSS kustom (tanpa framework UI)
- **Ikon:** font Ionicons (MIT) yang diekstrak dari APK asli + SVG logo
- **Backend:** Node.js 22+ (diuji Node 26), Express 4, Multer
- **Database:** SQLite melalui `node:sqlite` (tanpa dependensi native)
- **Auth:** scrypt + sesi server-side + cookie httpOnly
- **Uji:** Playwright (Microsoft Edge) untuk alur UI + skrip API tanpa browser

## Menjalankan

Prasyarat: Node.js **22.5+**. Proyek ini berada di dalam workspace yang sudah memiliki
`node_modules` bersama (React, Vite, Express, Playwright), sehingga tidak perlu instalasi ulang.

```bash
cd sikpsn
npm run build      # build frontend ke web/dist
npm start          # server web + API di http://127.0.0.1:4100
```

Buka **http://127.0.0.1:4100**.

Reset data demo kapan saja:

```bash
npm run seed
```

Mode pengembangan (dua terminal):

```bash
# terminal 1
cd sikpsn
npm run dev:api    # API :4100

# terminal 2
cd sikpsn
npm run dev:web    # Vite :5273, proxy /api → :4100
```

Buka **http://127.0.0.1:5273**.

## Akun demo

| Peran | Email | Kata sandi | Fasilitas |
| --- | --- | --- | --- |
| Operator TPA | `operator@sikpsn.go.id` | `sikpsn123` | TPA Bantan |
| Operator TPS3R | `tps3r@sikpsn.go.id` | `sikpsn123` | TPS 3R Balai Makam |

Akun TPA memperlihatkan seluruh modul, termasuk Data TPA. Akun TPS3R tidak memiliki modul TPA
(seperti pada aplikasi asli).

## Data & penyimpanan

- Database: `sikpsn/data/sikpsn.db`
- Lampiran: `sikpsn/data/uploads/`
- Seed mencakup 12 entri sampah untuk akun TPA + 3 entri untuk akun TPS3R, 3 penutupan harian,
  3 periode gas metan, 2 uji lab, 4 kendaraan, dan **92 fasilitas referensi Kab. Bengkalis**
  dari halaman Fasilitas SIKPSN (plus opsi "Lainnya").
- Data fasilitas disimpan di `server/src/facilities.production.json` dan dimuat oleh seed.
  Untuk memperbarui dari API SIKPSN: isi `.env.live` dengan akun operator, lalu jalankan
  `node scripts/fetch-facilities.mjs`, salin hasilnya ke `server/src/facilities.production.json`,
  dan jalankan `npm run seed`.
- Pemilih sumber/tujuan fasilitas mendukung pencarian nama (mis. “Bukit Batu”) dan filter
  jenis, sehingga 92 fasilitas tetap mudah dicari. TPA Bukit Batu ada di filter **TPA**.
- Data gas metan periode berjalan sudah diisi pada seed agar input TPA langsung terbuka. Hapus data
  tersebut melalui tab **Gas Metan** untuk melihat kondisi input terkunci.

## Struktur

```
sikpsn/
├── server/
│   └── src/
│       ├── index.js      # Express app, seluruh route API, static SPA
│       ├── config.js     # path, batas unggah, label jenis fasilitas
│       ├── db.js         # koneksi SQLite, skema, helper unggah
│       ├── auth.js       # scrypt, cookie sesi, requireAuth
│       └── seed.js       # data demo + PDF contoh
├── web/
│   ├── src/
│   │   ├── components/   # AppShell, Icon, Modal, Picker, BreakdownInput, ui
│   │   ├── context/      # Auth, Toast
│   │   ├── lib/          # api, tipe, format, konfigurasi rincian pemilahan
│   │   ├── pages/        # Login, Dashboard, EntryForm, DataList, EntryDetail, DataTpa, Profile
│   │   └── styles.css    # desain responsif
│   ├── public/           # logo, font Ionicons, manifest
│   └── dist/             # hasil build
├── test/
│   ├── e2e.mjs           # uji browser + screenshot
│   └── smoke.mjs         # uji API & unggah file
└── screenshots/
```

## API utama

| Metode | Endpoint | Keterangan |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Login, mengembalikan cookie sesi |
| `GET` | `/api/bootstrap` | Pengguna, fasilitas, kendaraan, status TPA |
| `GET` | `/api/dashboard` | Ringkasan, statistik bulan berjalan, input terbaru |
| `GET` | `/api/entries` | Daftar dengan `page`, `limit`, `kind`, `q` |
| `GET` | `/api/entries/:id` | Detail entri |
| `POST` | `/api/entries` | Simpan entri masuk/pemilahan/keluar |
| `GET` | `/api/tpa/status` | Status kunci input TPA |
| `GET/POST` | `/api/tpa/penutupan` | Daftar / tambah penutupan (multipart) |
| `PUT/DELETE` | `/api/tpa/penutupan/:id` | Ubah / hapus penutupan |
| `GET/POST` | `/api/tpa/gas-metan` | Daftar / upsert gas metan per periode |
| `DELETE` | `/api/tpa/gas-metan/:id` | Hapus gas metan |
| `GET/POST` | `/api/tpa/uji-lab` | Daftar / tambah uji lab (1 PDF) |
| `DELETE` | `/api/tpa/uji-lab/:id` | Hapus uji lab |
| `GET` | `/api/files/:name` | Unduh lampiran (perlu sesi) |

## Mode produksi SIKPSN

Aplikasi punya dua mode yang dipilih di halaman login:

1. **Demo lokal** — data disimpan di SQLite lokal, aman untuk mencoba semua fitur.
2. **SIKPSN Produksi** — Anda memasukkan email dan kata sandi operator di form web.
   Server meneruskan login ke `https://fasilitas-sikpsn.kemenlh.go.id`, menyimpan
   cookie sesi produksi di memori server, lalu memakai API produksi untuk dashboard,
   daftar data, dan input.

Langkah:

1. Buka **http://127.0.0.1:4100**.
2. Pilih tab **SIKPSN Produksi**.
3. Masuk dengan akun **operator/Pengguna** yang terhubung ke satu fasilitas.
   Akun **Administrator** akan ditolak karena tidak memiliki `facility_id`.
4. Input **Sampah Masuk**, **Pemilahan**, atau **Sampah Keluar**. Data dikirim ke
   endpoint `/api/app/waste-entries` produksi dengan payload yang sama seperti APK.

Yang sudah terhubung di mode produksi:

- Login, validasi sesi, profil pengguna, dan fasilitas
- Daftar kendaraan dan fasilitas referensi
- Dashboard + 5 entri terbaru
- Daftar data dan detail entri (paginasi)
- Input Sampah Masuk, Pemilahan, dan Sampah Keluar
- Status TPA dan banner kunci input

Login operator asli dan pembacaan dashboard/daftar data sudah diverifikasi langsung
terhadap SIKPSN. Penulisan transaksi dengan akun operator belum dijalankan otomatis
dari mesin ini; lakukan satu entri uji sebelum pemakaian rutin.

Yang **belum** diaktifkan di mode produksi:

- Penutupan harian, gas metan, dan uji lab (ditampilkan sebagai modul belum tersedia)
- Statistik agregat bulanan dan filter/pencarian lanjutan pada daftar data

Mode produksi dapat dimatikan di server dengan `ENABLE_LIVE=false` (mis. untuk
deployment publik). Kredensial produksi **tidak disimpan di browser** dan tidak ditulis ke database.
Cookie sesi produksi hanya berada di memori server selama sesi berjalan. Jangan
membagikan `.env.live` atau kata sandi; file itu hanya dipakai untuk probe/uji lokal.

Probe read-only opsional:

```powershell
cd sikpsn
Copy-Item .env.live.example .env.live
notepad .env.live   # isi SIKPSN_EMAIL dan SIKPSN_PASSWORD
npm run live:probe
```

`npm run live:probe` hanya login dan membaca data, tidak menulis ke produksi.

## Pengujian

Jalankan dari folder `sikpsn` dengan server aktif di `:4100`:

```bash
npm test                 # 25 pemeriksaan API + unggah file
npm run test:e2e         # 12 pemeriksaan UI demo + screenshot
npm run test:tps3r       # 5 pemeriksaan akun TPS3R
npm run test:live-mock   # 16 pemeriksaan adapter live memakai mock
npm run test:live-e2e    # 6 pemeriksaan UI live memakai mock
npm run test:live-login  # login sungguhan ke SIKPSN (butuh .env.live)
```

`test:live-login` membutuhkan file `.env.live`; file itu tidak disertakan dalam
workspace. Mode produksi di aplikasi web tidak membutuhkan `.env.live` karena
kredensial dimasukkan lewat form login.

Uji `live-mock` dan `live-e2e` memakai server mock, bukan SIKPSN asli, sehingga tidak
menulis data produksi.

## Catatan & batasan

- Mode demo memakai SQLite lokal; mode produksi memakai API
  `fasilitas-sikpsn.kemenlh.go.id` dan memerlukan akun operator resmi.
- Adapter produksi mengikuti endpoint dan payload hasil dekompilasi APK, lalu divalidasi
  dengan mock. Penulisan transaksi dengan akun operator asli **belum diuji end-to-end**
  dari mesin ini; lakukan satu entri uji di fasilitas yang berwenang sebelum pemakaian rutin.
- Akun **Administrator** tidak bisa input transaksi karena tidak terhubung ke satu fasilitas.
- Modul TPA produksi (penutupan, gas metan, uji lab) belum diaktifkan di web.
- Login, peran, dan fasilitas demo disimulasikan dari struktur data pada bundel aplikasi.
- Kamera native, GPS, dan pemindai dokumen tidak tersedia di web; lampiran memakai input file.
- Batas lampiran demo: 1 MB per file, 10 file untuk penutupan, tepat 1 PDF untuk uji lab.
- Warna, ikon, istilah, dan urutan layar mengikuti hasil dekompilasi APK; tata letak desktop
  diperluas dengan sidebar dan kartu ringkasan agar nyaman digunakan di layar besar.

## Sumber

- APK: `app-release.apk` (paket `com.fasilitaspersampahan`, React Native/Hermes)
- Basis acuan: SIKPSN Kementerian Lingkungan Hidup
