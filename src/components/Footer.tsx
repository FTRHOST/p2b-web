import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { motion, AnimatePresence } from 'motion/react';
import { defaultNavItems } from '../data/defaultNav';
import { CardCornerPattern } from './CardCornerPattern';
import {
  DEFAULT_DEVELOPERS_LABEL,
  DEFAULT_DEVELOPERS_SUBTITLE,
  parseDeveloperMembers,
} from '../data/defaultDevelopers';
import { useSiteNavigation } from '../context/SiteNavigationContext';
import { CmsNavItem, SiteSettings, TarifItem } from '../types/cms';

const DEFAULT_HEADER_LOGO_URL =
  'https://pusatbisnis.uinsalatiga.ac.id/wp-content/uploads/2026/11/Logo.webp';

const DEFAULT_MARQUEE_PHRASES = [
  'P2B UIN Salatiga.',
  'PTN BLU.',
  'Saga Water.',
  'Pelayanan Sewa Aset.',
  'Klinik UIN SAGA.',
  'Kemitraan.',
];

function ensureMarqueePhrase(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function normalizeTargetPath(raw: string): string {
  const cleaned = raw.trim().replace(/\/+$/, '');
  return cleaned || '/';
}

interface FooterProps {
  settings?: SiteSettings;
  navItems?: CmsNavItem[];
  tarifItems?: TarifItem[];
  onNavigate?: (target: 'top' | 'who-we-are' | 'news-updates' | 'lokasi-p2b') => void;
  onNavigateTarget?: (target: string) => void;
}

export function Footer({
  settings,
  navItems,
  tarifItems,
  onNavigate,
  onNavigateTarget,
}: FooterProps) {
  const navCtx = useSiteNavigation();
  const [devModalOpen, setDevModalOpen] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const resolvedSettings = settings ?? navCtx.settings;
  const resolvedNavItems = navItems ?? navCtx.navItems;
  const resolvedTarifItems = tarifItems ?? navCtx.tarifItems;
  const resolvedNavigateTarget = onNavigateTarget ?? navCtx.onNavigateTarget;

  const resolvedDevelopersLabel =
    resolvedSettings?.footer_developers_label?.trim() || DEFAULT_DEVELOPERS_LABEL;
  const resolvedDevelopersSubtitle =
    resolvedSettings?.footer_developers_subtitle?.trim() || DEFAULT_DEVELOPERS_SUBTITLE;
  const resolvedDevelopers = parseDeveloperMembers(resolvedSettings?.footer_developers_json);

  const resolvedLogoUrl =
    resolvedSettings?.header_logo_url?.trim() || DEFAULT_HEADER_LOGO_URL;
  const resolvedBrandTitle =
    resolvedSettings?.footer_brand_title?.trim() || 'P2B UIN Salatiga';
  const resolvedDescription =
    resolvedSettings?.footer_description?.trim() ||
    'Pusat Pengembangan Bisnis Universitas Islam Negeri Salatiga — Mengoptimalkan aset, layanan komersial, kemitraan, dan inovasi bisnis mendukung PTN BLU.';
  const resolvedSocialLabel =
    resolvedSettings?.footer_social_label?.trim() || 'Instagram';
  const resolvedSocialUrl =
    resolvedSettings?.footer_social_url?.trim() ||
    'https://www.instagram.com/p2b.uinsalatiga';
  const resolvedTiktokUrl =
    resolvedSettings?.footer_tiktok_url?.trim() ||
    'https://www.tiktok.com/@p2b.uin.salatiga';
  const resolvedMapsUrl =
    resolvedSettings?.location_maps_url?.trim() ||
    'https://www.google.com/maps/search/?api=1&query=-7.311415209978375,110.47916197054059';
  const resolvedPhone = resolvedSettings?.contact_phone?.trim() || '0811-2520-4371';
  const resolvedPhoneHref = `tel:${resolvedPhone.replace(/[^0-9+]/g, '').replace(/^0/, '+62')}`;
  const resolvedWhatsapp =
    resolvedSettings?.contact_whatsapp?.trim() || '0811-2520-4371';
  const whatsappDigits = resolvedWhatsapp.replace(/[^0-9]/g, '');
  const resolvedWhatsappIntl = whatsappDigits.startsWith('0')
    ? `62${whatsappDigits.slice(1)}`
    : whatsappDigits.startsWith('62')
      ? whatsappDigits
      : `62${whatsappDigits}`;
  const resolvedWhatsappHref = `https://wa.me/${resolvedWhatsappIntl}`;
  const resolvedEmail =
    resolvedSettings?.contact_email?.trim() || 'p2b@uinsalatiga.ac.id';
  const resolvedAddress =
    resolvedSettings?.location_address?.trim() ||
    'P2B UIN Salatiga, Gedung Auditorium & Student Center Prof. Dr. H. Achmadi, Jl. Lingkar Selatan Km. 02, Pulutan, Sidorejo, Kota Salatiga, Jawa Tengah 50716.';

  useEffect(() => {
    setLogoFailed(false);
  }, [resolvedLogoUrl]);

  const navigateSection = (target: 'top' | 'who-we-are' | 'news-updates' | 'lokasi-p2b') => {
    if (onNavigate) {
      onNavigate(target);
      return;
    }
    if (resolvedNavigateTarget) {
      if (target === 'top') {
        resolvedNavigateTarget('/');
      } else {
        resolvedNavigateTarget(`#${target}`);
      }
      return;
    }
    if (target === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    document.getElementById(target)?.scrollIntoView({ behavior: 'smooth' });
  };

  const navigateSpaPath = (path: string) => {
    if (resolvedNavigateTarget) {
      resolvedNavigateTarget(path);
      return;
    }
    window.history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  // Mirror live Header Navigation (Navbar.tsx) & Tarif Layanan
  const sourceNav =
    resolvedNavItems && resolvedNavItems.length > 0
      ? resolvedNavItems
      : defaultNavItems;
  const activeNav = sourceNav.filter((item) => item.isActive !== false);
  const topLevelItems = activeNav
    .filter((item) => item.parentId === null)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

  const getChildrenFor = (parentId: number): CmsNavItem[] => {
    const parentItem = topLevelItems.find((p) => p.id === parentId);
    const isTarifParent =
      parentId === 8 ||
      normalizeTargetPath(parentItem?.target || '') === '/tarif-layanan';
    if (isTarifParent && Array.isArray(resolvedTarifItems)) {
      return resolvedTarifItems
        .filter((t) => t.isActive !== false)
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
        .map<CmsNavItem>((t, idx) => ({
          id: 80000 + (t.id || idx + 1),
          parentId,
          label: t.navLabel,
          subtitle: t.docNumber || t.shortLabel,
          actionType: 'page',
          target: `/tarif-layanan/${t.slug}`,
          description: t.description || '',
          openNewTab: false,
          sortOrder: t.sortOrder || idx + 1,
          isActive: true,
        }));
    }
    return activeNav
      .filter((item) => item.parentId === parentId)
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  };

  const resolveItemHref = (item: CmsNavItem): string | null => {
    if (item.actionType === 'modal_contact') return null;
    const raw = item.target.trim();
    if (/^(javascript|data|vbscript):/i.test(raw)) return '/';
    if (item.actionType === 'modal_service') {
      if (!raw) return '/';
      return /^(https?:\/\/|mailto:|tel:)/i.test(raw) ||
        raw.startsWith('/') ||
        raw.startsWith('#')
        ? raw
        : `/${raw}`;
    }
    if (!raw) return item.actionType === 'dropdown' ? null : '/';
    if (
      /^(https?:\/\/|mailto:|tel:)/i.test(raw) ||
      raw.startsWith('/') ||
      raw.startsWith('#')
    ) {
      return raw;
    }
    return `/${raw}`;
  };

  const executeNavAction = (item: CmsNavItem) => {
    if (item.actionType === 'modal_contact') {
      setContactModalOpen(true);
      return;
    }
    const rawTarget = item.target.trim();
    if (!rawTarget) {
      navigateSection('top');
      return;
    }
    if (rawTarget === '/' && window.location.pathname === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (resolvedNavigateTarget) {
      resolvedNavigateTarget(rawTarget);
      return;
    }
    if (/^(https?:\/\/|mailto:|tel:)/i.test(rawTarget)) {
      window.location.href = rawTarget;
      return;
    }
    navigateSpaPath(rawTarget);
  };

  const renderDynamicLink = (item: CmsNavItem, className: string) => {
    const href = resolveItemHref(item);
    const shouldOpenNewTab = Boolean(item.openNewTab && href);

    if (href) {
      return (
        <a
          href={href}
          target={shouldOpenNewTab ? '_blank' : undefined}
          rel={shouldOpenNewTab ? 'noopener noreferrer' : undefined}
          onClick={(e) => {
            if (shouldOpenNewTab) return;
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
              return;
            }
            e.preventDefault();
            executeNavAction(item);
          }}
          className={className}
        >
          {item.label}
        </a>
      );
    }

    return (
      <button
        type="button"
        onClick={() => executeNavAction(item)}
        className={`text-left bg-transparent border-0 p-0 cursor-pointer ${className}`}
      >
        {item.label}
      </button>
    );
  };

  const dropdownColumns: { parent: CmsNavItem; children: CmsNavItem[] }[] = [];
  const directNavItems: CmsNavItem[] = [];

  for (const parent of topLevelItems) {
    const children = getChildrenFor(parent.id);
    if (children.length > 0) {
      dropdownColumns.push({ parent, children });
    } else if (parent.actionType !== 'dropdown' || parent.target.trim()) {
      directNavItems.push(parent);
    }
  }

  const customMarqueeRaw = resolvedSettings?.footer_marquee_text?.trim() || '';
  const customMarqueePhrases = customMarqueeRaw
    ? customMarqueeRaw
        .split(/\||\r?\n/)
        .map((item) => item.trim())
        .filter(Boolean)
    : [];

  const resolvedMarqueePhrases = (() => {
    if (customMarqueePhrases.length > 0) {
      return customMarqueePhrases;
    }

    const layananParent = topLevelItems.find(
      (item) =>
        item.id === 12 ||
        (item.label.toLowerCase().includes('layanan') &&
          !normalizeTargetPath(item.target).startsWith('/tarif-layanan'))
    );
    const layananChildren = layananParent ? getChildrenFor(layananParent.id) : [];

    const dynamicList: string[] = [];
    const seen = new Set<string>();
    const pushPhrase = (value: string) => {
      const formatted = ensureMarqueePhrase(value);
      if (!formatted) return;
      const key = formatted.replace(/[.!?]+$/, '').toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      dynamicList.push(formatted);
    };

    pushPhrase(resolvedBrandTitle);
    pushPhrase('PTN BLU.');
    for (const service of layananChildren) {
      pushPhrase(service.label);
    }
    pushPhrase('Kemitraan.');

    return dynamicList.length >= 2 ? dynamicList : DEFAULT_MARQUEE_PHRASES;
  })();

  return (
    <footer className="mt-10 md:mt-16 w-full bg-black text-white">
      <div className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:pt-16 md:pb-10">
        {/* Top Section: Dynamic Navigation Columns synced with Header & Brand/Socials */}
        <div className="flex flex-col gap-10 lg:flex-row lg:justify-between lg:gap-12">
          {/* Dynamic Navigation Columns matching Header Navigation */}
          <nav
            aria-label="Navigasi footer"
            className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:flex-1 lg:grid-cols-[repeat(auto-fit,minmax(140px,1fr))] lg:gap-6"
          >
            {/* Column 1: Top-Level Direct Header Links */}
            {directNavItems.length > 0 && (
              <div>
                <h3 className="text-lg sm:text-xl font-semibold leading-snug text-white">
                  Navigasi
                </h3>
                <ul className="mt-3 flex flex-col gap-2 text-sm sm:text-[15px] font-medium leading-6 text-white/75">
                  {directNavItems.map((item) => (
                    <li key={item.id}>
                      {renderDynamicLink(item, 'hover:text-white transition-colors')}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Dynamic Columns for each Header Dropdown Group (Profil, Tarif Layanan, Layanan, etc.) */}
            {dropdownColumns.map(({ parent, children }) => {
              const parentHref = resolveItemHref(parent);
              return (
                <div key={parent.id}>
                  <h3 className="text-lg sm:text-xl font-semibold leading-snug text-white">
                    {parentHref ? (
                      renderDynamicLink(parent, 'hover:text-[#F4D993] transition-colors')
                    ) : (
                      parent.label
                    )}
                  </h3>
                  <ul className="mt-3 flex flex-col gap-2 text-sm sm:text-[15px] font-medium leading-6 text-white/75">
                    {children.map((child) => (
                      <li key={child.id}>
                        {renderDynamicLink(child, 'hover:text-white transition-colors')}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </nav>

          {/* Social Icons & Header Logo */}
          <div className="flex flex-col items-center gap-5 lg:items-end lg:max-w-[330px]">
            <ul className="flex flex-row gap-2">
              {/* Instagram */}
              <li>
                <a
                  title={resolvedSocialLabel}
                  aria-label={`Ikuti P2B UIN Salatiga di ${resolvedSocialLabel}`}
                  className="group block size-14 border-b-[3px] border-neutral-800 p-3 opacity-80 transition-all duration-300 ease-in-out hover:rounded-2xl hover:bg-neutral-800 hover:opacity-100"
                  href={resolvedSocialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="block opacity-65 transition-opacity duration-300 group-hover:opacity-100">
                    <Icon icon="mdi:instagram" className="w-8 h-8 text-white" />
                  </span>
                </a>
              </li>

              {/* TikTok */}
              <li>
                <a
                  title="TikTok"
                  aria-label="Ikuti P2B UIN Salatiga di TikTok"
                  className="group block size-14 border-b-[3px] border-neutral-800 p-3 opacity-80 transition-all duration-300 ease-in-out hover:rounded-2xl hover:bg-neutral-800 hover:opacity-100"
                  href={resolvedTiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="block opacity-65 transition-opacity duration-300 group-hover:opacity-100">
                    <Icon icon="mdi:tiktok" className="w-8 h-8 text-white" />
                  </span>
                </a>
              </li>

              {/* Peta Lokasi Google Maps */}
              <li>
                <a
                  title="Lokasi Kampus P2B UIN Salatiga"
                  aria-label="Buka lokasi P2B UIN Salatiga di Google Maps"
                  className="group block size-14 border-b-[3px] border-neutral-800 p-3 opacity-80 transition-all duration-300 ease-in-out hover:rounded-2xl hover:bg-neutral-800 hover:opacity-100"
                  href={resolvedMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="block opacity-65 transition-opacity duration-300 group-hover:opacity-100">
                    <Icon icon="mdi:map-marker-outline" className="w-8 h-8 text-white" />
                  </span>
                </a>
              </li>

              {/* Portal Berita */}
              <li>
                <a
                  title="Portal Berita P2B"
                  aria-label="Lihat semua berita P2B UIN Salatiga"
                  className="group block size-14 border-b-[3px] border-neutral-800 p-3 opacity-80 transition-all duration-300 ease-in-out hover:rounded-2xl hover:bg-neutral-800 hover:opacity-100"
                  href="/semua-berita"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                      return;
                    }
                    e.preventDefault();
                    navigateSpaPath('/semua-berita');
                  }}
                >
                  <span className="block opacity-65 transition-opacity duration-300 group-hover:opacity-100">
                    <Icon icon="mdi:newspaper-variant-outline" className="w-8 h-8 text-white" />
                  </span>
                </a>
              </li>
            </ul>

            {/* Logo dari Header + Deskripsi Instansi */}
            <div className="flex flex-col items-center lg:items-end gap-3">
              <a
                href="/"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                    return;
                  }
                  e.preventDefault();
                  navigateSection('top');
                }}
                aria-label={resolvedBrandTitle}
                className="inline-flex items-center hover:opacity-90 transition-opacity"
              >
                {!logoFailed && resolvedLogoUrl ? (
                  <img
                    src={resolvedLogoUrl}
                    alt={resolvedBrandTitle}
                    width={206}
                    height={48}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    onError={() => setLogoFailed(true)}
                    className="h-12 md:h-14 w-auto object-contain"
                  />
                ) : (
                  <span className="text-xl font-semibold tracking-tight text-white">
                    {resolvedBrandTitle}
                  </span>
                )}
              </a>
              <p className="text-xs sm:text-sm text-white/65 leading-relaxed text-center lg:text-right">
                {resolvedDescription}
              </p>

              {/* Kontak Resmi & Alamat Kantor P2B */}
              <div className="mt-1 flex flex-col items-center lg:items-end gap-0.5 text-xs text-white/80 text-center lg:text-right">
                <a
                  href={resolvedPhoneHref}
                  className="inline-flex items-center gap-1.5 py-1 min-h-[28px] hover:text-white transition-colors"
                >
                  <Icon icon="mdi:phone-outline" className="w-3.5 h-3.5 text-[#eab308] shrink-0" />
                  <span>{resolvedPhone}</span>
                </a>
                <a
                  href={resolvedWhatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 py-1 min-h-[28px] hover:text-white transition-colors"
                >
                  <Icon icon="mdi:whatsapp" className="w-3.5 h-3.5 text-[#eab308] shrink-0" />
                  <span>WhatsApp · {resolvedWhatsapp}</span>
                </a>
                <a
                  href={`mailto:${resolvedEmail}`}
                  className="inline-flex items-center gap-1.5 py-1 min-h-[28px] hover:text-white transition-colors"
                >
                  <Icon icon="mdi:email-outline" className="w-3.5 h-3.5 text-[#eab308] shrink-0" />
                  <span>{resolvedEmail}</span>
                </a>
                <div className="inline-flex items-start justify-center lg:justify-end gap-1.5 text-white/60 leading-relaxed max-w-xs">
                  <Icon icon="mdi:map-marker-outline" className="w-3.5 h-3.5 text-[#eab308] shrink-0 mt-0.5" />
                  <span>{resolvedAddress}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Copyright & Underlined Legal Links */}
        <div className="mt-8 flex flex-col items-center gap-2 text-center md:mt-10 md:flex-row md:justify-center md:gap-2">
          <span className="text-[15px] md:text-[16px] font-normal leading-[150%] text-white/70">
            {resolvedSettings?.footer_copyright?.trim() ||
              '© 2026 Pusat Pengembangan Bisnis (P2B) UIN Salatiga. Hak cipta dilindungi.'}
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[15px] md:text-[16px]">
            <button
              type="button"
              onClick={() => setDevModalOpen(true)}
              className="text-white/70 decoration-[#eab308] underline underline-offset-[25%] transition-colors hover:text-white cursor-pointer bg-transparent border-0 p-0"
            >
              {resolvedDevelopersLabel}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Marquee Banner */}
      <div aria-hidden="true">
        <div className="rfm-marquee-container overflow-hidden pb-12 md:pb-16">
          <div className="rfm-overlay" />
          <div className="rfm-marquee">
            <div className="rfm-initial-child-container">
              {resolvedMarqueePhrases.map((phrase, idx) => (
                <div key={`m1-${idx}`} className="rfm-child">
                  <p className="text-[64px] sm:text-[110px] md:text-[160px] lg:text-[200px] font-semibold leading-[110%] text-[#6b6b6b] whitespace-nowrap m-0">
                    {phrase}
                  </p>
                </div>
              ))}
            </div>
          </div>
          <div className="rfm-marquee">
            {resolvedMarqueePhrases.map((phrase, idx) => (
              <div key={`m2-${idx}`} className="rfm-child">
                <p className="text-[64px] sm:text-[110px] md:text-[160px] lg:text-[200px] font-semibold leading-[110%] text-[#6b6b6b] whitespace-nowrap m-0">
                  {phrase}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tim Pengembang Modal */}
      <AnimatePresence>
        {devModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDevModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E2A21]/45 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="group w-full max-w-2xl rounded-3xl bg-[#FAF8F3]/95 backdrop-blur-2xl border border-[#C9A45A]/30 p-6 md:p-8 text-[#164234] shadow-lg relative overflow-hidden"
            >
              <CardCornerPattern
                index={0}
                position="top-right"
                sizeClassName="w-44 h-44 sm:w-52 sm:h-52"
                opacityClassName="opacity-[0.16] group-hover:opacity-[0.24]"
              />

              <button
                type="button"
                onClick={() => setDevModalOpen(false)}
                aria-label="Tutup daftar tim pengembang"
                className="absolute top-5 right-5 z-20 w-8 h-8 rounded-full bg-[rgba(22,66,52,0.08)] hover:bg-[rgba(22,66,52,0.15)] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Icon icon="mdi:close" className="w-4 h-4 text-[#164234]" />
              </button>

              <div className="relative z-10">
                <span className="text-xs text-[#785819]">
                  Pusat Pengembangan Bisnis · UIN Salatiga
                </span>
                <h3 className="text-2xl font-normal tracking-tight mt-1 mb-2 pr-8">
                  {resolvedDevelopersLabel}
                </h3>
                <p className="text-sm text-[#3E544B] leading-relaxed mb-5">
                  {resolvedDevelopersSubtitle}
                </p>

                {resolvedDevelopers.length > 0 ? (
                  <div className="flex flex-col gap-3 max-h-[54vh] overflow-y-auto pr-1 mb-6">
                    {resolvedDevelopers.map((member, index) => (
                      <div
                        key={member.id || `dev-${index}`}
                        className="p-4 rounded-2xl bg-white/85 border border-[#C9A45A]/25 flex flex-col gap-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-7 h-7 rounded-full bg-[#164234] text-[#F4D993] text-xs font-medium flex items-center justify-center shrink-0">
                              {index + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="text-[11px] uppercase tracking-wider text-[#8F6D26]">
                                Nama
                              </div>
                              <h4 className="text-sm sm:text-base font-medium text-[#164234] leading-snug break-words">
                                {member.nama || '-'}
                              </h4>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#C9A45A]/15 text-xs">
                          <div>
                            <span className="block text-[11px] text-[#785819]">Divisi</span>
                            <span className="text-[#164234] font-medium">
                              {member.divisi || '-'}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[11px] text-[#785819]">Prodi</span>
                            <span className="text-[#3E544B]">
                              {member.prodi || '-'}
                            </span>
                          </div>
                          <div>
                            <span className="block text-[11px] text-[#785819]">Fakultas</span>
                            <span className="text-[#3E544B]">
                              {member.fakultas || '-'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-6 rounded-2xl bg-white/75 border border-[#C9A45A]/25 text-center text-sm text-[#3E544B] mb-6">
                    Belum ada data anggota tim pengembang yang ditambahkan.
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setDevModalOpen(false)}
                  className="w-full py-2.5 rounded-full bg-[#164234] hover:bg-[#1E5644] text-[#F6F3EC] border border-[#C9A45A]/40 text-sm font-normal transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Contact Modal for dynamic modal_contact header/footer nav items */}
      <AnimatePresence>
        {contactModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setContactModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E2A21]/45 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-[#FAF8F3]/95 backdrop-blur-2xl border border-[#C9A45A]/30 p-6 md:p-8 text-[#164234] shadow-lg relative"
            >
              <button
                type="button"
                onClick={() => setContactModalOpen(false)}
                aria-label="Tutup kontak"
                className="absolute top-5 right-5 w-8 h-8 rounded-full bg-[rgba(22,66,52,0.08)] hover:bg-[rgba(22,66,52,0.15)] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Icon icon="mdi:close" className="w-4 h-4 text-[#164234]" />
              </button>

              <span className="text-xs text-[#785819]">Pusat Pengembangan Bisnis</span>
              <h3 className="text-2xl font-normal tracking-tight mt-1 mb-2">
                Hubungi P2B UIN Salatiga
              </h3>
              <p className="text-sm text-[#3E544B] leading-relaxed mb-5">
                Silakan hubungi layanan resmi kami untuk informasi sewa aset, kemitraan, maupun program layanan P2B.
              </p>

              <div className="flex flex-col gap-2.5 text-sm mb-6">
                <a
                  href={resolvedPhoneHref}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-white/80 border border-[#C9A45A]/25 hover:border-[#164234]/40 transition-colors"
                >
                  <Icon icon="mdi:phone-outline" className="w-4 h-4 text-[#8F6D26] shrink-0" />
                  <span>{resolvedPhone}</span>
                </a>
                <a
                  href={resolvedWhatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 p-3 rounded-2xl bg-white/80 border border-[#C9A45A]/25 hover:border-[#164234]/40 transition-colors"
                >
                  <Icon icon="mdi:whatsapp" className="w-4 h-4 text-[#164234] shrink-0" />
                  <span>WhatsApp · {resolvedWhatsapp}</span>
                </a>
                <a
                  href={`mailto:${resolvedEmail}`}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-white/80 border border-[#C9A45A]/25 hover:border-[#164234]/40 transition-colors"
                >
                  <Icon icon="mdi:email-outline" className="w-4 h-4 text-[#8F6D26] shrink-0" />
                  <span>{resolvedEmail}</span>
                </a>
                <div className="flex items-start gap-3 p-3 rounded-2xl bg-white/60 border border-[#C9A45A]/20 text-xs text-[#3E544B]">
                  <Icon icon="mdi:map-marker-outline" className="w-4 h-4 text-[#8F6D26] shrink-0 mt-0.5" />
                  <span>{resolvedAddress}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setContactModalOpen(false)}
                className="w-full py-2.5 rounded-full bg-[#164234] hover:bg-[#1E5644] text-[#F6F3EC] border border-[#C9A45A]/40 text-sm font-normal transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </footer>
  );
}
