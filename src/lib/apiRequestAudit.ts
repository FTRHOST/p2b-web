import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../db/pool.ts';
import { extractClientIpFromHeaders, normalizeIpAddress } from './loginAudit.ts';

export type ApiRequestOutcome = 'success' | 'failed';
export type ApiClearScope = 'all' | 'older_than_7d' | 'older_than_30d' | 'failed_only';

export interface ApiRequestLogEntry {
  id: number;
  method: string;
  path: string;
  queryString: string;
  statusCode: number;
  outcome: ApiRequestOutcome;
  durationMs: number;
  ipAddress: string;
  userAgent: string;
  userId: string | null;
  username: string | null;
  isSuspicious: boolean;
  suspicionReason: string;
  createdAt: string;
}

export interface ApiSuspiciousIpSummary {
  ipAddress: string;
  totalRequests: number;
  failedCount: number;
  suspiciousCount: number;
  lastRequestAt: string;
}

export interface ApiEndpointStat {
  method: string;
  path: string;
  totalCount: number;
  successCount: number;
  failedCount: number;
  avgDurationMs: number;
  lastStatusCode: number;
  lastSeenAt: string;
  prevCount?: number;
  trendPercent?: number | null;
  sharePercent?: number;
}

export interface ApiHourlyTrendPoint {
  hourIso: string;
  hourLabel: string;
  totalCount: number;
  successCount: number;
  failedCount: number;
  suspiciousCount: number;
}

export interface ApiRequestSummary {
  totalAllTime: number;
  total24h: number;
  prev24hTotal: number;
  trendDeltaPercent: number | null;
  success24h: number;
  failed24h: number;
  clientError24h: number;
  serverError24h: number;
  rateLimited24h: number;
  unauthorized24h: number;
  suspicious24h: number;
  successRate24h: number;
  avgDurationMs24h: number;
  suspiciousIps: ApiSuspiciousIpSummary[];
  topFailedEndpoints: ApiEndpointStat[];
  topEndpoints: ApiEndpointStat[];
  topEndpoints7d: ApiEndpointStat[];
  hourlyTrend24h: ApiHourlyTrendPoint[];
}

export interface LogApiRequestInput {
  method: string;
  path: string;
  queryString?: string;
  statusCode: number;
  durationMs?: number;
  userId?: string | null;
  username?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  req?: { headers?: unknown; socket?: { remoteAddress?: string } } | null;
}

let apiTableEnsured = false;
let ensureApiTablePromise: Promise<void> | null = null;

const SENSITIVE_QUERY_KEYS = new Set([
  'token',
  'password',
  'pass',
  'secret',
  'code',
  'auth',
  'session',
  'key',
  'apikey',
  'api_key',
]);

export function sanitizeApiQueryString(rawQuery?: string): string {
  const trimmed = String(rawQuery || '').trim();
  if (!trimmed) return '';
  try {
    const params = new URLSearchParams(trimmed);
    const cleaned = new URLSearchParams();
    for (const [k, v] of params.entries()) {
      const lower = k.toLowerCase();
      if (SENSITIVE_QUERY_KEYS.has(lower)) {
        cleaned.append(k, '[REDACTED]');
      } else {
        cleaned.append(k, v.slice(0, 120));
      }
    }
    return cleaned.toString().slice(0, 255);
  } catch {
    return trimmed.slice(0, 255);
  }
}

export function detectSuspiciousApiRequest(input: {
  method: string;
  path: string;
  queryString: string;
  statusCode: number;
  userAgent: string;
}): { isSuspicious: boolean; reason: string } {
  const combinedTarget = `${input.path} ${input.queryString}`.toLowerCase();
  const uaLower = input.userAgent.toLowerCase();
  const reasons: string[] = [];

  if (
    /(\.\.\/|\.\.\\|%2e%2e|%252e)/i.test(combinedTarget) ||
    /(\/etc\/passwd|\/proc\/self|wp-login|wp-admin|xmlrpc\.php|phpmyadmin|adminer|\.env|\.git\/)/i.test(
      combinedTarget
    )
  ) {
    reasons.push('Indikasi pemindaian path sensitif atau path traversal');
  }

  if (
    /(union\s+select|sleep\s*\(|benchmark\s*\(|information_schema|'\s*or\s+1\s*=\s*1|<\s*script|javascript:|onerror\s*=|onload\s*=)/i.test(
      combinedTarget
    )
  ) {
    reasons.push('Pola payload injeksi (SQLi/XSS) terdeteksi pada URL');
  }

  if (
    /(sqlmap|nikto|nmap|masscan|dirbuster|gobuster|wpscan|nuclei|hydra|acunetix)/i.test(
      uaLower
    )
  ) {
    reasons.push('User-Agent alat pemindai keamanan otomatis');
  }

  if (input.statusCode === 429) {
    reasons.push('Melebihi batas rate limiter (429)');
  } else if (input.statusCode === 401 || input.statusCode === 403) {
    reasons.push(`Akses ditolak / tanpa otorisasi (${input.statusCode})`);
  } else if (input.statusCode >= 500) {
    reasons.push(`Kesalahan server internal (${input.statusCode})`);
  }

  if (
    input.statusCode === 404 &&
    input.method.toUpperCase() !== 'GET'
  ) {
    reasons.push(`Permintaan ${input.method.toUpperCase()} ke endpoint tidak dikenal (404)`);
  }

  return {
    isSuspicious: reasons.length > 0,
    reason: reasons.join('; ').slice(0, 255),
  };
}

export async function ensureApiRequestLogsTable(): Promise<void> {
  if (apiTableEnsured) return;
  if (ensureApiTablePromise) {
    return ensureApiTablePromise;
  }

  ensureApiTablePromise = (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS cms_api_request_logs (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        method VARCHAR(12) NOT NULL,
        path VARCHAR(255) NOT NULL,
        query_string VARCHAR(255) NOT NULL DEFAULT '',
        status_code INT NOT NULL,
        outcome ENUM('success', 'failed') NOT NULL,
        duration_ms INT NOT NULL DEFAULT 0,
        ip_address VARCHAR(64) NOT NULL DEFAULT 'unknown',
        user_agent VARCHAR(255) NOT NULL DEFAULT '',
        user_id VARCHAR(64) NULL,
        username VARCHAR(120) NULL,
        is_suspicious TINYINT(1) NOT NULL DEFAULT 0,
        suspicion_reason VARCHAR(255) NOT NULL DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_api_req_created_at (created_at),
        INDEX idx_api_req_outcome_created (outcome, created_at),
        INDEX idx_api_req_status_created (status_code, created_at),
        INDEX idx_api_req_ip_created (ip_address, created_at),
        INDEX idx_api_req_suspicious_created (is_suspicious, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    apiTableEnsured = true;
  })()
    .catch((err) => {
      apiTableEnsured = false;
      throw err;
    })
    .finally(() => {
      ensureApiTablePromise = null;
    });

  return ensureApiTablePromise;
}

export async function logApiRequest(input: LogApiRequestInput): Promise<void> {
  const method = String(input.method || 'GET').trim().toUpperCase().slice(0, 12) || 'GET';
  const reqPath = String(input.path || '/api').trim().slice(0, 255) || '/api';
  const queryString = sanitizeApiQueryString(input.queryString);
  const statusCode = Number.isFinite(Number(input.statusCode))
    ? Math.max(100, Math.min(599, Math.trunc(Number(input.statusCode))))
    : 200;
  const outcome: ApiRequestOutcome = statusCode >= 400 ? 'failed' : 'success';
  const durationMs = Number.isFinite(Number(input.durationMs))
    ? Math.max(0, Math.min(600000, Math.trunc(Number(input.durationMs))))
    : 0;

  const ipAddress = input.ipAddress
    ? normalizeIpAddress(input.ipAddress)
    : extractClientIpFromHeaders(
        input.req?.headers as Parameters<typeof extractClientIpFromHeaders>[0],
        input.req?.socket?.remoteAddress
      );

  let rawUa = String(input.userAgent || '');
  if (!rawUa && input.req?.headers) {
    const hdrs = input.req.headers as {
      get?: (name: string) => string | null;
      [key: string]: string | string[] | ((name: string) => string | null) | undefined;
    };
    if (typeof hdrs.get === 'function') {
      rawUa = String(hdrs.get('user-agent') || '');
    } else {
      const uaVal = hdrs['user-agent'];
      rawUa = Array.isArray(uaVal) ? String(uaVal[0] || '') : String(uaVal || '');
    }
  }
  const userAgent = rawUa.trim().slice(0, 255);
  const userId = input.userId ? String(input.userId).trim().slice(0, 64) : null;
  const username = input.username ? String(input.username).trim().slice(0, 120) : null;

  const suspicion = detectSuspiciousApiRequest({
    method,
    path: reqPath,
    queryString,
    statusCode,
    userAgent,
  });

  try {
    await ensureApiRequestLogsTable();
    await pool.query(
      `INSERT INTO cms_api_request_logs
        (method, path, query_string, status_code, outcome, duration_ms, ip_address, user_agent, user_id, username, is_suspicious, suspicion_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        method,
        reqPath,
        queryString,
        statusCode,
        outcome,
        durationMs,
        ipAddress,
        userAgent,
        userId,
        username,
        suspicion.isSuspicious ? 1 : 0,
        suspicion.reason,
      ]
    );
  } catch (err) {
    console.warn(
      '[P2B API Audit] Gagal mencatat log permintaan API:',
      err instanceof Error ? err.message : String(err)
    );
  }
}

function buildApiFilterWhere(options?: {
  outcome?: 'all' | 'success' | 'failed';
  statusGroup?: 'all' | '2xx' | '4xx' | '5xx';
  suspiciousOnly?: boolean;
  method?: string;
  search?: string;
}): { whereSql: string; params: Array<string | number> } {
  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (options?.outcome === 'success' || options?.outcome === 'failed') {
    whereClauses.push('outcome = ?');
    params.push(options.outcome);
  }

  if (options?.statusGroup === '2xx') {
    whereClauses.push('status_code >= 200 AND status_code < 400');
  } else if (options?.statusGroup === '4xx') {
    whereClauses.push('status_code >= 400 AND status_code < 500');
  } else if (options?.statusGroup === '5xx') {
    whereClauses.push('status_code >= 500');
  }

  if (options?.suspiciousOnly) {
    whereClauses.push('is_suspicious = 1');
  }

  const methodFilter = String(options?.method || 'all').trim().toUpperCase();
  if (methodFilter && methodFilter !== 'ALL') {
    whereClauses.push('method = ?');
    params.push(methodFilter.slice(0, 12));
  }

  const search = String(options?.search || '').trim().slice(0, 100);
  if (search) {
    const likePattern = `%${search}%`;
    whereClauses.push(
      '(path LIKE ? OR ip_address LIKE ? OR COALESCE(username, "") LIKE ? OR suspicion_reason LIKE ? OR CAST(status_code AS CHAR) LIKE ?)'
    );
    params.push(likePattern, likePattern, likePattern, likePattern, likePattern);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  return { whereSql, params };
}

function mapApiLogRow(row: RowDataPacket): ApiRequestLogEntry {
  return {
    id: Number(row.id),
    method: String(row.method || 'GET'),
    path: String(row.path || '/api'),
    queryString: String(row.query_string || ''),
    statusCode: Number(row.status_code || 200),
    outcome: row.outcome === 'failed' ? 'failed' : 'success',
    durationMs: Number(row.duration_ms || 0),
    ipAddress: String(row.ip_address || 'unknown'),
    userAgent: String(row.user_agent || ''),
    userId: row.user_id ? String(row.user_id) : null,
    username: row.username ? String(row.username) : null,
    isSuspicious: Boolean(row.is_suspicious),
    suspicionReason: String(row.suspicion_reason || ''),
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : row.created_at
          ? new Date(String(row.created_at)).toISOString()
          : new Date().toISOString(),
  };
}

export async function fetchApiRequestSummary(): Promise<ApiRequestSummary> {
  await ensureApiRequestLogsTable();

  const [allCountRows] = await pool.query<RowDataPacket[]>(
    'SELECT COUNT(*) AS total_all FROM cms_api_request_logs'
  );

  const [summaryRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       COUNT(*) AS total_24h,
       SUM(CASE WHEN outcome = 'success' THEN 1 ELSE 0 END) AS success_24h,
       SUM(CASE WHEN outcome = 'failed' THEN 1 ELSE 0 END) AS failed_24h,
       SUM(CASE WHEN status_code >= 400 AND status_code < 500 THEN 1 ELSE 0 END) AS client_error_24h,
       SUM(CASE WHEN status_code >= 500 THEN 1 ELSE 0 END) AS server_error_24h,
       SUM(CASE WHEN status_code = 429 THEN 1 ELSE 0 END) AS rate_limited_24h,
       SUM(CASE WHEN status_code IN (401, 403) THEN 1 ELSE 0 END) AS unauthorized_24h,
       SUM(CASE WHEN is_suspicious = 1 THEN 1 ELSE 0 END) AS suspicious_24h,
       AVG(duration_ms) AS avg_duration_ms
     FROM cms_api_request_logs
     WHERE created_at >= (NOW() - INTERVAL 24 HOUR)`
  );

  const [suspiciousIpRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       ip_address,
       COUNT(*) AS total_requests,
       SUM(CASE WHEN outcome = 'failed' THEN 1 ELSE 0 END) AS failed_count,
       SUM(CASE WHEN is_suspicious = 1 THEN 1 ELSE 0 END) AS suspicious_count,
       MAX(created_at) AS last_request_at
     FROM cms_api_request_logs
     WHERE created_at >= (NOW() - INTERVAL 24 HOUR)
       AND ip_address != ''
       AND ip_address != 'unknown'
     GROUP BY ip_address
     HAVING SUM(CASE WHEN is_suspicious = 1 THEN 1 ELSE 0 END) >= 1
        OR SUM(CASE WHEN outcome = 'failed' THEN 1 ELSE 0 END) >= 5
     ORDER BY suspicious_count DESC, failed_count DESC, last_request_at DESC
     LIMIT 10`
  );

  const [topFailedRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       method,
       path,
       COUNT(*) AS total_count,
       SUM(CASE WHEN outcome = 'success' THEN 1 ELSE 0 END) AS success_count,
       SUM(CASE WHEN outcome = 'failed' THEN 1 ELSE 0 END) AS failed_count,
       AVG(duration_ms) AS avg_duration_ms,
       MAX(status_code) AS last_status_code,
       MAX(created_at) AS last_seen_at
     FROM cms_api_request_logs
     WHERE created_at >= (NOW() - INTERVAL 24 HOUR)
       AND outcome = 'failed'
     GROUP BY method, path
     ORDER BY failed_count DESC, last_seen_at DESC
     LIMIT 8`
  );

  const [topEndpointRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       method,
       path,
       COUNT(*) AS total_count,
       SUM(CASE WHEN outcome = 'success' THEN 1 ELSE 0 END) AS success_count,
       SUM(CASE WHEN outcome = 'failed' THEN 1 ELSE 0 END) AS failed_count,
       AVG(duration_ms) AS avg_duration_ms,
       MAX(status_code) AS last_status_code,
       MAX(created_at) AS last_seen_at
     FROM cms_api_request_logs
     WHERE created_at >= (NOW() - INTERVAL 24 HOUR)
     GROUP BY method, path
     ORDER BY total_count DESC, last_seen_at DESC
     LIMIT 10`
  );

  const [prev24hSummaryRows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS prev_total
     FROM cms_api_request_logs
     WHERE created_at >= (NOW() - INTERVAL 48 HOUR)
       AND created_at < (NOW() - INTERVAL 24 HOUR)`
  );

  const [prevEndpointRows] = await pool.query<RowDataPacket[]>(
    `SELECT method, path, COUNT(*) AS prev_count
     FROM cms_api_request_logs
     WHERE created_at >= (NOW() - INTERVAL 48 HOUR)
       AND created_at < (NOW() - INTERVAL 24 HOUR)
     GROUP BY method, path`
  );

  const [topEndpoint7dRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       method,
       path,
       COUNT(*) AS total_count,
       SUM(CASE WHEN outcome = 'success' THEN 1 ELSE 0 END) AS success_count,
       SUM(CASE WHEN outcome = 'failed' THEN 1 ELSE 0 END) AS failed_count,
       AVG(duration_ms) AS avg_duration_ms,
       MAX(status_code) AS last_status_code,
       MAX(created_at) AS last_seen_at
     FROM cms_api_request_logs
     WHERE created_at >= (NOW() - INTERVAL 7 DAY)
     GROUP BY method, path
     ORDER BY total_count DESC, last_seen_at DESC
     LIMIT 10`
  );

  const [total7dRows] = await pool.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total_7d
     FROM cms_api_request_logs
     WHERE created_at >= (NOW() - INTERVAL 7 DAY)`
  );

  const [hourlyRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       FLOOR(UNIX_TIMESTAMP(created_at) / 3600) * 3600 AS hour_epoch,
       COUNT(*) AS total_count,
       SUM(CASE WHEN outcome = 'success' THEN 1 ELSE 0 END) AS success_count,
       SUM(CASE WHEN outcome = 'failed' THEN 1 ELSE 0 END) AS failed_count,
       SUM(CASE WHEN is_suspicious = 1 THEN 1 ELSE 0 END) AS suspicious_count
     FROM cms_api_request_logs
     WHERE created_at >= (NOW() - INTERVAL 23 HOUR)
     GROUP BY hour_epoch
     ORDER BY hour_epoch ASC`
  );

  const s = summaryRows[0] || {};
  const total24h = Number(s.total_24h || 0);
  const prev24hTotal = Number(prev24hSummaryRows[0]?.prev_total || 0);
  const trendDeltaPercent =
    prev24hTotal > 0
      ? Math.round(((total24h - prev24hTotal) / prev24hTotal) * 1000) / 10
      : total24h > 0
        ? null
        : 0;
  const success24h = Number(s.success_24h || 0);
  const failed24h = Number(s.failed_24h || 0);
  const successRate24h =
    total24h > 0 ? Math.round((success24h / total24h) * 1000) / 10 : 100;
  const total7d = Number(total7dRows[0]?.total_7d || 0);

  const prevCountMap = new Map<string, number>();
  for (const r of prevEndpointRows) {
    prevCountMap.set(
      `${String(r.method || 'GET')}:${String(r.path || '/api')}`,
      Number(r.prev_count || 0)
    );
  }

  const mapEndpointRow = (
    r: RowDataPacket,
    windowTotal: number,
    includePrevTrend: boolean
  ): ApiEndpointStat => {
    const method = String(r.method || 'GET');
    const epPath = String(r.path || '/api');
    const totalCount = Number(r.total_count || 0);
    const prevCount = includePrevTrend ? prevCountMap.get(`${method}:${epPath}`) || 0 : undefined;
    const trendPercent =
      includePrevTrend && prevCount !== undefined
        ? prevCount > 0
          ? Math.round(((totalCount - prevCount) / prevCount) * 1000) / 10
          : null
        : undefined;
    const sharePercent =
      windowTotal > 0 ? Math.round((totalCount / windowTotal) * 1000) / 10 : 0;

    return {
      method,
      path: epPath,
      totalCount,
      successCount: Number(r.success_count || 0),
      failedCount: Number(r.failed_count || 0),
      avgDurationMs: Math.round(Number(r.avg_duration_ms || 0)),
      lastStatusCode: Number(r.last_status_code || 0),
      lastSeenAt: r.last_seen_at
        ? new Date(String(r.last_seen_at)).toISOString()
        : new Date().toISOString(),
      prevCount,
      trendPercent,
      sharePercent,
    };
  };

  // Build continuous 24-hour timeline buckets ending at current hour using epoch seconds
  const hourlyBucketMap = new Map<
    number,
    { totalCount: number; successCount: number; failedCount: number; suspiciousCount: number }
  >();
  for (const hr of hourlyRows) {
    const epochSec = Number(hr.hour_epoch || 0);
    if (Number.isFinite(epochSec) && epochSec > 0) {
      hourlyBucketMap.set(epochSec, {
        totalCount: Number(hr.total_count || 0),
        successCount: Number(hr.success_count || 0),
        failedCount: Number(hr.failed_count || 0),
        suspiciousCount: Number(hr.suspicious_count || 0),
      });
    }
  }

  const currentHourEpochSec = Math.floor(Date.now() / 3600000) * 3600;
  const hourlyTrend24h: ApiHourlyTrendPoint[] = [];
  for (let offset = 23; offset >= 0; offset--) {
    const slotEpochSec = currentHourEpochSec - offset * 3600;
    const slot = new Date(slotEpochSec * 1000);
    const stats = hourlyBucketMap.get(slotEpochSec) || {
      totalCount: 0,
      successCount: 0,
      failedCount: 0,
      suspiciousCount: 0,
    };
    const wibHourLabel = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(slot);
    hourlyTrend24h.push({
      hourIso: slot.toISOString(),
      hourLabel: wibHourLabel,
      ...stats,
    });
  }

  return {
    totalAllTime: Number(allCountRows[0]?.total_all || 0),
    total24h,
    prev24hTotal,
    trendDeltaPercent,
    success24h,
    failed24h,
    clientError24h: Number(s.client_error_24h || 0),
    serverError24h: Number(s.server_error_24h || 0),
    rateLimited24h: Number(s.rate_limited_24h || 0),
    unauthorized24h: Number(s.unauthorized_24h || 0),
    suspicious24h: Number(s.suspicious_24h || 0),
    successRate24h,
    avgDurationMs24h: Math.round(Number(s.avg_duration_ms || 0)),
    suspiciousIps: suspiciousIpRows.map((row) => ({
      ipAddress: String(row.ip_address || 'unknown'),
      totalRequests: Number(row.total_requests || 0),
      failedCount: Number(row.failed_count || 0),
      suspiciousCount: Number(row.suspicious_count || 0),
      lastRequestAt: row.last_request_at
        ? new Date(String(row.last_request_at)).toISOString()
        : new Date().toISOString(),
    })),
    topFailedEndpoints: topFailedRows.map((r) => mapEndpointRow(r, failed24h, false)),
    topEndpoints: topEndpointRows.map((r) => mapEndpointRow(r, total24h, true)),
    topEndpoints7d: topEndpoint7dRows.map((r) => mapEndpointRow(r, total7d, false)),
    hourlyTrend24h,
  };
}

export async function fetchApiRequestLogs(options?: {
  outcome?: 'all' | 'success' | 'failed';
  statusGroup?: 'all' | '2xx' | '4xx' | '5xx';
  suspiciousOnly?: boolean;
  method?: string;
  search?: string;
  limit?: number;
}): Promise<{ logs: ApiRequestLogEntry[]; summary: ApiRequestSummary }> {
  await ensureApiRequestLogsTable();

  const limitRaw = Number(options?.limit || 150);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(10, Math.min(300, Math.trunc(limitRaw)))
    : 150;

  const { whereSql, params } = buildApiFilterWhere(options);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, method, path, query_string, status_code, outcome, duration_ms, ip_address, user_agent, user_id, username, is_suspicious, suspicion_reason, created_at
     FROM cms_api_request_logs
     ${whereSql}
     ORDER BY created_at DESC, id DESC
     LIMIT ?`,
    [...params, limit]
  );

  const summary = await fetchApiRequestSummary();
  return {
    logs: rows.map(mapApiLogRow),
    summary,
  };
}

export async function fetchApiRequestLogsForExport(options?: {
  outcome?: 'all' | 'success' | 'failed';
  statusGroup?: 'all' | '2xx' | '4xx' | '5xx';
  suspiciousOnly?: boolean;
  method?: string;
  search?: string;
  limit?: number;
}): Promise<ApiRequestLogEntry[]> {
  await ensureApiRequestLogsTable();
  const limitRaw = Number(options?.limit || 5000);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(1, Math.min(10000, Math.trunc(limitRaw)))
    : 5000;
  const { whereSql, params } = buildApiFilterWhere(options);
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, method, path, query_string, status_code, outcome, duration_ms, ip_address, user_agent, user_id, username, is_suspicious, suspicion_reason, created_at
     FROM cms_api_request_logs
     ${whereSql}
     ORDER BY created_at DESC, id DESC
     LIMIT ?`,
    [...params, limit]
  );
  return rows.map(mapApiLogRow);
}

export async function clearApiRequestLogs(
  scope: ApiClearScope = 'all'
): Promise<{ deletedCount: number }> {
  await ensureApiRequestLogsTable();
  let sql = 'DELETE FROM cms_api_request_logs WHERE id > 0';
  if (scope === 'older_than_7d') {
    sql = 'DELETE FROM cms_api_request_logs WHERE id > 0 AND created_at < (NOW() - INTERVAL 7 DAY)';
  } else if (scope === 'older_than_30d') {
    sql = 'DELETE FROM cms_api_request_logs WHERE id > 0 AND created_at < (NOW() - INTERVAL 30 DAY)';
  } else if (scope === 'failed_only') {
    sql = "DELETE FROM cms_api_request_logs WHERE id > 0 AND outcome = 'failed'";
  }
  const [result] = await pool.query<{ affectedRows?: number } & RowDataPacket[]>(sql);
  const deletedCount = Number((result as { affectedRows?: number }).affectedRows || 0);
  return { deletedCount };
}

export function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const cleaned = raw.replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(cleaned) ? `'${cleaned}` : cleaned;
  if (/[",]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildCsvDocument(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','));
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
}
