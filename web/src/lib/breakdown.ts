export interface BreakdownField {
  key: string;
  label: string;
}

export interface BreakdownGroup {
  title: string;
  icon: string;
  fields: BreakdownField[];
}

export const PEMILAHAN_GROUPS: BreakdownGroup[] = [
  {
    title: 'Daur Ulang',
    icon: 'refresh-outline',
    fields: [
      { key: 'daur_ulang_kaca', label: 'Kaca' },
      { key: 'daur_ulang_kain_tekstil', label: 'Kain Tekstil' },
      { key: 'daur_ulang_logam', label: 'Logam' },
      { key: 'daur_ulang_karet_kulit', label: 'Karet/Kulit' },
      { key: 'daur_ulang_lainnya', label: 'Lainnya' },
    ],
  },
  {
    title: 'Kerajinan',
    icon: 'color-palette-outline',
    fields: [
      { key: 'kerajinan_kaca', label: 'Kaca' },
      { key: 'kerajinan_kain_tekstil', label: 'Kain Tekstil' },
      { key: 'kerajinan_logam', label: 'Logam' },
      { key: 'kerajinan_karet_kulit', label: 'Karet/Kulit' },
      { key: 'kerajinan_lainnya', label: 'Lainnya' },
    ],
  },
  {
    title: 'Plastik',
    icon: 'water-outline',
    fields: [
      { key: 'plastik_pet', label: 'PET' },
      { key: 'plastik_hdpe', label: 'HDPE' },
      { key: 'plastik_ldpe', label: 'LDPE' },
      { key: 'plastik_pp', label: 'PP' },
      { key: 'plastik_ps', label: 'PS' },
      { key: 'plastik_pvc', label: 'PVC' },
      { key: 'plastik_fleksibel', label: 'Fleksibel' },
      { key: 'plastik_lainnya', label: 'Lainnya' },
    ],
  },
  {
    title: 'Kertas',
    icon: 'document-text-outline',
    fields: [
      { key: 'kertas_kardus', label: 'Kardus' },
      { key: 'kertas_karton', label: 'Karton' },
      { key: 'kertas_hvs', label: 'HVS' },
      { key: 'kertas_ubc', label: 'UBC' },
      { key: 'kertas_lainnya', label: 'Lainnya' },
    ],
  },
  {
    title: 'Lainnya',
    icon: 'leaf-outline',
    fields: [
      { key: 'lainnya_pakan_ternak', label: 'Pakan Ternak' },
      { key: 'lainnya_sisa_makanan', label: 'Sisa Makanan' },
      { key: 'lainnya_ranting_daun', label: 'Ranting/Daun' },
      { key: 'lainnya_residu', label: 'Residu' },
    ],
  },
];

export const KOMPOS_GROUPS: BreakdownGroup[] = [
  {
    title: 'Bahan Baku Pakan Ternak',
    icon: 'nutrition-outline',
    fields: [
      { key: 'kompos_bb_pakan_ternak_sisa_makanan', label: 'Sisa Makanan' },
      { key: 'kompos_bb_pakan_ternak_kayu_ranting_daun', label: 'Kayu, Ranting, dan Daun' },
    ],
  },
  {
    title: 'Bahan Baku Kompos',
    icon: 'leaf-outline',
    fields: [
      { key: 'kompos_bb_kompos_sisa_makanan', label: 'Sisa Makanan' },
      { key: 'kompos_bb_kompos_kayu_ranting_daun', label: 'Kayu, Ranting, dan Daun' },
    ],
  },
  {
    title: 'Bahan Baku Sumber Energi',
    icon: 'flash-outline',
    fields: [
      { key: 'kompos_bb_sumber_energi_sisa_makanan', label: 'Sisa Makanan' },
      { key: 'kompos_bb_sumber_energi_kayu_ranting_daun', label: 'Kayu, Ranting, dan Daun' },
    ],
  },
];

export const ENERGI_GROUPS: BreakdownGroup[] = [
  {
    title: 'Sampah Organik Terkelola',
    icon: 'leaf-outline',
    fields: [
      { key: 'sumber_energi_bahan_organik_terkelola_sisa_makanan', label: 'Sisa Makanan' },
      { key: 'sumber_energi_bahan_organik_terkelola_kayu_ranting_daun', label: 'Kayu, Ranting, dan Daun' },
    ],
  },
  {
    title: 'Sampah Anorganik Terkelola',
    icon: 'cube-outline',
    fields: [
      { key: 'sumber_energi_bahan_anorganik_terkelola_plastik_keras', label: 'Plastik Keras' },
      { key: 'sumber_energi_bahan_anorganik_terkelola_karet_kulit', label: 'Karet/Kulit' },
      { key: 'sumber_energi_bahan_anorganik_terkelola_kertas_karton', label: 'Kertas/Karton' },
      { key: 'sumber_energi_bahan_anorganik_terkelola_kain_tekstil', label: 'Kain/Tekstil' },
      { key: 'sumber_energi_bahan_anorganik_terkelola_lainnya', label: 'Lainnya' },
    ],
  },
];

export function groupsForFacility(type?: string): BreakdownGroup[] {
  const t = (type || '').toLowerCase();
  if (['kompos', 'rumahkompos'].includes(t)) return KOMPOS_GROUPS;
  if (['sumber_energi', 'sumber energi', 'sumberenergi'].includes(t)) return ENERGI_GROUPS;
  return PEMILAHAN_GROUPS;
}

export function allGroups(): BreakdownGroup[] {
  return [...PEMILAHAN_GROUPS, ...KOMPOS_GROUPS, ...ENERGI_GROUPS];
}

export function breakdownTotal(values: Record<string, number | string>) {
  return Object.values(values || {}).reduce<number>((sum, v) => sum + (Number(v) || 0), 0);
}

export function breakdownRows(breakdown: Record<string, number>) {
  const rows: Array<{ group: string; label: string; value: number; key: string }> = [];
  for (const group of allGroups()) {
    for (const field of group.fields) {
      const value = Number(breakdown?.[field.key]);
      if (value > 0) rows.push({ group: group.title, label: field.label, value, key: field.key });
    }
  }
  return rows;
}

export function tpaSummary(breakdown: Record<string, number>) {
  const get = (keys: string[]) => keys.reduce((sum, k) => sum + (Number(breakdown?.[k]) || 0), 0);
  const organik = get(['lainnya_pakan_ternak', 'lainnya_sisa_makanan', 'lainnya_ranting_daun']);
  const anorganik = get([
    'plastik_pet', 'plastik_hdpe', 'plastik_ldpe', 'plastik_pp', 'plastik_ps', 'plastik_pvc', 'plastik_fleksibel', 'plastik_lainnya',
    'kertas_kardus', 'kertas_karton', 'kertas_hvs', 'kertas_ubc', 'kertas_lainnya',
    'daur_ulang_kaca', 'daur_ulang_logam', 'daur_ulang_karet_kulit', 'daur_ulang_kain_tekstil',
    'kerajinan_kaca', 'kerajinan_logam', 'kerajinan_karet_kulit', 'kerajinan_kain_tekstil',
  ]);
  const recovery = get([
    'daur_ulang_kaca', 'daur_ulang_kain_tekstil', 'daur_ulang_logam', 'daur_ulang_karet_kulit', 'daur_ulang_lainnya',
    'kerajinan_kaca', 'kerajinan_kain_tekstil', 'kerajinan_logam', 'kerajinan_karet_kulit', 'kerajinan_lainnya',
  ]);
  return { organik, anorganik, recovery };
}
