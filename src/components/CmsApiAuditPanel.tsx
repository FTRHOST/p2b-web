import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { Download, RefreshCw, ShieldAlert, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { ApiEndpointStat, ApiRequestLogItem, ApiRequestSummary } from '../types/cms';

interface CmsApiAuditPanelProps {
  token: string;
  onNotify: (msg: string) => void;
  initialSearch?: string;
  onSummaryUpdated?: (summary: ApiRequestSummary) => void;
}

type ClearScope = 'all' | 'older_than_7d' | 'older_than_30d' | 'failed_only';

const CLEAR_SCOPE_LABELS: Record<ClearScope, string> = {
  all: 'Semua Log API',
  older_than_7d: 'Log > 7 Hari',
  older_than_30d: 'Log > 30 Hari',
  failed_only: 'Hanya Request Gagal',
};

interface ApiTrendAndTopEndpointsProps {
  summary: ApiRequestSummary;
  maxEndpoints?: number;
  onSelectEndpoint?: (ep: ApiEndpointStat) => void;
}

export function ApiTrendAndTopEndpoints({
  summary,
  maxEndpoints = 8,
  onSelectEndpoint,
}: ApiTrendAndTopEndpointsProps) {
  const [endpointWindow, setEndpointWindow] = useState<'24h' | '7d'>('24h');
  const hourlyPoints = Array.isArray(summary.hourlyTrend24h) ? summary.hourlyTrend24h : [];
  const maxHourlyTotal = Math.max(1, ...hourlyPoints.map((p) => p.totalCount));

  const endpointList =
    endpointWindow === '7d'
      ? (summary.topEndpoints7d || []).slice(0, maxEndpoints)
      : (summary.topEndpoints || []).slice(0, maxEndpoints);

  const delta = summary.trendDeltaPercent;
  const deltaBadge =
    delta === null
      ? { text: 'Baru aktif', cls: 'bg-[#164234]/10 text-[#164234]' }
      : delta > 0
        ? { text: `+${delta}% vs 24j lalu`, cls: 'bg-[#164234]/10 text-[#164234]' }
        : delta < 0
          ? { text: `${delta}% vs 24j lalu`, cls: 'bg-[#8F6D26]/12 text-[#8F6D26]' }
          : { text: 'Stabil vs 24j lalu', cls: 'bg-[#3E544B]/10 text-[#3E544B]' };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* 24-Hour Hourly Trend Bar Chart */}
      <div className="xl:col-span-5 rounded-2xl bg-[#FAF8F3]/85 border border-[#C9A45A]/25 p-4 sm:p-5 flex flex-col justify-between gap-4">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] uppercase tracking-wider text-[#8F6D26]">
              Tren Trafik Website (24 Jam)
            </span>
            <h3 className="text-sm sm:text-base font-medium text-[#164234]">
              Volume Permintaan Per Jam (WIB)
            </h3>
          </div>
          <span className={`px-2.5 py-1 rounded-full text-[11px] font-medium ${deltaBadge.cls}`}>
            {deltaBadge.text}
          </span>
        </div>

        {hourlyPoints.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#3E544B]">
            Belum ada data tren per jam.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="h-36 flex items-end gap-1 pt-2 border-b border-[#C9A45A]/25 pb-1">
              {hourlyPoints.map((pt, idx) => {
                const totalHeightPct = pt.totalCount > 0 ? Math.max(8, Math.round((pt.totalCount / maxHourlyTotal) * 100)) : 3;
                const failHeightPct =
                  pt.totalCount > 0 && pt.failedCount > 0
                    ? Math.max(10, Math.round((pt.failedCount / pt.totalCount) * 100))
                    : 0;
                const successHeightPct = Math.max(0, 100 - failHeightPct);
                return (
                  <div
                    key={pt.hourIso || idx}
                    title={`${pt.hourLabel} WIB · Total: ${pt.totalCount} (${pt.successCount} berhasil, ${pt.failedCount} gagal${pt.suspiciousCount > 0 ? `, ${pt.suspiciousCount} mencurigakan` : ''})`}
                    className="flex-1 h-full flex flex-col justify-end items-center group cursor-default"
                  >
                    <div
                      className="w-full max-w-[14px] rounded-t-sm overflow-hidden flex flex-col justify-end transition-all group-hover:opacity-85"
                      style={{ height: `${totalHeightPct}%` }}
                    >
                      {pt.totalCount === 0 ? (
                        <div className="w-full h-full bg-[#C9A45A]/20" />
                      ) : (
                        <>
                          {failHeightPct > 0 && (
                            <div
                              className="w-full bg-[#9b2c2c]"
                              style={{ height: `${failHeightPct}%` }}
                            />
                          )}
                          {successHeightPct > 0 && (
                            <div
                              className="w-full bg-[#164234]"
                              style={{ height: `${successHeightPct}%` }}
                            />
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[10px] text-[#3E544B] tabular-nums">
              <span>{hourlyPoints[0]?.hourLabel || '00:00'}</span>
              <span>{hourlyPoints[Math.floor(hourlyPoints.length / 2)]?.hourLabel || '12:00'}</span>
              <span>{hourlyPoints[hourlyPoints.length - 1]?.hourLabel || 'Sekarang'}</span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[#3E544B] flex-wrap">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#164234] inline-block" />
                  <span>Berhasil</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#9b2c2c] inline-block" />
                  <span>Gagal</span>
                </span>
              </div>
              <span className="tabular-nums">
                24j lalu: {summary.prev24hTotal.toLocaleString('id-ID')} req
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Top Most-Viewed / Most-Accessed Endpoints Trend */}
      <div className="xl:col-span-7 rounded-2xl bg-[#FAF8F3]/85 border border-[#C9A45A]/25 p-4 sm:p-5 flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] uppercase tracking-wider text-[#8F6D26]">
              Trend Endpoint Website
            </span>
            <h3 className="text-sm sm:text-base font-medium text-[#164234]">
              Top Endpoint yang Paling Sering Dilihat &amp; Diakses
            </h3>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white border border-[#C9A45A]/30">
            <button
              type="button"
              onClick={() => setEndpointWindow('24h')}
              className={`px-3 py-1 rounded-full text-[11px] transition-colors cursor-pointer ${
                endpointWindow === '24h'
                  ? 'bg-[#164234] text-[#F6F3EC]'
                  : 'text-[#3E544B] hover:text-[#164234]'
              }`}
            >
              24 Jam
            </button>
            <button
              type="button"
              onClick={() => setEndpointWindow('7d')}
              className={`px-3 py-1 rounded-full text-[11px] transition-colors cursor-pointer ${
                endpointWindow === '7d'
                  ? 'bg-[#164234] text-[#F6F3EC]'
                  : 'text-[#3E544B] hover:text-[#164234]'
              }`}
            >
              7 Hari
            </button>
          </div>
        </div>

        {endpointList.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#3E544B]">
            Belum ada data akses endpoint pada rentang waktu ini.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {endpointList.map((ep, idx) => {
              const share = Math.min(100, Math.max(2, ep.sharePercent ?? 0));
              return (
                <button
                  key={`${endpointWindow}-${ep.method}-${ep.path}`}
                  type="button"
                  onClick={() => onSelectEndpoint?.(ep)}
                  className="rounded-xl bg-white/85 hover:bg-white border border-[#C9A45A]/20 px-3 py-2.5 flex flex-col gap-1.5 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-[#164234]/10 text-[#164234] text-[10px] font-medium flex items-center justify-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#164234]/10 text-[#164234] font-mono text-[10px] shrink-0">
                        {ep.method}
                      </span>
                      <span className="font-mono text-xs text-[#164234] truncate" title={ep.path}>
                        {ep.path}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {endpointWindow === '24h' && ep.trendPercent !== undefined && (
                        <span
                          className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-medium tabular-nums ${
                            ep.trendPercent === null
                              ? 'bg-[#C9A45A]/20 text-[#8F6D26]'
                              : ep.trendPercent > 0
                                ? 'bg-[#164234]/10 text-[#164234]'
                                : ep.trendPercent < 0
                                  ? 'bg-[#9b2c2c]/10 text-[#9b2c2c]'
                                  : 'bg-[#3E544B]/10 text-[#3E544B]'
                          }`}
                        >
                          {ep.trendPercent === null ? (
                            <span>Baru</span>
                          ) : ep.trendPercent > 0 ? (
                            <>
                              <TrendingUp className="w-3 h-3" />
                              <span>+{ep.trendPercent}%</span>
                            </>
                          ) : ep.trendPercent < 0 ? (
                            <>
                              <TrendingDown className="w-3 h-3" />
                              <span>{ep.trendPercent}%</span>
                            </>
                          ) : (
                            <span>0%</span>
                          )}
                        </span>
                      )}

                      <span className="text-xs font-medium text-[#164234] tabular-nums">
                        {ep.totalCount.toLocaleString('id-ID')}x
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-1.5 rounded-full bg-[#C9A45A]/15 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#164234]"
                        style={{ width: `${share}%` }}
                      />
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-[#3E544B] tabular-nums shrink-0">
                      <span>{ep.sharePercent ?? 0}% trafik</span>
                      <span>·</span>
                      <span>{ep.successCount} OK</span>
                      {ep.failedCount > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-[#9b2c2c]">{ep.failedCount} gagal</span>
                        </>
                      )}
                      <span>·</span>
                      <span>{ep.avgDurationMs}ms</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function CmsApiAuditPanel({
  token,
  onNotify,
  initialSearch = '',
  onSummaryUpdated,
}: CmsApiAuditPanelProps) {
  const [logs, setLogs] = useState<ApiRequestLogItem[]>([]);
  const [summary, setSummary] = useState<ApiRequestSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [outcomeFilter, setOutcomeFilter] = useState<'all' | 'success' | 'failed'>('all');
  const [statusGroupFilter, setStatusGroupFilter] = useState<'all' | '2xx' | '4xx' | '5xx'>('all');
  const [suspiciousOnly, setSuspiciousOnly] = useState(false);
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [search, setSearch] = useState(initialSearch);

  const [exportingFormat, setExportingFormat] = useState<'csv' | 'json' | null>(null);
  const [clearPanelOpen, setClearPanelOpen] = useState(false);
  const [clearScope, setClearScope] = useState<ClearScope>('all');
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (initialSearch) {
      setSearch(initialSearch);
    }
  }, [initialSearch]);

  const buildQueryParams = useCallback(() => {
    const params = new URLSearchParams({
      outcome: outcomeFilter,
      statusGroup: statusGroupFilter,
      method: methodFilter,
      limit: '150',
    });
    if (suspiciousOnly) params.set('suspicious', '1');
    if (search.trim()) params.set('search', search.trim());
    return params;
  }, [methodFilter, outcomeFilter, search, statusGroupFilter, suspiciousOnly]);

  const loadApiLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = buildQueryParams();
      const res = await fetch(`/api/cms/api-logs?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
        cache: 'no-store',
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        logs?: ApiRequestLogItem[];
        summary?: ApiRequestSummary;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.message || 'Gagal memuat log permintaan API website.');
        return;
      }
      setLogs(Array.isArray(data.logs) ? data.logs : []);
      if (data.summary) {
        setSummary(data.summary);
        onSummaryUpdated?.(data.summary);
      }
    } catch {
      setError('Tidak dapat terhubung ke server untuk memuat log API.');
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams, onSummaryUpdated, token]);

  useEffect(() => {
    void loadApiLogs();
  }, [loadApiLogs]);

  const handleExport = async (format: 'csv' | 'json') => {
    setExportingFormat(format);
    setError('');
    try {
      const params = buildQueryParams();
      params.set('format', format);
      const res = await fetch(`/api/cms/api-logs/export?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { message?: string };
        setError(errJson.message || 'Gagal mengekspor data log API.');
        return;
      }
      const disposition = res.headers.get('content-disposition') || '';
      const match = /filename="?([^"]+)"?/i.exec(disposition);
      const fallback = `p2b-api-logs-${new Date().toISOString().slice(0, 10)}.${format}`;
      const filename = match?.[1] || fallback;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      onNotify(`Log permintaan API berhasil diekspor (${filename}).`);
    } catch {
      setError('Gagal mengunduh berkas ekspor log API.');
    } finally {
      setExportingFormat(null);
    }
  };

  const handleClearLogs = async () => {
    setClearing(true);
    setError('');
    try {
      const res = await fetch('/api/cms/api-logs/clear', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({ scope: clearScope }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        deletedCount?: number;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.message || 'Gagal membersihkan log permintaan API.');
        return;
      }
      const deletedCount = Number(data.deletedCount ?? 0);
      setClearPanelOpen(false);
      if (clearScope === 'all') {
        setLogs([]);
      }
      onNotify(
        deletedCount > 0
          ? `${deletedCount} catatan log permintaan API berhasil dibersihkan.`
          : `Tidak ada log API yang cocok dengan cakupan "${CLEAR_SCOPE_LABELS[clearScope]}".`
      );
      await loadApiLogs();
    } catch {
      setError('Tidak dapat terhubung ke server untuk membersihkan log.');
    } finally {
      setClearing(false);
    }
  };

  const total24h = summary?.total24h ?? 0;
  const successPct = summary?.successRate24h ?? 100;
  const failedPct = total24h > 0 ? Math.max(0, Math.round((100 - successPct) * 10) / 10) : 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-[1.5rem] md:rounded-[2.5rem] bg-white/70 backdrop-blur-xl border border-[#C9A45A]/30 p-5 sm:p-8 flex flex-col gap-6">
        {/* Header & Primary Action Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#C9A45A]/20 pb-5">
          <div className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-[0.14em] text-[#8F6D26]">
              Audit Keamanan · Statistik & Log Permintaan API Website
            </span>
            <h2 className="text-2xl font-normal text-[#164234]">
              Pemantauan Lalu Lintas & Audit Permintaan API
            </h2>
            <p className="text-xs sm:text-sm text-[#3E544B]">
              Rangkuman keberhasilan, kegagalan (4xx/5xx), latensi respons, dan deteksi pola permintaan mencurigakan di seluruh endpoint website.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExport('csv')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-[#FAF8F3] text-[#164234] border border-[#C9A45A]/45 text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5 text-[#8F6D26]" />
              <span>{exportingFormat === 'csv' ? 'Mengekspor...' : 'Export CSV'}</span>
            </button>

            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExport('json')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-[#FAF8F3] text-[#164234] border border-[#C9A45A]/45 text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5 text-[#8F6D26]" />
              <span>{exportingFormat === 'json' ? 'Mengekspor...' : 'Export JSON'}</span>
            </button>

            <button
              type="button"
              onClick={() => setClearPanelOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#9b2c2c]/10 hover:bg-[#9b2c2c] text-[#9b2c2c] hover:text-white border border-[#9b2c2c]/25 text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Bersihkan Log</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => void loadApiLogs()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#164234] hover:bg-[#1E5644] disabled:opacity-60 text-[#F6F3EC] text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#F4D993] ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Memuat...' : 'Muat Ulang'}</span>
            </button>
          </div>
        </div>

        {/* Inline Clear Confirmation Panel */}
        {clearPanelOpen && (
          <div className="rounded-2xl bg-[#9b2c2c]/5 border border-[#9b2c2c]/25 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-[#9b2c2c]">
                Bersihkan Log Permintaan API Website
              </span>
              <p className="text-xs text-[#3E544B]">
                Pilih cakupan penghapusan data log API dari database. Tindakan ini akan dicatat di log aktivitas admin.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={clearScope}
                onChange={(e) => setClearScope(e.target.value as ClearScope)}
                className="px-3.5 py-2 rounded-xl bg-white border border-[#9b2c2c]/30 text-xs text-[#164234] focus:outline-none"
              >
                {(Object.keys(CLEAR_SCOPE_LABELS) as ClearScope[]).map((scopeKey) => (
                  <option key={scopeKey} value={scopeKey}>
                    {CLEAR_SCOPE_LABELS[scopeKey]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setClearPanelOpen(false)}
                className="px-3.5 py-2 rounded-full bg-white text-[#3E544B] border border-[#C9A45A]/30 text-xs cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={() => void handleClearLogs()}
                className="px-4 py-2 rounded-full bg-[#9b2c2c] hover:bg-[#7d2020] disabled:opacity-60 text-white text-xs cursor-pointer"
              >
                {clearing ? 'Membersihkan...' : 'Ya, Bersihkan Sekarang'}
              </button>
            </div>
          </div>
        )}

        {/* 24h Statistics Summary Cards */}
        {summary && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="rounded-2xl bg-[#FAF8F3] border border-[#C9A45A]/25 p-4 flex flex-col gap-1">
                <span className="text-[11px] uppercase tracking-wider text-[#3E544B]">
                  Permintaan API (24 Jam)
                </span>
                <span className="text-2xl font-normal tabular-nums text-[#164234]">
                  {summary.total24h.toLocaleString('id-ID')}
                </span>
                <span className="text-[11px] text-[#3E544B]">
                  Rata-rata {summary.avgDurationMs24h} ms · Total tersimpan {summary.totalAllTime.toLocaleString('id-ID')}
                </span>
              </div>

              <div className="rounded-2xl bg-[#FAF8F3] border border-[#C9A45A]/25 p-4 flex flex-col gap-1">
                <span className="text-[11px] uppercase tracking-wider text-[#164234]">
                  Berhasil (2xx / 3xx)
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-normal tabular-nums text-[#164234]">
                    {summary.success24h.toLocaleString('id-ID')}
                  </span>
                  <span className="text-xs font-medium text-[#164234]">
                    ({successPct}%)
                  </span>
                </div>
                <span className="text-[11px] text-[#3E544B]">
                  Respons normal tanpa kegagalan
                </span>
              </div>

              <div className="rounded-2xl bg-[#FAF8F3] border border-[#C9A45A]/25 p-4 flex flex-col gap-1">
                <span className="text-[11px] uppercase tracking-wider text-[#9b2c2c]">
                  Gagal (4xx / 5xx)
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-normal tabular-nums text-[#9b2c2c]">
                    {summary.failed24h.toLocaleString('id-ID')}
                  </span>
                  <span className="text-xs font-medium text-[#9b2c2c]">
                    ({failedPct}%)
                  </span>
                </div>
                <span className="text-[11px] text-[#3E544B]">
                  {summary.clientError24h} error 4xx · {summary.serverError24h} error 5xx
                </span>
              </div>

              <div className="rounded-2xl bg-[#FAF8F3] border border-[#C9A45A]/25 p-4 flex flex-col gap-1">
                <span className="text-[11px] uppercase tracking-wider text-[#8F6D26]">
                  Mencurigakan & Ditolak
                </span>
                <span
                  className={`text-2xl font-normal tabular-nums ${
                    summary.suspicious24h > 0 ? 'text-[#9b2c2c]' : 'text-[#164234]'
                  }`}
                >
                  {summary.suspicious24h.toLocaleString('id-ID')}
                </span>
                <span className="text-[11px] text-[#3E544B]">
                  {summary.unauthorized24h} (401/403) · {summary.rateLimited24h} rate-limit (429)
                </span>
              </div>
            </div>

            {/* Success vs Failure Ratio Bar */}
            <div className="rounded-2xl bg-[#FAF8F3]/90 border border-[#C9A45A]/25 px-4 py-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs text-[#3E544B]">
                <span>Rasio Keberhasilan vs Kegagalan (24 Jam Terakhir)</span>
                <span className="tabular-nums font-medium text-[#164234]">
                  {successPct}% Berhasil · {failedPct}% Gagal
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#9b2c2c]/15 overflow-hidden flex">
                <div
                  className="h-full bg-[#164234] transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, successPct))}%` }}
                />
                {failedPct > 0 && (
                  <div
                    className="h-full bg-[#9b2c2c] transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(0, failedPct))}%` }}
                  />
                )}
              </div>
            </div>

            {/* Suspicious IP Audit Alert */}
            {summary.suspiciousIps.length > 0 && (
              <div className="rounded-2xl bg-[#9b2c2c]/10 border border-[#9b2c2c]/25 p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#9b2c2c]">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>
                      Deteksi IP dengan Aktivitas API Mencurigakan / Kegagalan Berulang (24 Jam)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSuspiciousOnly((prev) => !prev)}
                    className={`px-3 py-1 rounded-full text-[11px] transition-colors cursor-pointer ${
                      suspiciousOnly
                        ? 'bg-[#9b2c2c] text-white'
                        : 'bg-white text-[#9b2c2c] border border-[#9b2c2c]/30'
                    }`}
                  >
                    {suspiciousOnly ? 'Tampilkan Semua Log' : 'Filter Hanya Mencurigakan'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {summary.suspiciousIps.map((item) => (
                    <button
                      key={item.ipAddress}
                      type="button"
                      onClick={() => {
                        setSearch(item.ipAddress);
                        setSuspiciousOnly(false);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white border border-[#9b2c2c]/25 text-xs text-[#9b2c2c] hover:bg-[#FAF8F3] cursor-pointer"
                    >
                      IP {item.ipAddress} · {item.suspiciousCount} mencurigakan / {item.failedCount} gagal ({item.totalRequests} req)
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Hourly Trend & Top Most-Viewed Endpoints */}
            <ApiTrendAndTopEndpoints
              summary={summary}
              maxEndpoints={8}
              onSelectEndpoint={(ep) => {
                setSearch(ep.path);
                setOutcomeFilter('all');
                setSuspiciousOnly(false);
              }}
            />

            {/* Top Failed Endpoints Breakdown */}
            {summary.topFailedEndpoints.length > 0 && (
              <div className="rounded-2xl bg-[#FAF8F3]/80 border border-[#C9A45A]/25 p-4 flex flex-col gap-2.5">
                <span className="text-xs font-medium text-[#9b2c2c] uppercase tracking-wider">
                  Endpoint dengan Kegagalan Tertinggi (4xx/5xx dalam 24 Jam)
                </span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {summary.topFailedEndpoints.slice(0, 6).map((ep) => (
                    <button
                      key={`fail-${ep.method}-${ep.path}`}
                      type="button"
                      onClick={() => {
                        setSearch(ep.path);
                        setOutcomeFilter('failed');
                      }}
                      className="py-2 px-3 rounded-xl bg-white/80 hover:bg-white border border-[#9b2c2c]/15 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-2 py-0.5 rounded-md bg-[#9b2c2c]/12 text-[#9b2c2c] font-mono text-[10px] shrink-0">
                          {ep.method}
                        </span>
                        <span className="text-xs text-[#164234] font-mono truncate">
                          {ep.path}
                        </span>
                      </div>
                      <span className="text-[11px] tabular-nums text-[#9b2c2c] shrink-0">
                        {ep.failedCount}x gagal (HTTP {ep.lastStatusCode})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            {([
              { key: 'all', label: 'Semua' },
              { key: 'success', label: 'Berhasil (2xx/3xx)' },
              { key: 'failed', label: 'Gagal (4xx/5xx)' },
            ] as const).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setOutcomeFilter(opt.key)}
                className={`px-3.5 py-1.5 rounded-full text-xs transition-colors cursor-pointer ${
                  outcomeFilter === opt.key
                    ? 'bg-[#164234] text-[#F6F3EC]'
                    : 'bg-[#FAF8F3] text-[#3E544B] border border-[#C9A45A]/25 hover:border-[#164234]'
                }`}
              >
                {opt.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setSuspiciousOnly((v) => !v)}
              className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs transition-colors cursor-pointer ${
                suspiciousOnly
                  ? 'bg-[#9b2c2c] text-white'
                  : 'bg-[#FAF8F3] text-[#9b2c2c] border border-[#9b2c2c]/25 hover:border-[#9b2c2c]'
              }`}
            >
              <Icon icon="mdi:alert-outline" className="w-3.5 h-3.5" />
              <span>Mencurigakan Saja</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusGroupFilter}
              onChange={(e) =>
                setStatusGroupFilter(e.target.value as 'all' | '2xx' | '4xx' | '5xx')
              }
              className="px-3 py-2 rounded-2xl bg-white border border-[#C9A45A]/30 text-xs text-[#164234] focus:outline-none"
            >
              <option value="all">Semua Kode HTTP</option>
              <option value="2xx">2xx / 3xx (Sukses)</option>
              <option value="4xx">4xx (Klien / Auth)</option>
              <option value="5xx">5xx (Server Error)</option>
            </select>

            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="px-3 py-2 rounded-2xl bg-white border border-[#C9A45A]/30 text-xs text-[#164234] focus:outline-none"
            >
              <option value="ALL">Semua Metode</option>
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="PATCH">PATCH</option>
              <option value="DELETE">DELETE</option>
            </select>

            <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white border border-[#C9A45A]/30 w-full sm:w-64">
              <Icon icon="mdi:magnify" className="w-4 h-4 text-[#8F6D26] shrink-0" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari endpoint, IP, status..."
                className="w-full bg-transparent text-xs text-[#164234] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="px-4 py-3 rounded-2xl bg-[#9b2c2c]/10 border border-[#9b2c2c]/25 text-xs text-[#9b2c2c]">
            {error}
          </div>
        )}

        {/* Log Table */}
        <div className="overflow-x-auto rounded-2xl border border-[#C9A45A]/25 bg-white/85">
          <table className="w-full text-left text-xs sm:text-sm min-w-[820px]">
            <thead className="bg-[#FAF8F3] border-b border-[#C9A45A]/25 text-[#164234] uppercase tracking-wider text-[11px]">
              <tr>
                <th className="p-3 sm:p-4">Waktu (WIB)</th>
                <th className="p-3 sm:p-4">Permintaan API</th>
                <th className="p-3 sm:p-4">Status</th>
                <th className="p-3 sm:p-4">Durasi</th>
                <th className="p-3 sm:p-4">IP & Pengguna</th>
                <th className="p-3 sm:p-4">Audit Keamanan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#C9A45A]/15 text-[#3E544B]">
              {loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-xs text-[#3E544B]">
                    Memuat catatan permintaan API...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-xs text-[#3E544B]">
                    Belum ada catatan permintaan API yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr
                    key={log.id}
                    className={`hover:bg-[#FAF8F3]/70 transition-colors ${
                      log.isSuspicious ? 'bg-[#9b2c2c]/[0.03]' : ''
                    }`}
                  >
                    <td className="p-3 sm:p-4 whitespace-nowrap text-xs text-[#3E544B] tabular-nums">
                      {new Date(log.createdAt).toLocaleString('id-ID', {
                        timeZone: 'Asia/Jakarta',
                        dateStyle: 'medium',
                        timeStyle: 'medium',
                      })}
                    </td>
                    <td className="p-3 sm:p-4 max-w-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-[#164234]/10 text-[#164234] font-mono text-[10px] shrink-0">
                          {log.method}
                        </span>
                        <span className="font-mono text-xs text-[#164234] truncate" title={log.path}>
                          {log.path}
                        </span>
                      </div>
                      {log.queryString && (
                        <div className="font-mono text-[10px] text-[#3E544B] truncate mt-0.5" title={log.queryString}>
                          ?{log.queryString}
                        </div>
                      )}
                    </td>
                    <td className="p-3 sm:p-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium tabular-nums ${
                          log.outcome === 'success'
                            ? 'bg-[#164234]/10 text-[#164234]'
                            : 'bg-[#9b2c2c]/12 text-[#9b2c2c]'
                        }`}
                      >
                        {log.statusCode} · {log.outcome === 'success' ? 'Berhasil' : 'Gagal'}
                      </span>
                    </td>
                    <td className="p-3 sm:p-4 whitespace-nowrap tabular-nums text-xs text-[#3E544B]">
                      {log.durationMs} ms
                    </td>
                    <td className="p-3 sm:p-4 whitespace-nowrap text-xs">
                      <div className="font-mono text-[11px] text-[#164234]">{log.ipAddress}</div>
                      <div className="text-[10px] text-[#3E544B]">
                        {log.username ? `User: ${log.username}` : 'Pengunjung / Publik'}
                      </div>
                    </td>
                    <td className="p-3 sm:p-4 text-xs max-w-[260px]">
                      {log.isSuspicious ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9b2c2c]">
                            <Icon icon="mdi:alert-outline" className="w-3.5 h-3.5 shrink-0" />
                            <span>Mencurigakan</span>
                          </span>
                          <span className="text-[11px] text-[#9b2c2c]/90 truncate" title={log.suspicionReason}>
                            {log.suspicionReason}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#3E544B]">Normal</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
