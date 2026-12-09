import { DeveloperMember } from '../types/cms';

export const DEFAULT_DEVELOPERS_LABEL = 'Tim Pengembang';
export const DEFAULT_DEVELOPERS_SUBTITLE =
  'Daftar tim pengembang website dan sistem informasi Pusat Pengembangan Bisnis (P2B) UIN Salatiga.';

export const DEFAULT_DEVELOPER_MEMBERS: DeveloperMember[] = [
  {
    id: 'dev-1',
    nama: 'Muhammad Fathir Al Faruq',
    divisi: 'Web Development',
    prodi: 'Teknologi Informasi',
    fakultas: 'Fakultas Sains dan Teknologi',
  },
  {
    id: 'dev-2',
    nama: 'Anggota Tim Pengembang 2',
    divisi: 'Backend & Database Engineer',
    prodi: 'Sistem Informasi',
    fakultas: 'Fakultas Sains dan Teknologi',
  },
  {
    id: 'dev-3',
    nama: 'Anggota Tim Pengembang 3',
    divisi: 'Konten & Quality Assurance',
    prodi: 'Komunikasi dan Penyiaran Islam',
    fakultas: 'Fakultas Dakwah',
  },
];

export function parseDeveloperMembers(
  raw?: string | null,
  options?: { keepEmpty?: boolean }
): DeveloperMember[] {
  if (raw === undefined || raw === null || !raw.trim()) {
    return DEFAULT_DEVELOPER_MEMBERS.map((item) => ({ ...item }));
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return DEFAULT_DEVELOPER_MEMBERS.map((item) => ({ ...item }));
    }

    const keepEmpty = Boolean(options?.keepEmpty);
    return parsed
      .map((entry, idx): DeveloperMember | null => {
        if (!entry || typeof entry !== 'object') return null;
        const rec = entry as Record<string, unknown>;
        const nama = typeof rec.nama === 'string' ? (keepEmpty ? rec.nama : rec.nama.trim()) : '';
        const divisi = typeof rec.divisi === 'string' ? (keepEmpty ? rec.divisi : rec.divisi.trim()) : '';
        const prodi = typeof rec.prodi === 'string' ? (keepEmpty ? rec.prodi : rec.prodi.trim()) : '';
        const fakultas =
          typeof rec.fakultas === 'string' ? (keepEmpty ? rec.fakultas : rec.fakultas.trim()) : '';

        if (!keepEmpty && !nama.trim() && !divisi.trim() && !prodi.trim() && !fakultas.trim()) {
          return null;
        }

        const rawId = typeof rec.id === 'string' ? rec.id.trim() : '';
        return {
          id: rawId || `dev-${idx + 1}`,
          nama,
          divisi,
          prodi,
          fakultas,
        };
      })
      .filter((item): item is DeveloperMember => item !== null);
  } catch {
    return DEFAULT_DEVELOPER_MEMBERS.map((item) => ({ ...item }));
  }
}
