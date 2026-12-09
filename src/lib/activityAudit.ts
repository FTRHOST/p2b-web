import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../db/pool.ts';
import { extractClientIpFromHeaders, normalizeIpAddress } from './loginAudit.ts';

export interface ActivityLogItem {
  id: number;
  userId: string | null;
  username: string;
  role: string;
  actionType: string;
  description: string;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
}

export interface ActivityLogSummary {
  total24h: number;
  actionCounts: Record<string, number>;
  recentCount: number;
}

export interface LogActivityInput {
  userId?: string | null;
  username?: string | null;
  role?: string | null;
  actionType: string;
  description: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  req?: { headers?: any; socket?: { remoteAddress?: string } } | null;
}

let activityTableEnsured = false;
let ensureActivityTablePromise: Promise<void> | null = null;

export async function ensureActivityLogsTable(): Promise<void> {
  if (activityTableEnsured) return;
  if (ensureActivityTablePromise) {
    return ensureActivityTablePromise;
  }

  ensureActivityTablePromise = (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS cms_activity_logs (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(64) NULL,
        username VARCHAR(120) NOT NULL DEFAULT 'System',
        role VARCHAR(40) NOT NULL DEFAULT 'admin',
        action_type VARCHAR(64) NOT NULL,
        description TEXT NOT NULL,
        ip_address VARCHAR(64) NOT NULL DEFAULT 'unknown',
        user_agent VARCHAR(255) NOT NULL DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_activity_created_at (created_at),
        INDEX idx_activity_type_created (action_type, created_at),
        INDEX idx_activity_user_created (user_id, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    activityTableEnsured = true;
  })()
    .catch((err) => {
      activityTableEnsured = false;
      throw err;
    })
    .finally(() => {
      ensureActivityTablePromise = null;
    });

  return ensureActivityTablePromise;
}

export async function logActivity(input: LogActivityInput): Promise<void> {
  const userId = input.userId ? String(input.userId).trim().slice(0, 64) : null;
  const username = String(input.username || 'System').trim().slice(0, 120) || 'System';
  const role = String(input.role || 'admin').trim().slice(0, 40) || 'admin';
  const actionType = String(input.actionType || 'GENERAL').trim().toUpperCase().slice(0, 64) || 'GENERAL';
  const description = String(input.description || '').trim().slice(0, 2000);
  const ipAddress = input.ipAddress
    ? normalizeIpAddress(input.ipAddress)
    : extractClientIpFromHeaders(input.req?.headers, input.req?.socket?.remoteAddress);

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

  try {
    await ensureActivityLogsTable();
    await pool.query(
      `INSERT INTO cms_activity_logs
        (user_id, username, role, action_type, description, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [userId, username, role, actionType, description, ipAddress, userAgent]
    );
  } catch (err) {
    console.warn(
      '[P2B Activity Audit] Gagal mencatat log aktivitas:',
      err instanceof Error ? err.message : String(err)
    );
  }
}

export async function fetchActivityLogs(options?: {
  actionType?: string;
  search?: string;
  limit?: number;
}): Promise<{ logs: ActivityLogItem[]; summary: ActivityLogSummary }> {
  await ensureActivityLogsTable();

  const actionFilter = String(options?.actionType || 'all').trim().toUpperCase();
  const search = String(options?.search || '').trim().slice(0, 100);
  const limitRaw = Number(options?.limit || 150);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(10, Math.min(300, Math.trunc(limitRaw)))
    : 150;

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (actionFilter && actionFilter !== 'ALL') {
    whereClauses.push('action_type = ?');
    params.push(actionFilter);
  }
  if (search) {
    const likePattern = `%${search}%`;
    whereClauses.push(
      '(username LIKE ? OR description LIKE ? OR ip_address LIKE ? OR role LIKE ? OR action_type LIKE ?)'
    );
    params.push(likePattern, likePattern, likePattern, likePattern, likePattern);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, user_id, username, role, action_type, description, ip_address, user_agent, created_at
     FROM cms_activity_logs
     ${whereSql}
     ORDER BY created_at DESC, id DESC
     LIMIT ?`,
    [...params, limit]
  );

  const [summaryRows] = await pool.query<RowDataPacket[]>(
    `SELECT
       SUM(CASE WHEN created_at >= (NOW() - INTERVAL 24 HOUR) THEN 1 ELSE 0 END) AS total_24h,
       SUM(CASE WHEN created_at >= (NOW() - INTERVAL 1 HOUR) THEN 1 ELSE 0 END) AS recent_1h
     FROM cms_activity_logs`
  );

  const [typeRows] = await pool.query<RowDataPacket[]>(
    `SELECT action_type, COUNT(*) AS cnt
     FROM cms_activity_logs
     WHERE created_at >= (NOW() - INTERVAL 24 HOUR)
     GROUP BY action_type
     ORDER BY cnt DESC
     LIMIT 10`
  );

  const summaryRow = summaryRows[0] || {};
  const actionCounts: Record<string, number> = {};
  for (const tr of typeRows) {
    actionCounts[String(tr.action_type || 'GENERAL')] = Number(tr.cnt || 0);
  }

  return {
    logs: rows.map((row) => ({
      id: Number(row.id),
      userId: row.user_id ? String(row.user_id) : null,
      username: String(row.username || 'System'),
      role: String(row.role || 'admin'),
      actionType: String(row.action_type || 'GENERAL'),
      description: String(row.description || ''),
      ipAddress: String(row.ip_address || 'unknown'),
      userAgent: String(row.user_agent || ''),
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : row.created_at
            ? new Date(String(row.created_at)).toISOString()
            : new Date().toISOString(),
    })),
    summary: {
      total24h: Number(summaryRow.total_24h || 0),
      actionCounts,
      recentCount: Number(summaryRow.recent_1h || 0),
    },
  };
}

export async function fetchActivityLogsForExport(options?: {
  actionType?: string;
  search?: string;
  limit?: number;
}): Promise<ActivityLogItem[]> {
  await ensureActivityLogsTable();

  const actionFilter = String(options?.actionType || 'all').trim().toUpperCase();
  const search = String(options?.search || '').trim().slice(0, 100);
  const limitRaw = Number(options?.limit || 5000);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(1, Math.min(10000, Math.trunc(limitRaw)))
    : 5000;

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (actionFilter && actionFilter !== 'ALL') {
    whereClauses.push('action_type = ?');
    params.push(actionFilter);
  }
  if (search) {
    const likePattern = `%${search}%`;
    whereClauses.push(
      '(username LIKE ? OR description LIKE ? OR ip_address LIKE ? OR role LIKE ? OR action_type LIKE ?)'
    );
    params.push(likePattern, likePattern, likePattern, likePattern, likePattern);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT id, user_id, username, role, action_type, description, ip_address, user_agent, created_at
     FROM cms_activity_logs
     ${whereSql}
     ORDER BY created_at DESC, id DESC
     LIMIT ?`,
    [...params, limit]
  );

  return rows.map((row) => ({
    id: Number(row.id),
    userId: row.user_id ? String(row.user_id) : null,
    username: String(row.username || 'System'),
    role: String(row.role || 'admin'),
    actionType: String(row.action_type || 'GENERAL'),
    description: String(row.description || ''),
    ipAddress: String(row.ip_address || 'unknown'),
    userAgent: String(row.user_agent || ''),
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : row.created_at
          ? new Date(String(row.created_at)).toISOString()
          : new Date().toISOString(),
  }));
}

export type ActivityLogClearScope = 'all' | 'older_than_7d' | 'older_than_30d';

export async function clearActivityLogs(
  scope: ActivityLogClearScope = 'all'
): Promise<{ deletedCount: number }> {
  await ensureActivityLogsTable();
  let sql = 'DELETE FROM cms_activity_logs WHERE id > 0';
  if (scope === 'older_than_7d') {
    sql = 'DELETE FROM cms_activity_logs WHERE id > 0 AND created_at < (NOW() - INTERVAL 7 DAY)';
  } else if (scope === 'older_than_30d') {
    sql = 'DELETE FROM cms_activity_logs WHERE id > 0 AND created_at < (NOW() - INTERVAL 30 DAY)';
  }
  const [result] = await pool.query<{ affectedRows?: number } & RowDataPacket[]>(sql);
  return {
    deletedCount: Number((result as { affectedRows?: number }).affectedRows || 0),
  };
}

