import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '../..');
export const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
export const DB_PATH = path.join(DATA_DIR, 'sikpsn.db');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
export const WEB_DIST = path.join(ROOT, 'web', 'dist');
export const PORT = Number(process.env.PORT || 4100);
export const HOST = process.env.HOST || '127.0.0.1';
export const IS_PROD = process.env.NODE_ENV === 'production';
// Mode SIKPSN Produksi meneruskan kata sandi operator resmi ke KemenLH. Matikan di server publik
// (ENABLE_LIVE=false) sampai penggunaannya disetujui secara formal.
export const ENABLE_LIVE = process.env.ENABLE_LIVE !== 'false';
export const SESSION_COOKIE = 'sikpsn_session';
export const SESSION_DAYS = 7;
export const MAX_FILE_BYTES = 1024 * 1024;

export const FACILITY_TYPE_LABELS = {
  tpa: 'TPA',
  tps3r: 'TPS3R',
  banksampahunit: 'Bank Sampah Unit',
  banksampahinduk: 'Bank Sampah Induk',
  kawasanberpengelola: 'Kawasan Berpengelola',
  sektorinformal: 'Sektor Informal',
  kompos: 'Rumah Kompos',
  rumahkompos: 'Rumah Kompos',
  sumber_energi: 'Fasilitas Sumber Energi',
  lainnya: 'Lainnya',
};

export const BREAKDOWN_KEYS = [
  'daur_ulang_kaca', 'daur_ulang_kain_tekstil', 'daur_ulang_logam', 'daur_ulang_karet_kulit', 'daur_ulang_lainnya',
  'kerajinan_kaca', 'kerajinan_kain_tekstil', 'kerajinan_logam', 'kerajinan_karet_kulit', 'kerajinan_lainnya',
  'plastik_pet', 'plastik_hdpe', 'plastik_ldpe', 'plastik_pp', 'plastik_ps', 'plastik_pvc', 'plastik_fleksibel', 'plastik_lainnya',
  'kertas_kardus', 'kertas_karton', 'kertas_hvs', 'kertas_ubc', 'kertas_lainnya',
  'lainnya_pakan_ternak', 'lainnya_sisa_makanan', 'lainnya_ranting_daun', 'lainnya_residu',
  'kompos_bb_pakan_ternak_sisa_makanan', 'kompos_bb_pakan_ternak_kayu_ranting_daun',
  'kompos_bb_kompos_sisa_makanan', 'kompos_bb_kompos_kayu_ranting_daun',
  'kompos_bb_sumber_energi_sisa_makanan', 'kompos_bb_sumber_energi_kayu_ranting_daun',
  'sumber_energi_bahan_organik_terkelola_sisa_makanan', 'sumber_energi_bahan_organik_terkelola_kayu_ranting_daun',
  'sumber_energi_bahan_anorganik_terkelola_plastik_keras', 'sumber_energi_bahan_anorganik_terkelola_karet_kulit',
  'sumber_energi_bahan_anorganik_terkelola_kertas_karton', 'sumber_energi_bahan_anorganik_terkelola_kain_tekstil',
  'sumber_energi_bahan_anorganik_terkelola_lainnya',
];
