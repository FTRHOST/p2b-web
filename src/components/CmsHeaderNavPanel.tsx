import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { CmsNavItem, SiteSettings } from '../types/cms';
import { defaultNavItems } from '../data/defaultNav';

interface CmsHeaderNavPanelProps {
  token: string;
  settingsForm: SiteSettings;
  settingsDirty: boolean;
  savingSettings: boolean;
  onUpdateSettingField: (key: keyof SiteSettings, value: string) => void;
  onSaveSettings: (e: React.FormEvent) => Promise<void> | void;
  onPublicDataChanged: () => void;
  onMarkLocalCommit: () => void;
  onNotify: (msg: string) => void;
}

const ROUTE_PRESETS: { label: string; target: string; actionType: CmsNavItem['actionType'] }[] = [
  { label: 'Saga Water (/berita/produk-air-mineral)', target: '/berita/produk-air-mineral', actionType: 'page' },
  { label: 'Kerjasama & Sewa Aset (/kerjasama)', target: '/kerjasama', actionType: 'page' },
  { label: 'Tarif Penunjang (/tarif-layanan/penunjang-akademik)', target: '/tarif-layanan/penunjang-akademik', actionType: 'page' },
  { label: 'Tarif Klinik (/tarif-layanan/klinik-mitra-insani)', target: '/tarif-layanan/klinik-mitra-insani', actionType: 'page' },
  { label: 'Magang P2B (/magang)', target: '/magang', actionType: 'page' },
  { label: 'Semua Berita (/semua-berita)', target: '/semua-berita', actionType: 'page' },
  { label: 'Lokasi P2B (/#lokasi-p2b)', target: '/#lokasi-p2b', actionType: 'page' },
];

const ACTION_TYPE_OPTIONS: { value: CmsNavItem['actionType']; label: string }[] = [
  { value: 'page', label: 'Route / Halaman Internal' },
  { value: 'url', label: 'Tautan / URL Eksternal' },
  { value: 'dropdown', label: 'Menu Dropdown (Induk)' },
  { value: 'modal_contact', label: 'Buka Popup Kontak P2B' },
];

export function CmsHeaderNavPanel({
  token,
  settingsForm,
  settingsDirty,
  savingSettings,
  onUpdateSettingField,
  onSaveSettings,
  onPublicDataChanged,
  onMarkLocalCommit,
  onNotify,
}: CmsHeaderNavPanelProps) {
  const [navItems, setNavItems] = useState<CmsNavItem[]>(defaultNavItems);
  const [drafts, setDrafts] = useState<Record<number, CmsNavItem>>({});
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [savingId, setSavingId] = useState<number | null>(null);
  const [reordering, setReordering] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Add Layanan Service form
  const [showAddService, setShowAddService] = useState(false);
  const [newServiceLabel, setNewServiceLabel] = useState('');
  const [newServiceSubtitle, setNewServiceSubtitle] = useState('');
  const [newServiceActionType, setNewServiceActionType] =
    useState<CmsNavItem['actionType']>('page');
  const [newServiceTarget, setNewServiceTarget] = useState('/berita/');
  const [newServiceOpenNewTab, setNewServiceOpenNewTab] = useState(false);
  const [addingService, setAddingService] = useState(false);

  // Add Top-Level / General Menu form
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [newMenuParentId, setNewMenuParentId] = useState<string>('');
  const [newMenuLabel, setNewMenuLabel] = useState('');
  const [newMenuSubtitle, setNewMenuSubtitle] = useState('');
  const [newMenuActionType, setNewMenuActionType] =
    useState<CmsNavItem['actionType']>('page');
  const [newMenuTarget, setNewMenuTarget] = useState('/');
  const [newMenuOpenNewTab, setNewMenuOpenNewTab] = useState(false);
  const [addingMenu, setAddingMenu] = useState(false);

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }),
    [token]
  );

  const syncItems = useCallback((items: CmsNavItem[]) => {
    setNavItems(items);
    const nextDrafts: Record<number, CmsNavItem> = {};
    for (const item of items) {
      nextDrafts[item.id] = { ...item };
    }
    setDrafts(nextDrafts);
  }, []);

  const loadNavItems = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/cms/nav-items', {
        headers: authHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        items?: CmsNavItem[];
        message?: string;
      };
      if (!res.ok || !data.ok || !Array.isArray(data.items)) {
        setErrorMsg(data.message || 'Gagal memuat menu navigasi header.');
        return;
      }
      syncItems(data.items);
    } catch {
      setErrorMsg('Tidak dapat terhubung ke server CMS.');
    } finally {
      setLoading(false);
    }
  }, [authHeaders, syncItems]);

  useEffect(() => {
    void loadNavItems();
  }, [loadNavItems]);

  const topLevelItems = useMemo(
    () =>
      navItems
        .filter((item) => item.parentId === null)
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
    [navItems]
  );

  const layananParent = useMemo(() => {
    return (
      topLevelItems.find((item) => item.id === 12) ||
      topLevelItems.find(
        (item) =>
          item.id !== 8 && item.label.trim().toLowerCase().includes('layanan')
      ) ||
      null
    );
  }, [topLevelItems]);

  const layananChildren = useMemo(() => {
    if (!layananParent) return [];
    return navItems
      .filter((item) => item.parentId === layananParent.id)
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  }, [layananParent, navItems]);

  const otherTopLevelItems = useMemo(
    () => topLevelItems.filter((item) => item.id !== layananParent?.id),
    [topLevelItems, layananParent]
  );

  const updateDraftField = <K extends keyof CmsNavItem>(
    id: number,
    field: K,
    value: CmsNavItem[K]
  ) => {
    setDrafts((prev) => {
      const base = prev[id] || navItems.find((n) => n.id === id);
      if (!base) return prev;
      return {
        ...prev,
        [id]: {
          ...base,
          [field]: value,
        },
      };
    });
  };

  const isDraftDirty = (id: number): boolean => {
    const orig = navItems.find((n) => n.id === id);
    const draft = drafts[id];
    if (!orig || !draft) return false;
    return (
      orig.label !== draft.label ||
      orig.subtitle !== draft.subtitle ||
      orig.actionType !== draft.actionType ||
      orig.target !== draft.target ||
      orig.description !== draft.description ||
      orig.openNewTab !== draft.openNewTab ||
      orig.isActive !== draft.isActive
    );
  };

  const handleSaveItem = async (id: number) => {
    const draft = drafts[id];
    if (!draft) return;
    if (!draft.label.trim()) {
      setErrorMsg('Label menu tidak boleh kosong.');
      return;
    }
    setSavingId(id);
    setErrorMsg('');
    try {
      onMarkLocalCommit();
      const res = await fetch(`/api/cms/nav-items/${id}`, {
        method: 'PUT',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          label: draft.label,
          subtitle: draft.subtitle,
          actionType: draft.actionType,
          target: draft.target,
          description: draft.description,
          openNewTab: draft.openNewTab,
          isActive: draft.isActive,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        items?: CmsNavItem[];
        message?: string;
      };
      if (!res.ok || !data.ok || !Array.isArray(data.items)) {
        setErrorMsg(data.message || 'Gagal menyimpan perubahan menu.');
        return;
      }
      syncItems(data.items);
      onPublicDataChanged();
      onNotify(`Menu "${draft.label.trim()}" berhasil diperbarui di header website.`);
    } catch {
      setErrorMsg('Gagal menyimpan perubahan menu.');
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleActive = async (item: CmsNavItem) => {
    setSavingId(item.id);
    setErrorMsg('');
    try {
      onMarkLocalCommit();
      const res = await fetch(`/api/cms/nav-items/${item.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        items?: CmsNavItem[];
        message?: string;
      };
      if (!res.ok || !data.ok || !Array.isArray(data.items)) {
        setErrorMsg(data.message || 'Gagal mengubah status aktif menu.');
        return;
      }
      syncItems(data.items);
      onPublicDataChanged();
      onNotify(
        `Menu "${item.label}" ${!item.isActive ? 'ditampilkan' : 'disembunyikan'} di header.`
      );
    } catch {
      setErrorMsg('Gagal mengubah status menu.');
    } finally {
      setSavingId(null);
    }
  };

  const handleMoveSibling = async (siblings: CmsNavItem[], index: number, dir: -1 | 1) => {
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= siblings.length) return;
    const reordered = siblings.slice();
    const [moved] = reordered.splice(index, 1);
    reordered.splice(swapIdx, 0, moved);
    const payload = reordered.map((entry, idx) => ({
      id: entry.id,
      sortOrder: idx + 1,
    }));

    setReordering(true);
    setErrorMsg('');
    try {
      onMarkLocalCommit();
      const res = await fetch('/api/cms/nav-items/reorder', {
        method: 'PUT',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify({ items: payload }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        items?: CmsNavItem[];
        message?: string;
      };
      if (!res.ok || !data.ok || !Array.isArray(data.items)) {
        setErrorMsg(data.message || 'Gagal menyimpan urutan menu.');
        return;
      }
      syncItems(data.items);
      onPublicDataChanged();
      onNotify('Urutan menu header diperbarui.');
    } catch {
      setErrorMsg('Gagal menyimpan urutan menu.');
    } finally {
      setReordering(false);
    }
  };

  const handleDeleteItem = async (id: number, label: string) => {
    setDeletingId(id);
    setErrorMsg('');
    try {
      onMarkLocalCommit();
      const res = await fetch(`/api/cms/nav-items/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
        credentials: 'include',
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        items?: CmsNavItem[];
        message?: string;
      };
      if (!res.ok || !data.ok || !Array.isArray(data.items)) {
        setErrorMsg(data.message || 'Gagal menghapus item menu.');
        return;
      }
      setConfirmDeleteId(null);
      syncItems(data.items);
      onPublicDataChanged();
      onNotify(`Item menu "${label}" berhasil dihapus.`);
    } catch {
      setErrorMsg('Gagal menghapus item menu.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreateServiceItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!layananParent) {
      setErrorMsg('Menu induk Layanan belum tersedia. Gunakan Reset ke Default untuk memulihkannya.');
      return;
    }
    if (!newServiceLabel.trim()) {
      setErrorMsg('Nama layanan wajib diisi.');
      return;
    }
    setAddingService(true);
    setErrorMsg('');
    try {
      onMarkLocalCommit();
      const res = await fetch('/api/cms/nav-items', {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          parentId: layananParent.id,
          label: newServiceLabel.trim(),
          subtitle: newServiceSubtitle.trim(),
          actionType: newServiceActionType,
          target: newServiceTarget.trim(),
          description: '',
          openNewTab: newServiceOpenNewTab,
          isActive: true,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        items?: CmsNavItem[];
        message?: string;
      };
      if (!res.ok || !data.ok || !Array.isArray(data.items)) {
        setErrorMsg(data.message || 'Gagal menambah layanan header.');
        return;
      }
      syncItems(data.items);
      setNewServiceLabel('');
      setNewServiceSubtitle('');
      setNewServiceActionType('page');
      setNewServiceTarget('/berita/');
      setNewServiceOpenNewTab(false);
      setShowAddService(false);
      onPublicDataChanged();
      onNotify('Item layanan baru berhasil ditambahkan ke header.');
    } catch {
      setErrorMsg('Gagal menambah layanan header.');
    } finally {
      setAddingService(false);
    }
  };

  const handleCreateGeneralMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMenuLabel.trim()) {
      setErrorMsg('Label menu wajib diisi.');
      return;
    }
    setAddingMenu(true);
    setErrorMsg('');
    try {
      onMarkLocalCommit();
      const res = await fetch('/api/cms/nav-items', {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          parentId: newMenuParentId ? Number(newMenuParentId) : null,
          label: newMenuLabel.trim(),
          subtitle: newMenuSubtitle.trim(),
          actionType: newMenuActionType,
          target: newMenuTarget.trim(),
          description: '',
          openNewTab: newMenuOpenNewTab,
          isActive: true,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        items?: CmsNavItem[];
        message?: string;
      };
      if (!res.ok || !data.ok || !Array.isArray(data.items)) {
        setErrorMsg(data.message || 'Gagal menambah menu header.');
        return;
      }
      syncItems(data.items);
      setNewMenuParentId('');
      setNewMenuLabel('');
      setNewMenuSubtitle('');
      setNewMenuActionType('page');
      setNewMenuTarget('/');
      setNewMenuOpenNewTab(false);
      setShowAddMenu(false);
      onPublicDataChanged();
      onNotify('Menu header baru berhasil ditambahkan.');
    } catch {
      setErrorMsg('Gagal menambah menu header.');
    } finally {
      setAddingMenu(false);
    }
  };

  const handleResetToDefault = async () => {
    setResetting(true);
    setErrorMsg('');
    try {
      onMarkLocalCommit();
      const res = await fetch('/api/cms/nav-items/reset', {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        items?: CmsNavItem[];
        message?: string;
      };
      if (!res.ok || !data.ok || !Array.isArray(data.items)) {
        setErrorMsg(data.message || 'Gagal mereset menu ke pengaturan default.');
        return;
      }
      syncItems(data.items);
      setConfirmReset(false);
      onPublicDataChanged();
      onNotify('Struktur menu header berhasil dikembalikan ke default (Saga Water aktif).');
    } catch {
      setErrorMsg('Gagal mereset menu ke default.');
    } finally {
      setResetting(false);
    }
  };

  const renderEditableRow = (
    item: CmsNavItem,
    siblings: CmsNavItem[],
    index: number,
    options?: { isServiceItem?: boolean }
  ) => {
    const draft = drafts[item.id] || item;
    const dirty = isDraftDirty(item.id);
    const isSaving = savingId === item.id;
    const isDeleting = deletingId === item.id;
    const isConfirmDelete = confirmDeleteId === item.id;

    return (
      <div
        key={item.id}
        className={`rounded-2xl border p-4 sm:p-5 flex flex-col gap-3.5 transition-colors ${
          draft.isActive
            ? 'bg-white/90 border-[#C9A45A]/30'
            : 'bg-[#FAF8F3]/70 border-[#C9A45A]/20 opacity-80'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#164234]/10 text-[11px] font-medium text-[#164234] shrink-0">
              {index + 1}
            </span>
            <span className="text-sm font-medium text-[#164234] truncate">
              {item.label}
            </span>
            {!item.isActive && (
              <span className="px-2 py-0.5 rounded-full bg-[#9b2c2c]/10 text-[#9b2c2c] text-[10px]">
                Tersembunyi
              </span>
            )}
            {dirty && (
              <span className="px-2 py-0.5 rounded-full bg-[#C9A45A]/25 text-[#785819] text-[10px]">
                Belum disimpan
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={index === 0 || reordering}
              onClick={() => void handleMoveSibling(siblings, index, -1)}
              title="Geser ke atas"
              className="p-1.5 rounded-lg bg-[#FAF8F3] hover:bg-[#164234] text-[#164234] hover:text-[#F6F3EC] border border-[#C9A45A]/25 disabled:opacity-35 cursor-pointer transition-colors"
            >
              <Icon icon="mdi:arrow-up" className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={index === siblings.length - 1 || reordering}
              onClick={() => void handleMoveSibling(siblings, index, 1)}
              title="Geser ke bawah"
              className="p-1.5 rounded-lg bg-[#FAF8F3] hover:bg-[#164234] text-[#164234] hover:text-[#F6F3EC] border border-[#C9A45A]/25 disabled:opacity-35 cursor-pointer transition-colors"
            >
              <Icon icon="mdi:arrow-down" className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleToggleActive(item)}
              className={`px-3 py-1 rounded-full text-[11px] border cursor-pointer transition-colors ${
                item.isActive
                  ? 'bg-[#164234]/10 border-[#164234]/20 text-[#164234] hover:bg-[#164234] hover:text-[#F6F3EC]'
                  : 'bg-white border-[#C9A45A]/30 text-[#3E544B] hover:bg-[#164234] hover:text-[#F6F3EC]'
              }`}
            >
              {item.isActive ? 'Aktif' : 'Tampilkan'}
            </button>
            {!isConfirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(item.id)}
                className="p-1.5 rounded-lg bg-[#9b2c2c]/10 hover:bg-[#9b2c2c] text-[#9b2c2c] hover:text-white cursor-pointer transition-colors"
                title="Hapus item menu"
              >
                <Icon icon="mdi:trash-can-outline" className="w-3.5 h-3.5" />
              </button>
            ) : (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => void handleDeleteItem(item.id, item.label)}
                  className="px-2.5 py-1 rounded-lg bg-[#9b2c2c] text-white text-[11px] cursor-pointer"
                >
                  {isDeleting ? '...' : 'Ya, Hapus'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="px-2 py-1 rounded-lg bg-[#F6F3EC] text-[#164234] text-[11px] cursor-pointer"
                >
                  Batal
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 flex flex-col gap-1">
            <label className="text-[11px] text-[#3E544B]">
              {options?.isServiceItem ? 'Nama Layanan' : 'Label Menu'}
            </label>
            <input
              type="text"
              value={draft.label}
              onChange={(e) => updateDraftField(item.id, 'label', e.target.value)}
              placeholder="Contoh: Saga Water"
              className="px-3.5 py-2 rounded-xl bg-[#FAF8F3] border border-[#C9A45A]/30 text-xs sm:text-sm text-[#164234] focus:outline-none focus:border-[#164234]"
            />
          </div>

          <div className="md:col-span-4 flex flex-col gap-1">
            <label className="text-[11px] text-[#3E544B]">Jenis Aksi</label>
            <select
              value={draft.actionType}
              onChange={(e) =>
                updateDraftField(
                  item.id,
                  'actionType',
                  e.target.value as CmsNavItem['actionType']
                )
              }
              className="px-3.5 py-2 rounded-xl bg-[#FAF8F3] border border-[#C9A45A]/30 text-xs sm:text-sm text-[#164234] focus:outline-none focus:border-[#164234]"
            >
              {ACTION_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
              {draft.actionType === 'modal_service' && (
                <option value="modal_service">Route Kustom Layanan (Legacy)</option>
              )}
            </select>
          </div>

          <div className="md:col-span-4 flex flex-col gap-1">
            <label className="text-[11px] text-[#3E544B]">
              Route Link / URL Tujuan
            </label>
            <input
              type="text"
              value={draft.target}
              disabled={draft.actionType === 'modal_contact'}
              onChange={(e) => updateDraftField(item.id, 'target', e.target.value)}
              placeholder={
                draft.actionType === 'modal_contact'
                  ? 'Membuka popup Kontak P2B'
                  : '/berita/produk-air-mineral atau https://...'
              }
              className="px-3.5 py-2 rounded-xl bg-[#FAF8F3] border border-[#C9A45A]/30 text-xs sm:text-sm text-[#164234] focus:outline-none focus:border-[#164234] disabled:opacity-60"
            />
          </div>

          {(item.parentId !== null || options?.isServiceItem) && (
            <div className="md:col-span-8 flex flex-col gap-1">
              <label className="text-[11px] text-[#3E544B]">
                Subjudul Singkat (ditampilkan di bawah judul pada dropdown)
              </label>
              <input
                type="text"
                value={draft.subtitle}
                onChange={(e) => updateDraftField(item.id, 'subtitle', e.target.value)}
                placeholder="Keterangan singkat layanan..."
                className="px-3.5 py-2 rounded-xl bg-[#FAF8F3] border border-[#C9A45A]/30 text-xs text-[#164234] focus:outline-none focus:border-[#164234]"
              />
            </div>
          )}

          <div
            className={`${
              item.parentId !== null || options?.isServiceItem
                ? 'md:col-span-4'
                : 'md:col-span-12'
            } flex flex-wrap items-end justify-between gap-2 pt-1`}
          >
            <label className="inline-flex items-center gap-2 text-xs text-[#164234] cursor-pointer">
              <input
                type="checkbox"
                checked={draft.openNewTab}
                onChange={(e) =>
                  updateDraftField(item.id, 'openNewTab', e.target.checked)
                }
                className="w-4 h-4 accent-[#164234]"
              />
              <span>Buka di tab baru</span>
            </label>

            {dirty && (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSaveItem(item.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#164234] hover:bg-[#1E5644] text-[#F6F3EC] text-xs cursor-pointer transition-colors disabled:opacity-60"
              >
                <Icon icon="mdi:content-save-outline" className="w-3.5 h-3.5 text-[#F4D993]" />
                <span>{isSaving ? 'Menyimpan...' : 'Simpan Menu'}</span>
              </button>
            )}
          </div>
        </div>

        {options?.isServiceItem && draft.actionType !== 'modal_contact' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#C9A45A]/15">
            <span className="text-[11px] text-[#3E544B] mr-1">Route cepat:</span>
            {ROUTE_PRESETS.map((preset) => (
              <button
                key={preset.target}
                type="button"
                onClick={() => {
                  updateDraftField(item.id, 'actionType', preset.actionType);
                  updateDraftField(item.id, 'target', preset.target);
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] border cursor-pointer transition-colors ${
                  draft.target === preset.target
                    ? 'bg-[#164234] text-[#F6F3EC] border-[#164234]'
                    : 'bg-[#FAF8F3] text-[#164234] border-[#C9A45A]/25 hover:bg-[#EAE3D2]'
                }`}
              >
                {preset.target}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header Banner */}
      <div className="rounded-[1.5rem] md:rounded-[2.5rem] bg-white/65 backdrop-blur-xl border border-[#C9A45A]/30 p-5 sm:p-8 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#C9A45A]/20 pb-5">
          <div className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-wider text-[#8F6D26]">
              Navigasi Website · Dropdown Layanan &amp; Route Kustom
            </span>
            <h2 className="text-2xl font-normal text-[#164234]">
              Kelola Menu Header, Footer &amp; List Layanan
            </h2>
            <p className="text-xs sm:text-sm text-[#3E544B]">
              Atur daftar layanan di header (termasuk <strong>Saga Water</strong>), ubah route tujuan internal maupun URL eksternal, susun urutan, atau kelola menu navigasi utama—otomatis tersinkronisasi dengan menu navigasi pada header dan footer secara real-time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-[#F6F3EC] text-[#3E544B] border border-[#C9A45A]/35 text-xs transition-colors cursor-pointer"
              >
                <Icon icon="mdi:restore" className="w-3.5 h-3.5 text-[#8F6D26]" />
                <span>Reset Menu Default</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#9b2c2c]/10 border border-[#9b2c2c]/25">
                <span className="text-[11px] text-[#9b2c2c]">Reset semua menu?</span>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => void handleResetToDefault()}
                  className="px-2.5 py-1 rounded-full bg-[#9b2c2c] text-white text-[11px] cursor-pointer"
                >
                  {resetting ? 'Mereset...' : 'Ya, Reset'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-1 rounded-full bg-white text-[#164234] text-[11px] cursor-pointer"
                >
                  Batal
                </button>
              </div>
            )}
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="px-4 py-3 rounded-2xl bg-[#9b2c2c]/10 border border-[#9b2c2c]/25 text-xs sm:text-sm text-[#9b2c2c]"
          >
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="py-10 text-center text-sm text-[#3E544B]">
            Memuat konfigurasi menu header...
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Section 1: List Layanan Header (Saga Water dkk) */}
            <div className="rounded-3xl bg-[#FAF8F3] border border-[#C9A45A]/35 p-4 sm:p-6 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <div className="inline-flex items-center gap-2">
                    <span className="text-xs uppercase tracking-wider text-[#8F6D26]">
                      Menu Dropdown Header · {layananParent?.label || 'Layanan'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#164234]/10 text-[#164234] text-[10px]">
                      {layananChildren.filter((c) => c.isActive).length} aktif
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-normal text-[#164234]">
                    List Layanan &amp; Route Link (Saga Water, Sewa Aset, Klinik, dll.)
                  </h3>
                  <p className="text-xs text-[#3E544B]">
                    Setiap item di bawah tampil langsung di dropdown <strong>{layananParent?.label || 'Layanan'}</strong> pada navbar desktop maupun menu mobile. Anda bebas mengubah nama, route internal (`/berita/...`, `/kerjasama`, `/#lokasi-p2b`), maupun link eksternal (`https://...`).
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddService((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#164234] hover:bg-[#1E5644] text-[#F6F3EC] text-xs transition-colors cursor-pointer shrink-0 w-fit"
                >
                  <Icon icon={showAddService ? 'mdi:close' : 'mdi:plus'} className="w-4 h-4 text-[#F4D993]" />
                  <span>{showAddService ? 'Tutup Form' : 'Tambah Item Layanan'}</span>
                </button>
              </div>

              {showAddService && (
                <form
                  onSubmit={(e) => void handleCreateServiceItem(e)}
                  className="rounded-2xl bg-white border border-[#164234]/25 p-4 sm:p-5 flex flex-col gap-3.5"
                >
                  <span className="text-xs font-medium text-[#164234]">
                    Tambah Layanan Baru di Dropdown "{layananParent?.label || 'Layanan'}"
                  </span>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-4 flex flex-col gap-1">
                      <label className="text-[11px] text-[#3E544B]">Nama Layanan</label>
                      <input
                        type="text"
                        required
                        value={newServiceLabel}
                        onChange={(e) => setNewServiceLabel(e.target.value)}
                        placeholder="Contoh: Saga Water / Sewa Auditorium"
                        className="px-3.5 py-2 rounded-xl bg-[#FAF8F3] border border-[#C9A45A]/30 text-xs sm:text-sm text-[#164234] focus:outline-none focus:border-[#164234]"
                      />
                    </div>
                    <div className="md:col-span-4 flex flex-col gap-1">
                      <label className="text-[11px] text-[#3E544B]">Jenis Aksi</label>
                      <select
                        value={newServiceActionType}
                        onChange={(e) =>
                          setNewServiceActionType(
                            e.target.value as CmsNavItem['actionType']
                          )
                        }
                        className="px-3.5 py-2 rounded-xl bg-[#FAF8F3] border border-[#C9A45A]/30 text-xs sm:text-sm text-[#164234] focus:outline-none focus:border-[#164234]"
                      >
                        <option value="page">Route / Halaman Internal</option>
                        <option value="url">Tautan / URL Eksternal</option>
                        <option value="modal_contact">Buka Popup Kontak P2B</option>
                      </select>
                    </div>
                    <div className="md:col-span-4 flex flex-col gap-1">
                      <label className="text-[11px] text-[#3E544B]">Route Link / URL Tujuan</label>
                      <input
                        type="text"
                        value={newServiceTarget}
                        disabled={newServiceActionType === 'modal_contact'}
                        onChange={(e) => setNewServiceTarget(e.target.value)}
                        placeholder="/berita/produk-air-mineral"
                        className="px-3.5 py-2 rounded-xl bg-[#FAF8F3] border border-[#C9A45A]/30 text-xs sm:text-sm text-[#164234] focus:outline-none focus:border-[#164234]"
                      />
                    </div>
                    <div className="md:col-span-8 flex flex-col gap-1">
                      <label className="text-[11px] text-[#3E544B]">Subjudul Singkat (Opsional)</label>
                      <input
                        type="text"
                        value={newServiceSubtitle}
                        onChange={(e) => setNewServiceSubtitle(e.target.value)}
                        placeholder="Deskripsi pendek layanan di dropdown header"
                        className="px-3.5 py-2 rounded-xl bg-[#FAF8F3] border border-[#C9A45A]/30 text-xs text-[#164234] focus:outline-none focus:border-[#164234]"
                      />
                    </div>
                    <div className="md:col-span-4 flex items-end justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs text-[#164234] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newServiceOpenNewTab}
                          onChange={(e) => setNewServiceOpenNewTab(e.target.checked)}
                          className="w-4 h-4 accent-[#164234]"
                        />
                        <span>Buka tab baru</span>
                      </label>
                      <button
                        type="submit"
                        disabled={addingService}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#164234] hover:bg-[#1E5644] text-[#F6F3EC] text-xs cursor-pointer disabled:opacity-60"
                      >
                        <Icon icon="mdi:check" className="w-3.5 h-3.5 text-[#F4D993]" />
                        <span>{addingService ? 'Menambahkan...' : 'Tambahkan'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {layananChildren.length === 0 ? (
                <div className="rounded-2xl bg-white/80 border border-[#C9A45A]/25 p-5 text-xs sm:text-sm text-[#3E544B]">
                  Belum ada item di dropdown Layanan. Klik <strong>Tambah Item Layanan</strong> atau gunakan <strong>Reset Menu Default</strong>.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {layananChildren.map((child, idx) =>
                    renderEditableRow(child, layananChildren, idx, { isServiceItem: true })
                  )}
                </div>
              )}

              {layananParent && (
                <div className="pt-2 border-t border-[#C9A45A]/25 flex flex-col gap-2">
                  <span className="text-[11px] uppercase tracking-wider text-[#8F6D26]">
                    Pengaturan Label Induk Menu "Layanan"
                  </span>
                  {renderEditableRow(
                    layananParent,
                    topLevelItems,
                    topLevelItems.findIndex((i) => i.id === layananParent.id)
                  )}
                </div>
              )}
            </div>

            {/* Section 2: Menu Utama Header & Submenu Lainnya */}
            <div className="rounded-3xl bg-white/80 border border-[#C9A45A]/25 p-4 sm:p-6 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-xs uppercase tracking-wider text-[#8F6D26]">
                    Struktur Navigasi Utama Header
                  </span>
                  <h3 className="text-lg font-normal text-[#164234]">
                    Menu Utama &amp; Submenu Profil / Halaman Lainnya
                  </h3>
                  <p className="text-xs text-[#3E544B]">
                    Catatan: Sub-item di bawah dropdown <strong>Tarif Layanan</strong> otomatis mengikuti daftar kategori aktif pada tab <strong>Tarif Layanan</strong>.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddMenu((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-[#F6F3EC] text-[#164234] border border-[#C9A45A]/40 text-xs transition-colors cursor-pointer shrink-0 w-fit"
                >
                  <Icon icon={showAddMenu ? 'mdi:close' : 'mdi:plus'} className="w-3.5 h-3.5 text-[#8F6D26]" />
                  <span>{showAddMenu ? 'Tutup Form' : 'Tambah Menu Header'}</span>
                </button>
              </div>

              {showAddMenu && (
                <form
                  onSubmit={(e) => void handleCreateGeneralMenuItem(e)}
                  className="rounded-2xl bg-[#FAF8F3] border border-[#C9A45A]/30 p-4 flex flex-col gap-3"
                >
                  <span className="text-xs font-medium text-[#164234]">
                    Tambah Menu Utama atau Submenu Baru
                  </span>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-3 flex flex-col gap-1">
                      <label className="text-[11px] text-[#3E544B]">Posisi Menu</label>
                      <select
                        value={newMenuParentId}
                        onChange={(e) => setNewMenuParentId(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-white border border-[#C9A45A]/30 text-xs text-[#164234] focus:outline-none"
                      >
                        <option value="">Menu Utama (Top-Level)</option>
                        {topLevelItems
                          .filter((t) => t.id !== 8)
                          .map((parent) => (
                            <option key={parent.id} value={String(parent.id)}>
                              Submenu dari: {parent.label}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div className="md:col-span-3 flex flex-col gap-1">
                      <label className="text-[11px] text-[#3E544B]">Label Menu</label>
                      <input
                        type="text"
                        required
                        value={newMenuLabel}
                        onChange={(e) => setNewMenuLabel(e.target.value)}
                        placeholder="Nama menu"
                        className="px-3 py-2 rounded-xl bg-white border border-[#C9A45A]/30 text-xs text-[#164234] focus:outline-none"
                      />
                    </div>
                    <div className="md:col-span-3 flex flex-col gap-1">
                      <label className="text-[11px] text-[#3E544B]">Jenis Aksi</label>
                      <select
                        value={newMenuActionType}
                        onChange={(e) =>
                          setNewMenuActionType(
                            e.target.value as CmsNavItem['actionType']
                          )
                        }
                        className="px-3 py-2 rounded-xl bg-white border border-[#C9A45A]/30 text-xs text-[#164234] focus:outline-none"
                      >
                        {ACTION_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="md:col-span-3 flex flex-col gap-1">
                      <label className="text-[11px] text-[#3E544B]">Route / URL</label>
                      <input
                        type="text"
                        value={newMenuTarget}
                        disabled={newMenuActionType === 'modal_contact'}
                        onChange={(e) => setNewMenuTarget(e.target.value)}
                        placeholder="/halaman atau https://..."
                        className="px-3 py-2 rounded-xl bg-white border border-[#C9A45A]/30 text-xs text-[#164234] focus:outline-none"
                      />
                    </div>
                    {newMenuParentId && (
                      <div className="md:col-span-8 flex flex-col gap-1">
                        <label className="text-[11px] text-[#3E544B]">Subjudul (Opsional)</label>
                        <input
                          type="text"
                          value={newMenuSubtitle}
                          onChange={(e) => setNewMenuSubtitle(e.target.value)}
                          placeholder="Deskripsi singkat submenu"
                          className="px-3 py-2 rounded-xl bg-white border border-[#C9A45A]/30 text-xs text-[#164234] focus:outline-none"
                        />
                      </div>
                    )}
                    <div
                      className={`${
                        newMenuParentId ? 'md:col-span-4' : 'md:col-span-12'
                      } flex items-center justify-between gap-2`}
                    >
                      <label className="inline-flex items-center gap-2 text-xs text-[#164234] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newMenuOpenNewTab}
                          onChange={(e) => setNewMenuOpenNewTab(e.target.checked)}
                          className="w-4 h-4 accent-[#164234]"
                        />
                        <span>Buka tab baru</span>
                      </label>
                      <button
                        type="submit"
                        disabled={addingMenu}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#164234] hover:bg-[#1E5644] text-[#F6F3EC] text-xs cursor-pointer"
                      >
                        <Icon icon="mdi:check" className="w-3.5 h-3.5 text-[#F4D993]" />
                        <span>{addingMenu ? 'Menambahkan...' : 'Simpan Menu Baru'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="flex flex-col gap-3">
                {otherTopLevelItems.map((topItem) => {
                  const topIdx = topLevelItems.findIndex((i) => i.id === topItem.id);
                  const subItems = navItems
                    .filter((n) => n.parentId === topItem.id)
                    .slice()
                    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
                  return (
                    <div key={topItem.id} className="flex flex-col gap-2">
                      {renderEditableRow(topItem, topLevelItems, topIdx)}
                      {topItem.id !== 8 && subItems.length > 0 && (
                        <div className="ml-4 sm:ml-7 pl-3 sm:pl-4 border-l-2 border-[#C9A45A]/35 flex flex-col gap-2.5">
                          {subItems.map((sub, subIdx) =>
                            renderEditableRow(sub, subItems, subIdx)
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Section 3: Tombol CTA Kanan Header */}
            <form
              onSubmit={(e) => void onSaveSettings(e)}
              className="rounded-3xl bg-white/80 border border-[#C9A45A]/25 p-4 sm:p-6 flex flex-col gap-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-xs uppercase tracking-wider text-[#8F6D26]">
                    Tombol Aksi Kanan Header
                  </span>
                  <h3 className="text-lg font-normal text-[#164234]">
                    Tombol CTA Navbar (Pojok Kanan)
                  </h3>
                  <p className="text-xs text-[#3E544B]">
                    Atur label dan tujuan tombol di sisi kanan header (bawaan: <strong>Kontak</strong>).
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#164234] hover:bg-[#1E5644] text-[#F6F3EC] text-xs transition-colors cursor-pointer shrink-0 w-fit disabled:opacity-60"
                >
                  <Icon icon="mdi:check" className="w-3.5 h-3.5 text-[#F4D993]" />
                  <span>
                    {savingSettings
                      ? 'Menyimpan...'
                      : settingsDirty
                        ? 'Simpan Tombol CTA'
                        : 'Simpan Pengaturan CTA'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] text-[#3E544B]">Teks Tombol CTA</label>
                  <input
                    type="text"
                    value={settingsForm.header_cta_label || ''}
                    onChange={(e) => onUpdateSettingField('header_cta_label', e.target.value)}
                    placeholder="Kontak"
                    className="px-3.5 py-2 rounded-xl bg-[#FAF8F3] border border-[#C9A45A]/30 text-xs sm:text-sm text-[#164234] focus:outline-none focus:border-[#164234]"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] text-[#3E544B]">Aksi Tombol CTA</label>
                  <select
                    value={settingsForm.header_cta_action || 'modal_contact'}
                    onChange={(e) => onUpdateSettingField('header_cta_action', e.target.value)}
                    className="px-3.5 py-2 rounded-xl bg-[#FAF8F3] border border-[#C9A45A]/30 text-xs sm:text-sm text-[#164234] focus:outline-none focus:border-[#164234]"
                  >
                    <option value="modal_contact">Buka Popup Kontak P2B</option>
                    <option value="url">Buka Route Internal / URL Eksternal</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] text-[#3E544B]">Route / URL Tujuan CTA</label>
                  <input
                    type="text"
                    disabled={(settingsForm.header_cta_action || 'modal_contact') !== 'url'}
                    value={settingsForm.header_cta_target || ''}
                    onChange={(e) => onUpdateSettingField('header_cta_target', e.target.value)}
                    placeholder="/kerjasama atau https://wa.me/..."
                    className="px-3.5 py-2 rounded-xl bg-[#FAF8F3] border border-[#C9A45A]/30 text-xs sm:text-sm text-[#164234] focus:outline-none focus:border-[#164234] disabled:opacity-60"
                  />
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
