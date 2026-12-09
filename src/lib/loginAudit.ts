import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../db/pool.ts';

export type LoginAttemptStatus = 'success' | 'failed';

export interface LoginAuditLogEntry {
  id: number;
  identifier: string;
  userId: string | null;
  status: LoginAttemptStatus;
  authMethod: string;
  reason: string;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
}

export interface SuspiciousIpSummary {
  ipAddress: string;
  failedCount: number;
  lastAttemptAt: string;
}

export interface LoginAuditSummary {
  totalAttempts24h: number;
  success24h: number;
  failed24h: number;
  rateLimited24h: number;
  suspiciousIps: SuspiciousIpSummary[];
}

export interface LogLoginAttemptInput {
  identifier?: string | null;
  userId?: string | null;
  status: LoginAttemptStatus;
  authMethod?: string;
  reason?: string;
  ipAddress?: string;
  userAgent?: string;
}

let tableEnsured = false;
let ensureTablePromise: Promise<void> | null = null;

export function normalizeIpAddress(raw?: string | null): string {
  const cleaned = String(raw || '')
    .split(',')[0]
    .trim()
    .replace(/^::ffff:/i, '');
  if (!cleaned) return 'unknown';
  return cleaned.slice(0, 64);
}

type HeaderReadable =
  | Headers
  | Record<string, string | string[] | undefined>
  | undefined
  | null;

function readHeaderValue(headers: HeaderReadable, name: string): string {
  if (!headers) return '';
  if (typeof (headers as Headers).get === 'function') {
    return String((headers as Headers).get(name) || '');
  }
  const record = headers as Record<string, string | string[] | undefined>;
  const val = record[name] ?? record[name.toLowerCase()];
  if (Array.isArray(val)) return String(val[0] || '');
  return String(val || '');
}

export function extractClientIpFromHeaders(
  headers: HeaderReadable,
  fallbackIp?: string | null
): string {
  const candidates = [
    readHeaderValue(headers, 'x-p2b-client-ip'),
    readHeaderValue(headers, 'cf-connecting-ip'),
    readHeaderValue(headers, 'x-forwarded-for'),
    readHeaderValue(headers, 'x-real-ip'),
    String(fallbackIp || ''),
  ];

  for (const candidate of candidates) {
    const normalized = normalizeIpAddress(candidate);
    if (normalized && normalized !== 'unknown') {
      return normalized;
    }
  }
  return 'unknown';
}

export async function ensureLoginLogsTable(): Promise<void> {
  if (tableEnsured) return;
  if (ensureTablePromise) {
    return ensureTablePromise;
  }

  ensureTablePromise = (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS cms_login_logs (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        identifier VARCHAR(191) NOT NULL DEFAULT '',
        user_id VARCHAR(64) NULL,
        status ENUM('success', 'failed') NOT NULL,
        auth_method VARCHAR(32) NOT NULL DEFAULT 'credential',
        reason VARCHAR(255) NOT NULL DEFAULT '',
        ip_address VARCHAR(64) NOT NULL DEFAULT '',
        user_agent VARCHAR(255) NOT NULL DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_login_logs_created_at (created_at),
        INDEX idx_login_logs_status_created (status, created_at),
        INDEX idx_login_logs_ip_created (ip_address, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    tableEnsured = true;
  })()
    .catch((err) => {
      tableEnsured = false;
      throw err;
    })
    .finally(() => {
      ensureTablePromise = null;
    });

  return ensureTablePromise;
}

export async function logLoginAttempt(input: LogLoginAttemptInput): Promise<void> {
  const identifier = String(input.identifier || '(kosong)')
    .trim()
    .toLowerCase()
    .slice(0, 191) || '(kosong)';
  const userId = input.userId ? String(input.userId).trim().slice(0, 64) : null;
  const status: LoginAttemptStatus = input.status === 'success' ? 'success' : 'failed';
  const authMethod = String(input.authMethod || 'credential').trim().slice(0, 32) || 'credential';
  const reason = String(input.reason || '').trim().slice(0, 255);
  const ipAddress = normalizeIpAddress(input.ipAddress);
  const userAgent = String(input.userAgent || '').trim().slice(0, 255);

  try {
    await ensureLoginLogsTable();
    await pool.query(
      `INSERT INTO cms_login_logs
        (identifier, user_id, status, auth_method, reason, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [identifier, userId, status, authMethod, reason, ipAddress, userAgent]
    );
  } catch (err) {
    console.warn(
      '[P2B Login Audit] Gagal mencatat aktivitas login:',
      err instanceof Error ? err.message : String(err)
    );
  }
}

export async function fetchLoginLogs(options?: {
  status?: 'all' | 'success' | 'failed';
  search?: string;
  limit?: number;
}): Promise<{ logs: LoginAuditLogEntry[]; summary: LoginAuditSummary }> {
  await ensureLoginLogsTable();

  const statusFilter =
    options?.status === 'success' || options?.status === 'failed'
      ? options.status
      : 'all';
  const search = String(options?.search || '').trim().slice(0, 100);
  const limitRaw = Number(options?.limit || 100);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(10, Math.min(250, Math.trunc(limitRaw)))
    : 100;

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (statusFilter !== 'all') {
    whereClauses.push('status = ?');
    params.push(statusFilter);
  }
  if (search) {
    const likePattern = `%${search}%`;
    whereClauses.push(
      '(identifier LIKE ? OR ip_address LIKE ? OR reason LIKE ? OR auth_method LIKE ?)'
    );
    params.push(likePattern, likePattern, likePattern, likePattern);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, identifier, user_id, status, auth_method, reason, ip_address, user_agent, created_at
     FROM cms_login_logs
     ${whereSql}
     ORDER BY created_at DESC, id DESC
     LIMIT ?`,
    [...params, limit]
  );

  const [summaryRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       COUNT(*) AS total_24h,
       SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) AS success_24h,
       SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed_24h,
       SUM(CASE WHEN status = 'failed' AND auth_method = 'rate_limit' THEN 1 ELSE 0 END) AS rate_limited_24h
     FROM cms_login_logs
     WHERE created_at >= (NOW() - INTERVAL 24 HOUR)`
  );

  const [suspiciousRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       ip_address,
       COUNT(*) AS failed_count,
       MAX(created_at) AS last_attempt_at
     FROM cms_login_logs
     WHERE status = 'failed'
       AND created_at >= (NOW() - INTERVAL 24 HOUR)
       AND ip_address != ''
       AND ip_address != 'unknown'
     GROUP BY ip_address
     HAVING COUNT(*) >= 3
     ORDER BY failed_count DESC, last_attempt_at DESC
     LIMIT 10`
  );

  const summaryRow = summaryRows[0] || {};
  return {
    logs: rows.map((row) => ({
      id: Number(row.id),
      identifier: String(row.identifier || ''),
      userId: row.user_id ? String(row.user_id) : null,
      status: row.status === 'success' ? 'success' : 'failed',
      authMethod: String(row.auth_method || 'credential'),
      reason: String(row.reason || ''),
      ipAddress: String(row.ip_address || 'unknown'),
      userAgent: String(row.user_agent || ''),
      createdAt: row.created_at
        ? new Date(String(row.created_at)).toISOString()
        : new Date().toISOString(),
    })),
    summary: {
      totalAttempts24h: Number(summaryRow.total_24h || 0),
      success24h: Number(summaryRow.success_24h || 0),
      failed24h: Number(summaryRow.failed_24h || 0),
      rateLimited24h: Number(summaryRow.rate_limited_24h || 0),
      suspiciousIps: suspiciousRows.map((row) => ({
        ipAddress: String(row.ip_address || 'unknown'),
        failedCount: Number(row.failed_count || 0),
        lastAttemptAt: row.last_attempt_at
          ? new Date(String(row.last_attempt_at)).toISOString()
          : new Date().toISOString(),
      })),
    },
  };
}

export async function fetchLoginLogsForExport(options?: {
  status?: 'all' | 'success' | 'failed';
  search?: string;
  limit?: number;
}): Promise<LoginAuditLogEntry[]> {
  const result = await fetchLoginLogs({
    status: options?.status,
    search: options?.search,
    limit: Math.max(10, Math.min(5000, Number(options?.limit || 5000))),
  });
  return result.logs;
}

export type LoginLogClearScope = 'all' | 'older_than_7d' | 'older_than_30d' | 'failed_only';

export async function clearLoginLogs(
  scope: LoginLogClearScope = 'all'
): Promise<{ deletedCount: number }> {
  await ensureLoginLogsTable();
  let sql = 'DELETE FROM cms_login_logs WHERE id > 0';
  if (scope === 'older_than_7d') {
    sql = 'DELETE FROM cms_login_logs WHERE id > 0 AND created_at < (NOW() - INTERVAL 7 DAY)';
  } else if (scope === 'older_than_30d') {
    sql = 'DELETE FROM cms_login_logs WHERE id > 0 AND created_at < (NOW() - INTERVAL 30 DAY)';
  } else if (scope === 'failed_only') {
    sql = "DELETE FROM cms_login_logs WHERE id > 0 AND status = 'failed'";
  }
  const [result] = await pool.query<{ affectedRows?: number } & RowDataPacket[]>(sql);
  return {
    deletedCount: Number((result as { affectedRows?: number }).affectedRows || 0),
  };
}

