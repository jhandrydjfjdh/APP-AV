import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { del } from '@vercel/blob';
import { handleUpload } from '@vercel/blob/client';
import {
  createToken,
  decryptSecret,
  encryptSecret,
  hashPassword,
  verifyPassword,
  verifyToken,
} from './crypto.js';
import {
  dbAll,
  dbGet,
  dbInsert,
  dbRun,
  ensureDb,
  getLocalDateStr,
  getSettingsObject,
  setSetting,
} from './db.js';

const app = express();
const PORT = Number(process.env.PORT || 3001);
const IS_VERCEL = Boolean(process.env.VERCEL);
const UPLOADS_DIR = IS_VERCEL
  ? path.join('/tmp', 'pausa-activa-uploads')
  : path.resolve(process.cwd(), 'uploads', 'videos');

if (!IS_VERCEL) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

app.use(cors());
app.use(express.json({ limit: '10mb' }));
if (!IS_VERCEL) {
  app.use('/uploads/videos', express.static(UPLOADS_DIR));
}

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// Ensure DB schema + defaults exist before any /api route runs
app.use(
  '/api',
  asyncHandler(async (_req, _res, next) => {
    await ensureDb();
    next();
  })
);

// Multer config for local disk video uploads (used when running locally without Vercel Blob)
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.mp4').toLowerCase() || '.mp4';
    const base = path
      .basename(file.originalname || 'video', ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    cb(null, `${Date.now()}_${base}${ext}`);
  },
});

const uploadVideo = multer({
  storage,
  limits: { fileSize: 200 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['.mp4', '.webm', '.ogg', '.mov', '.m4v'];
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (file.mimetype.startsWith('video/') || allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos de video (.mp4, .webm, .ogg, .mov)'));
    }
  },
});

// ---------------- SSE REAL-TIME HUB (best-effort in single-instance / local) ----------------
const sseClients = new Set();

function broadcastEvent(eventName, payload, filterFn = null) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    if (filterFn && !filterFn(client)) continue;
    try {
      client.res.write(data);
    } catch {
      sseClients.delete(client);
    }
  }
}

// ---------------- AUTH MIDDLEWARE ----------------
function sanitizeUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    username: u.username,
    full_name: u.full_name,
    email: u.email,
    department: u.department,
    shift_label: u.shift_label,
    role: u.role,
    active: Boolean(u.active),
    created_at: u.created_at,
    updated_at: u.updated_at,
    last_login_at: u.last_login_at,
  };
}

function getTokenFromReq(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7);
  if (req.query && typeof req.query.token === 'string') return req.query.token;
  return null;
}

const requireAuth = asyncHandler(async (req, res, next) => {
  const token = getTokenFromReq(req);
  const decoded = verifyToken(token);
  if (!decoded) return res.status(401).json({ error: 'Sesión inválida o expirada' });
  const user = await dbGet('SELECT * FROM users WHERE id = ?', [decoded.userId]);
  if (!user || !user.active) {
    return res.status(401).json({ error: 'Usuario inactivo o no encontrado' });
  }
  req.user = user;
  next();
});

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Acceso restringido al Administrador' });
  }
  next();
}

function getAllowedSecondsForType(type, settings) {
  switch (type) {
    case 'pausa_activa':
      return Number(settings.pausa_activa_min || 10) * 60;
    case 'almuerzo':
      return Number(settings.almuerzo_min || 60) * 60;
    case 'bano':
      return Number(settings.bano_min || 10) * 60;
    case 'break':
      return Number(settings.break_min || 15) * 60;
    case 'falla':
      return Number(settings.falla_alert_min || 15) * 60;
    default:
      return 0;
  }
}

async function closeOpenActivity(sessionId, nowIso) {
  const open = await dbGet(
    'SELECT * FROM activity_logs WHERE session_id = ? AND ended_at IS NULL ORDER BY id DESC LIMIT 1',
    [sessionId]
  );
  if (!open) return null;
  const duration = Math.max(
    1,
    Math.round((new Date(nowIso).getTime() - new Date(open.started_at).getTime()) / 1000)
  );
  const exceeded = open.allowed_seconds > 0 && duration > open.allowed_seconds ? 1 : 0;
  await dbRun(
    'UPDATE activity_logs SET ended_at = ?, duration_seconds = ?, exceeded = ? WHERE id = ?',
    [nowIso, duration, exceeded, open.id]
  );
  return { ...open, ended_at: nowIso, duration_seconds: duration, exceeded };
}

// ---------------- HEALTH CHECK ----------------
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    database: process.env.DATABASE_URL ? 'postgres' : 'sqlite',
    blob: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
  });
});

// ---------------- AUTH ROUTES ----------------
app.post(
  '/api/auth/login',
  asyncHandler(async (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'Ingresa tu usuario y contraseña' });
    }
    const cleanUser = String(username).trim().toLowerCase();
    const user = await dbGet(
      'SELECT * FROM users WHERE lower(username) = ? OR lower(email) = ?',
      [cleanUser, cleanUser]
    );

    if (!user) {
      return res.status(401).json({ error: 'Credenciales incorrectas' });
    }
    if (!user.active) {
      return res
        .status(403)
        .json({ error: 'Tu cuenta está desactivada. Contacta al Administrador.' });
    }
    if (!verifyPassword(String(password), user.password_hash)) {
      return res.status(401).json({ error: 'Credenciales incorrectas' });
    }

    const nowIso = new Date().toISOString();
    await dbRun('UPDATE users SET last_login_at = ? WHERE id = ?', [nowIso, user.id]);
    const token = createToken({ userId: user.id, role: user.role, username: user.username });
    res.json({ token, user: sanitizeUser({ ...user, last_login_at: nowIso }) });
  })
);

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

// ---------------- SSE STREAM ----------------
app.get('/api/events', requireAuth, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const client = { res, userId: req.user.id, role: req.user.role, department: req.user.department };
  sseClients.add(client);
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, time: new Date().toISOString() })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
      sseClients.delete(client);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(client);
  });
});

// ---------------- PUBLIC SETTINGS / SCHEDULES / VIDEOS (AUTHENTICATED) ----------------
app.get(
  '/api/settings',
  requireAuth,
  asyncHandler(async (_req, res) => {
    res.json({ settings: await getSettingsObject() });
  })
);

app.get(
  '/api/schedules',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await dbAll('SELECT * FROM schedules ORDER BY time_hhmm ASC');
    const parsed = rows.map((r) => ({
      ...r,
      days: JSON.parse(r.days_json || '[1,2,3,4,5]'),
      active: Boolean(r.active),
    }));
    if (req.user.role === 'admin') {
      return res.json({ schedules: parsed });
    }
    const filtered = parsed.filter((s) => {
      if (!s.active) return false;
      if (s.target_type === 'all') return true;
      if (s.target_type === 'department') return s.target_value === req.user.department;
      if (s.target_type === 'user') return String(s.target_value) === String(req.user.id);
      return true;
    });
    res.json({ schedules: filtered });
  })
);

app.get(
  '/api/videos',
  requireAuth,
  asyncHandler(async (req, res) => {
    const onlyActive = req.user.role !== 'admin';
    const rows = onlyActive
      ? await dbAll('SELECT * FROM videos WHERE active = 1 ORDER BY id DESC')
      : await dbAll('SELECT * FROM videos ORDER BY id DESC');
    res.json({ videos: rows.map((v) => ({ ...v, active: Boolean(v.active) })) });
  })
);

// ---------------- EMPLOYEE WORKDAY & STATUS FLOW ----------------
app.get(
  '/api/work/status',
  requireAuth,
  asyncHandler(async (req, res) => {
    const today = getLocalDateStr();
    const session = await dbGet(
      "SELECT * FROM work_sessions WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1",
      [req.user.id]
    );

    const todaySessions = await dbAll(
      'SELECT * FROM work_sessions WHERE user_id = ? AND work_date = ? ORDER BY id DESC',
      [req.user.id, today]
    );

    let logs = [];
    if (session) {
      logs = await dbAll('SELECT * FROM activity_logs WHERE session_id = ? ORDER BY id DESC', [
        session.id,
      ]);
    } else if (todaySessions.length > 0) {
      logs = await dbAll('SELECT * FROM activity_logs WHERE session_id = ? ORDER BY id DESC', [
        todaySessions[0].id,
      ]);
    }

    const currentActivity = logs.find((l) => !l.ended_at) || null;
    const settings = await getSettingsObject();

    const allTodayLogs = await dbAll(
      `SELECT al.* FROM activity_logs al
       JOIN work_sessions ws ON ws.id = al.session_id
       WHERE al.user_id = ? AND ws.work_date = ?
       ORDER BY al.id DESC`,
      [req.user.id, today]
    );

    // Check recent live alert (for serverless polling across Vercel instances)
    const cutoffIso = new Date(Date.now() - 90 * 1000).toISOString();
    const latestAlert = await dbGet(
      `SELECT * FROM live_alerts
       WHERE created_at >= ? AND (target_user_id = 'all' OR target_user_id = ?)
       ORDER BY created_at DESC LIMIT 1`,
      [cutoffIso, String(req.user.id)]
    );

    res.json({
      session: session || null,
      currentActivity,
      logs: allTodayLogs,
      todaySessions,
      settings,
      latestAlert: latestAlert || null,
      serverTime: new Date().toISOString(),
    });
  })
);

app.post(
  '/api/work/start',
  requireAuth,
  asyncHandler(async (req, res) => {
    const existing = await dbGet(
      "SELECT * FROM work_sessions WHERE user_id = ? AND status = 'active' LIMIT 1",
      [req.user.id]
    );
    if (existing) {
      return res.status(400).json({ error: 'Ya tienes una jornada de trabajo activa.' });
    }
    const nowIso = new Date().toISOString();
    const today = getLocalDateStr();
    const sessionId = await dbInsert(
      "INSERT INTO work_sessions (user_id, work_date, started_at, status, hydration_glasses) VALUES (?, ?, ?, 'active', 0)",
      [req.user.id, today, nowIso]
    );

    await dbRun(
      `INSERT INTO activity_logs (session_id, user_id, type, module_used, detail, started_at, allowed_seconds)
       VALUES (?, ?, 'working', '', 'Inicio de hora de trabajo', ?, 0)`,
      [sessionId, req.user.id, nowIso]
    );

    broadcastEvent('activity_update', {
      userId: req.user.id,
      username: req.user.username,
      full_name: req.user.full_name,
      action: 'start_work',
      time: nowIso,
    });

    res.json({ ok: true, sessionId, started_at: nowIso });
  })
);

app.post(
  '/api/work/end',
  requireAuth,
  asyncHandler(async (req, res) => {
    const session = await dbGet(
      "SELECT * FROM work_sessions WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1",
      [req.user.id]
    );
    if (!session) {
      return res.status(400).json({ error: 'No tienes una jornada activa.' });
    }
    const nowIso = new Date().toISOString();
    await closeOpenActivity(session.id, nowIso);
    await dbRun("UPDATE work_sessions SET ended_at = ?, status = 'completed' WHERE id = ?", [
      nowIso,
      session.id,
    ]);

    broadcastEvent('activity_update', {
      userId: req.user.id,
      username: req.user.username,
      full_name: req.user.full_name,
      action: 'end_work',
      time: nowIso,
    });

    res.json({ ok: true, ended_at: nowIso });
  })
);

app.post(
  '/api/work/state',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { type, module_used = '', detail = '' } = req.body || {};
    const validTypes = ['working', 'pausa_activa', 'bano', 'almuerzo', 'break', 'falla'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ error: 'Estado no válido' });
    }
    const session = await dbGet(
      "SELECT * FROM work_sessions WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1",
      [req.user.id]
    );
    if (!session) {
      return res
        .status(400)
        .json({ error: 'Primero debes presionar "Iniciar Hora de Trabajo".' });
    }

    const nowIso = new Date().toISOString();
    await closeOpenActivity(session.id, nowIso);

    const settings = await getSettingsObject();
    const allowedSeconds = getAllowedSecondsForType(type, settings);

    const logId = await dbInsert(
      `INSERT INTO activity_logs (session_id, user_id, type, module_used, detail, started_at, allowed_seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [session.id, req.user.id, type, String(module_used), String(detail), nowIso, allowedSeconds]
    );

    const newLog = await dbGet('SELECT * FROM activity_logs WHERE id = ?', [logId]);

    broadcastEvent('activity_update', {
      userId: req.user.id,
      username: req.user.username,
      full_name: req.user.full_name,
      type,
      module_used,
      detail,
      time: nowIso,
    });

    res.json({ ok: true, activity: newLog });
  })
);

app.post(
  '/api/work/module',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { module_used = '', detail = '' } = req.body || {};
    const session = await dbGet(
      "SELECT * FROM work_sessions WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1",
      [req.user.id]
    );
    if (!session) return res.status(400).json({ error: 'Sin jornada activa' });
    const open = await dbGet(
      'SELECT * FROM activity_logs WHERE session_id = ? AND ended_at IS NULL ORDER BY id DESC LIMIT 1',
      [session.id]
    );
    if (!open) return res.status(400).json({ error: 'Sin actividad abierta' });

    await dbRun('UPDATE activity_logs SET module_used = ?, detail = ? WHERE id = ?', [
      String(module_used),
      String(detail || open.detail),
      open.id,
    ]);
    broadcastEvent('activity_update', {
      userId: req.user.id,
      type: open.type,
      module_used,
      detail,
      time: new Date().toISOString(),
    });
    res.json({ ok: true });
  })
);

app.post(
  '/api/work/hydration',
  requireAuth,
  asyncHandler(async (req, res) => {
    const delta = Number(req.body?.delta ?? 1);
    const session = await dbGet(
      "SELECT * FROM work_sessions WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1",
      [req.user.id]
    );
    if (!session) {
      return res.status(400).json({ error: 'Inicia tu jornada para registrar hidratación' });
    }
    const nextVal = Math.max(0, Math.min(20, Number(session.hydration_glasses || 0) + delta));
    await dbRun('UPDATE work_sessions SET hydration_glasses = ? WHERE id = ?', [
      nextVal,
      session.id,
    ]);
    res.json({ ok: true, hydration_glasses: nextVal });
  })
);

// ---------------- ADMIN OVERVIEW, LIVE MONITOR & METRICS ----------------
app.get(
  '/api/admin/overview',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const today = getLocalDateStr(now);
    const settings = await getSettingsObject();

    const users = await dbAll("SELECT * FROM users WHERE role = 'user' ORDER BY full_name ASC");

    const liveTeam = [];
    for (const u of users) {
      const activeSession = await dbGet(
        "SELECT * FROM work_sessions WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1",
        [u.id]
      );
      const todaySession =
        activeSession ||
        (await dbGet(
          'SELECT * FROM work_sessions WHERE user_id = ? AND work_date = ? ORDER BY id DESC LIMIT 1',
          [u.id, today]
        ));

      let currentActivity = null;
      let elapsedSeconds = 0;
      let exceeded = false;
      let todayPausasCount = 0;
      let todayOvertimeCount = 0;

      if (todaySession) {
        const sLogs = await dbAll(
          'SELECT * FROM activity_logs WHERE session_id = ? ORDER BY id DESC',
          [todaySession.id]
        );
        currentActivity = sLogs.find((l) => !l.ended_at) || null;
        if (currentActivity) {
          elapsedSeconds = Math.max(
            0,
            Math.round((now.getTime() - new Date(currentActivity.started_at).getTime()) / 1000)
          );
          exceeded =
            currentActivity.allowed_seconds > 0 && elapsedSeconds > currentActivity.allowed_seconds;
        }
        todayPausasCount = sLogs.filter((l) => l.type === 'pausa_activa').length;
        todayOvertimeCount = sLogs.filter((l) => l.exceeded === 1).length + (exceeded ? 1 : 0);
      }

      liveTeam.push({
        user: sanitizeUser(u),
        isConnected: Boolean(activeSession),
        connectedToday: Boolean(todaySession),
        started_at: todaySession?.started_at || null,
        ended_at: todaySession?.ended_at || null,
        hydration_glasses: todaySession?.hydration_glasses || 0,
        currentState: activeSession
          ? currentActivity?.type || 'working'
          : todaySession
            ? 'finished'
            : 'offline',
        currentActivity,
        elapsedSeconds,
        allowedSeconds: currentActivity?.allowed_seconds || 0,
        exceeded,
        todayPausasCount,
        todayOvertimeCount,
      });
    }

    const activeIssues = await dbAll(
      `SELECT al.*, u.full_name, u.username, u.department
       FROM activity_logs al
       JOIN users u ON u.id = al.user_id
       WHERE al.type = 'falla' AND al.resolved = 0
       ORDER BY al.started_at DESC`
    );

    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000);
      days.push(getLocalDateStr(d));
    }

    const dailyMetrics = [];
    for (const dateStr of days) {
      const sessRow = await dbGet(
        'SELECT COUNT(DISTINCT user_id) as c FROM work_sessions WHERE work_date = ?',
        [dateStr]
      );
      const pausasRow = await dbGet(
        `SELECT COUNT(*) as c FROM activity_logs al
         JOIN work_sessions ws ON ws.id = al.session_id
         WHERE ws.work_date = ? AND al.type = 'pausa_activa'`,
        [dateStr]
      );
      const fallasRow = await dbGet(
        `SELECT COUNT(*) as c FROM activity_logs al
         JOIN work_sessions ws ON ws.id = al.session_id
         WHERE ws.work_date = ? AND al.type = 'falla'`,
        [dateStr]
      );
      const excessesRow = await dbGet(
        `SELECT COUNT(*) as c FROM activity_logs al
         JOIN work_sessions ws ON ws.id = al.session_id
         WHERE ws.work_date = ? AND al.exceeded = 1`,
        [dateStr]
      );
      dailyMetrics.push({
        date: dateStr.slice(5),
        fullDate: dateStr,
        conectados: Number(sessRow?.c || 0),
        pausas: Number(pausasRow?.c || 0),
        fallas: Number(fallasRow?.c || 0),
        excesos: Number(excessesRow?.c || 0),
      });
    }

    // Cross-database breakdown calculation in JS (works identically in SQLite and Postgres)
    const weekLogs = await dbAll(
      `SELECT al.type, al.started_at, al.ended_at, al.duration_seconds
       FROM activity_logs al
       JOIN work_sessions ws ON ws.id = al.session_id
       WHERE ws.work_date >= ?`,
      [days[0]]
    );
    const breakdownMap = new Map();
    for (const row of weekLogs) {
      const sec = row.ended_at
        ? Number(row.duration_seconds || 0)
        : Math.max(0, Math.round((now.getTime() - new Date(row.started_at).getTime()) / 1000));
      const cur = breakdownMap.get(row.type) || { type: row.type, totalSec: 0, count: 0 };
      cur.totalSec += sec;
      cur.count += 1;
      breakdownMap.set(row.type, cur);
    }
    const breakdown = Array.from(breakdownMap.values()).map((b) => ({
      type: b.type,
      minutes: Math.round(b.totalSec / 60),
      count: b.count,
    }));

    const moduleRows = await dbAll(
      `SELECT CASE WHEN module_used = '' THEN 'general' ELSE module_used END as module,
              COUNT(*) as count
       FROM activity_logs al
       JOIN work_sessions ws ON ws.id = al.session_id
       WHERE ws.work_date >= ? AND al.type = 'pausa_activa'
       GROUP BY module
       ORDER BY count DESC`,
      [days[0]]
    );

    const connectedNow = liveTeam.filter((t) => t.isConnected).length;
    const connectedToday = liveTeam.filter((t) => t.connectedToday).length;
    const inPausaNow = liveTeam.filter((t) => t.currentState === 'pausa_activa').length;
    const totalPausasToday = liveTeam.reduce((acc, t) => acc + t.todayPausasCount, 0);
    const overtimeAlertsNow = liveTeam.filter((t) => t.exceeded).length;
    const targetPausasToday = Math.max(1, connectedToday * 2);
    const complianceRate = Math.min(100, Math.round((totalPausasToday / targetPausasToday) * 100));

    res.json({
      kpis: {
        totalEmployees: users.length,
        connectedNow,
        connectedToday,
        inPausaNow,
        totalPausasToday,
        activeIssuesCount: activeIssues.length,
        overtimeAlertsNow,
        complianceRate,
      },
      liveTeam,
      activeIssues,
      dailyMetrics,
      breakdown,
      moduleUsage: moduleRows.map((m) => ({ module: m.module, count: Number(m.count || 0) })),
      settings,
      serverTime: now.toISOString(),
    });
  })
);

app.get(
  '/api/admin/logs',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { userId, type, date } = req.query;
    const where = [];
    const params = [];
    if (userId && userId !== 'all') {
      where.push('al.user_id = ?');
      params.push(Number(userId));
    }
    if (type && type !== 'all') {
      where.push('al.type = ?');
      params.push(String(type));
    }
    if (date) {
      where.push('ws.work_date = ?');
      params.push(String(date));
    }
    const sql = `
      SELECT al.*, u.full_name, u.username, u.department, ws.work_date
      FROM activity_logs al
      JOIN users u ON u.id = al.user_id
      JOIN work_sessions ws ON ws.id = al.session_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY al.started_at DESC
      LIMIT 250
    `;
    const logs = await dbAll(sql, params);
    res.json({ logs });
  })
);

app.get(
  '/api/admin/logs/export',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { date } = req.query;
    const rows = date
      ? await dbAll(
          `SELECT ws.work_date, u.full_name, u.username, u.department, al.type, al.module_used,
                  al.detail, al.started_at, al.ended_at, al.duration_seconds, al.allowed_seconds, al.exceeded
           FROM activity_logs al
           JOIN users u ON u.id = al.user_id
           JOIN work_sessions ws ON ws.id = al.session_id
           WHERE ws.work_date = ?
           ORDER BY al.started_at DESC`,
          [String(date)]
        )
      : await dbAll(
          `SELECT ws.work_date, u.full_name, u.username, u.department, al.type, al.module_used,
                  al.detail, al.started_at, al.ended_at, al.duration_seconds, al.allowed_seconds, al.exceeded
           FROM activity_logs al
           JOIN users u ON u.id = al.user_id
           JOIN work_sessions ws ON ws.id = al.session_id
           ORDER BY al.started_at DESC LIMIT 1000`
        );

    const headers = [
      'Fecha',
      'Colaborador',
      'Usuario',
      'Area',
      'Tipo',
      'Modulo',
      'Detalle',
      'Inicio',
      'Fin',
      'Duracion_Seg',
      'Permitido_Seg',
      'Excedido',
    ];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [
      headers.join(','),
      ...rows.map((r) =>
        [
          r.work_date,
          r.full_name,
          r.username,
          r.department,
          r.type,
          r.module_used,
          r.detail,
          r.started_at,
          r.ended_at || 'En curso',
          r.duration_seconds,
          r.allowed_seconds,
          r.exceeded ? 'SI' : 'NO',
        ]
          .map(esc)
          .join(',')
      ),
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="reporte_pausas_activas.csv"');
    res.send('\uFEFF' + csv);
  })
);

app.post(
  '/api/admin/issues/:id/resolve',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await dbRun('UPDATE activity_logs SET resolved = 1 WHERE id = ?', [id]);
    broadcastEvent('activity_update', { issueResolved: id, time: new Date().toISOString() });
    res.json({ ok: true });
  })
);

app.post(
  '/api/admin/trigger-alert',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const {
      targetUserId = 'all',
      title = '¡Es hora de tu Pausa Activa!',
      message = 'El Administrador ha activado una pausa activa programada. Desconéctate, estira y recarga energía.',
      duration_min,
    } = req.body || {};
    const settings = await getSettingsObject();
    const nowIso = new Date().toISOString();
    const alertId = `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const dur = Number(duration_min || settings.pausa_activa_min || 10);

    // Clean stale alerts older than 10 minutes & persist new alert for serverless polling
    const staleIso = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    await dbRun('DELETE FROM live_alerts WHERE created_at < ?', [staleIso]);
    await dbRun(
      `INSERT INTO live_alerts (id, target_user_id, title, message, duration_min, triggered_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [alertId, String(targetUserId), title, message, dur, req.user.full_name, nowIso]
    );

    const payload = {
      id: alertId,
      title,
      message,
      duration_min: dur,
      triggeredBy: req.user.full_name,
      time: nowIso,
    };

    broadcastEvent('pausa_alert', payload, (client) => {
      if (client.role === 'admin') return false;
      if (targetUserId === 'all') return true;
      return String(client.userId) === String(targetUserId);
    });

    res.json({ ok: true, payload });
  })
);

// ---------------- ADMIN USERS & PASSWORD VAULT / VALIDATOR ----------------
app.get(
  '/api/admin/users',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const rows = await dbAll('SELECT * FROM users ORDER BY role ASC, full_name ASC');
    const enriched = [];
    for (const u of rows) {
      const pwRow = await dbGet('SELECT COUNT(*) as c FROM password_history WHERE user_id = ?', [
        u.id,
      ]);
      const lastDispatch = await dbGet(
        'SELECT channel, created_at FROM credential_dispatches WHERE user_id = ? ORDER BY id DESC LIMIT 1',
        [u.id]
      );
      enriched.push({
        ...sanitizeUser(u),
        password_history_count: Number(pwRow?.c || 0),
        last_dispatch: lastDispatch || null,
      });
    }
    res.json({ users: enriched });
  })
);

app.post(
  '/api/admin/users',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const {
      username,
      full_name,
      email = '',
      department = 'Operaciones',
      shift_label = '08:00 - 17:00',
      role = 'user',
      password,
    } = req.body || {};

    if (!username || !full_name || !password) {
      return res
        .status(400)
        .json({ error: 'Usuario, nombre completo y contraseña inicial son obligatorios.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
    }

    const cleanUsername = String(username).trim().toLowerCase();
    const exists = await dbGet('SELECT id FROM users WHERE lower(username) = ?', [cleanUsername]);
    if (exists) {
      return res.status(409).json({ error: 'Ese nombre de usuario ya existe.' });
    }

    const nowIso = new Date().toISOString();
    const pHash = hashPassword(String(password));
    const pEnc = encryptSecret(String(password));

    const newId = await dbInsert(
      `INSERT INTO users (username, full_name, email, department, shift_label, role, active, password_hash, password_enc, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      [
        cleanUsername,
        String(full_name).trim(),
        String(email).trim(),
        String(department).trim(),
        String(shift_label).trim(),
        role === 'admin' ? 'admin' : 'user',
        pHash,
        pEnc,
        nowIso,
        nowIso,
      ]
    );

    await dbRun(
      `INSERT INTO password_history (user_id, password_hash, password_enc, changed_by, reason, is_current, created_at)
       VALUES (?, ?, ?, ?, 'Creación de usuario', 1, ?)`,
      [newId, pHash, pEnc, req.user.username, nowIso]
    );

    const created = await dbGet('SELECT * FROM users WHERE id = ?', [newId]);
    res.status(201).json({ user: sanitizeUser(created) });
  })
);

app.put(
  '/api/admin/users/:id',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await dbGet('SELECT * FROM users WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Usuario no encontrado' });

    const {
      full_name = existing.full_name,
      email = existing.email,
      department = existing.department,
      shift_label = existing.shift_label,
      role = existing.role,
      active = existing.active,
    } = req.body || {};

    if (existing.id === req.user.id && !active) {
      return res
        .status(400)
        .json({ error: 'No puedes desactivar tu propia cuenta de Administrador.' });
    }

    const nowIso = new Date().toISOString();
    await dbRun(
      `UPDATE users SET full_name = ?, email = ?, department = ?, shift_label = ?, role = ?, active = ?, updated_at = ?
       WHERE id = ?`,
      [
        String(full_name).trim(),
        String(email).trim(),
        String(department).trim(),
        String(shift_label).trim(),
        role === 'admin' ? 'admin' : 'user',
        active ? 1 : 0,
        nowIso,
        id,
      ]
    );

    const updated = await dbGet('SELECT * FROM users WHERE id = ?', [id]);
    res.json({ user: sanitizeUser(updated) });
  })
);

app.post(
  '/api/admin/users/:id/password',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { newPassword, reason = 'Cambio realizado por Administrador' } = req.body || {};
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 6 caracteres.' });
    }
    const user = await dbGet('SELECT * FROM users WHERE id = ?', [id]);
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });

    const nowIso = new Date().toISOString();
    const pHash = hashPassword(String(newPassword));
    const pEnc = encryptSecret(String(newPassword));

    await dbRun('UPDATE password_history SET is_current = 0 WHERE user_id = ?', [id]);
    await dbRun(
      'UPDATE users SET password_hash = ?, password_enc = ?, updated_at = ? WHERE id = ?',
      [pHash, pEnc, nowIso, id]
    );
    await dbRun(
      `INSERT INTO password_history (user_id, password_hash, password_enc, changed_by, reason, is_current, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
      [id, pHash, pEnc, req.user.username, String(reason), nowIso]
    );

    res.json({ ok: true, updated_at: nowIso });
  })
);

app.get(
  '/api/admin/users/:id/password-history',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const history = await dbAll(
      'SELECT id, changed_by, reason, is_current, created_at FROM password_history WHERE user_id = ? ORDER BY id DESC',
      [id]
    );
    const dispatches = await dbAll(
      'SELECT * FROM credential_dispatches WHERE user_id = ? ORDER BY id DESC LIMIT 20',
      [id]
    );
    res.json({
      history: history.map((h) => ({ ...h, is_current: Boolean(h.is_current) })),
      dispatches,
    });
  })
);

app.post(
  '/api/admin/users/:id/validate-password',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { candidatePassword } = req.body || {};
    if (!candidatePassword) {
      return res.status(400).json({ error: 'Ingresa la clave que deseas validar.' });
    }
    const user = await dbGet('SELECT * FROM users WHERE id = ?', [id]);
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });

    if (verifyPassword(String(candidatePassword), user.password_hash)) {
      return res.json({
        match: true,
        status: 'current',
        message: 'Coincide exactamente con la contraseña ACTUAL del usuario.',
        date: user.updated_at,
      });
    }

    const history = await dbAll(
      'SELECT * FROM password_history WHERE user_id = ? ORDER BY id DESC',
      [id]
    );
    for (const h of history) {
      if (verifyPassword(String(candidatePassword), h.password_hash)) {
        return res.json({
          match: true,
          status: 'previous',
          message: `Sí, esa fue una contraseña ANTERIOR del usuario (asignada el ${new Date(h.created_at).toLocaleString('es-CO')} · Motivo: ${h.reason}).`,
          date: h.created_at,
          reason: h.reason,
        });
      }
    }

    return res.json({
      match: false,
      status: 'none',
      message: 'Esa clave NO coincide ni con la contraseña actual ni con ninguna clave anterior registrada.',
    });
  })
);

app.post(
  '/api/admin/users/:id/reveal-passwords',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { adminPassword } = req.body || {};
    if (!adminPassword || !verifyPassword(String(adminPassword), req.user.password_hash)) {
      return res
        .status(403)
        .json({ error: 'Contraseña de Administrador incorrecta. Verificación requerida.' });
    }
    const user = await dbGet('SELECT * FROM users WHERE id = ?', [id]);
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });

    const history = await dbAll(
      'SELECT * FROM password_history WHERE user_id = ? ORDER BY id DESC',
      [id]
    );

    res.json({
      currentPassword: decryptSecret(user.password_enc),
      history: history.map((h) => ({
        id: h.id,
        password: decryptSecret(h.password_enc),
        is_current: Boolean(h.is_current),
        changed_by: h.changed_by,
        reason: h.reason,
        created_at: h.created_at,
      })),
    });
  })
);

app.post(
  '/api/admin/users/:id/send-credentials',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { channel = 'correo', note = '' } = req.body || {};
    const user = await dbGet('SELECT * FROM users WHERE id = ?', [id]);
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });

    const currentPassword = decryptSecret(user.password_enc);
    const nowIso = new Date().toISOString();
    await dbRun(
      'INSERT INTO credential_dispatches (user_id, channel, sent_by, note, created_at) VALUES (?, ?, ?, ?, ?)',
      [id, String(channel), req.user.username, String(note), nowIso]
    );

    const settings = await getSettingsObject();
    const messageText =
      `Hola ${user.full_name},\n\n` +
      `Aquí tienes tus credenciales de acceso a ${settings.company_name}:\n` +
      `• Usuario: ${user.username}\n` +
      `• Contraseña: ${currentPassword}\n` +
      `• Horario asignado: ${user.shift_label}\n\n` +
      `Al ingresar, recuerda presionar "Iniciar Hora de Trabajo" y activar las notificaciones para tus Pausas Activas.\n` +
      (note ? `\nNota del Administrador: ${note}\n` : '');

    res.json({
      ok: true,
      email: user.email,
      username: user.username,
      messageText,
      sent_at: nowIso,
    });
  })
);

// ---------------- ADMIN SETTINGS, SCHEDULES & VIDEOS ----------------
app.put(
  '/api/admin/settings',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const incoming = req.body || {};
    const allowedKeys = [
      'company_name',
      'pausa_activa_min',
      'almuerzo_min',
      'bano_min',
      'break_min',
      'falla_alert_min',
      'auto_reminder_interval_min',
      'visual_20_20_20_enabled',
      'sound_enabled_default',
      'enabled_modules',
    ];
    for (const key of allowedKeys) {
      if (key in incoming) {
        await setSetting(key, incoming[key]);
      }
    }
    const updated = await getSettingsObject();
    broadcastEvent('settings_updated', { settings: updated });
    res.json({ settings: updated });
  })
);

app.post(
  '/api/admin/schedules',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const {
      title,
      time_hhmm,
      days = [1, 2, 3, 4, 5],
      target_type = 'all',
      target_value = '',
      message = '¡Es hora de tu Pausa Activa! Desconéctate unos minutos, estira y recarga energía.',
      duration_min = 10,
      active = true,
    } = req.body || {};
    if (!title || !time_hhmm) {
      return res.status(400).json({ error: 'Título y hora son obligatorios.' });
    }
    const id = await dbInsert(
      `INSERT INTO schedules (title, time_hhmm, days_json, target_type, target_value, message, duration_min, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(title).trim(),
        String(time_hhmm).trim(),
        JSON.stringify(Array.isArray(days) ? days : [1, 2, 3, 4, 5]),
        String(target_type),
        String(target_value || ''),
        String(message),
        Number(duration_min || 10),
        active ? 1 : 0,
        new Date().toISOString(),
      ]
    );
    broadcastEvent('schedules_updated', { time: new Date().toISOString() });
    res.status(201).json({ id });
  })
);

app.put(
  '/api/admin/schedules/:id',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await dbGet('SELECT * FROM schedules WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Horario no encontrado' });

    const {
      title = existing.title,
      time_hhmm = existing.time_hhmm,
      days = JSON.parse(existing.days_json || '[1,2,3,4,5]'),
      target_type = existing.target_type,
      target_value = existing.target_value,
      message = existing.message,
      duration_min = existing.duration_min,
      active = Boolean(existing.active),
    } = req.body || {};

    await dbRun(
      `UPDATE schedules SET title = ?, time_hhmm = ?, days_json = ?, target_type = ?, target_value = ?, message = ?, duration_min = ?, active = ?
       WHERE id = ?`,
      [
        String(title).trim(),
        String(time_hhmm).trim(),
        JSON.stringify(days),
        String(target_type),
        String(target_value || ''),
        String(message),
        Number(duration_min || 10),
        active ? 1 : 0,
        id,
      ]
    );
    broadcastEvent('schedules_updated', { time: new Date().toISOString() });
    res.json({ ok: true });
  })
);

app.delete(
  '/api/admin/schedules/:id',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    await dbRun('DELETE FROM schedules WHERE id = ?', [Number(req.params.id)]);
    broadcastEvent('schedules_updated', { time: new Date().toISOString() });
    res.json({ ok: true });
  })
);

app.post(
  '/api/admin/videos',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const {
      title,
      description = '',
      category = 'integral',
      source_type = 'youtube',
      url,
      duration_min = 5,
    } = req.body || {};
    if (!title || !url) {
      return res.status(400).json({ error: 'Título y URL son obligatorios.' });
    }
    const id = await dbInsert(
      `INSERT INTO videos (title, description, category, source_type, url, duration_min, created_by, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        String(title).trim(),
        String(description).trim(),
        String(category),
        String(source_type),
        String(url).trim(),
        Number(duration_min || 5),
        req.user.username,
        new Date().toISOString(),
      ]
    );
    res.status(201).json({ id });
  })
);

// Vercel Blob client upload token endpoint (bypasses 4.5MB serverless limit)
app.post(
  '/api/admin/videos/blob-upload',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return res.status(400).json({ error: 'Vercel Blob no está configurado en este entorno.' });
    }
    const jsonResponse = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async () => ({
        allowedContentTypes: ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'],
        maximumSizeInBytes: 200 * 1024 * 1024,
        addRandomSuffix: true,
      }),
    });
    res.json(jsonResponse);
  })
);

// Local disk upload fallback when BLOB_READ_WRITE_TOKEN is absent
app.post('/api/admin/videos/upload', requireAuth, requireAdmin, (req, res) => {
  if (IS_VERCEL && !process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(400).json({
      error: 'En Vercel configura Vercel Blob o agrega el video por URL de YouTube/MP4.',
    });
  }
  uploadVideo.single('video')(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message || 'Error al subir el video' });
    if (!req.file) return res.status(400).json({ error: 'Debes seleccionar un archivo de video.' });

    try {
      const { title, description = '', category = 'integral', duration_min = 5 } = req.body || {};
      const videoTitle = (title && String(title).trim()) || req.file.originalname;
      const url = `/uploads/videos/${req.file.filename}`;

      const id = await dbInsert(
        `INSERT INTO videos (title, description, category, source_type, url, duration_min, created_by, active, created_at)
         VALUES (?, ?, ?, 'local', ?, ?, ?, 1, ?)`,
        [
          videoTitle,
          String(description).trim(),
          String(category),
          url,
          Number(duration_min || 5),
          req.user.username,
          new Date().toISOString(),
        ]
      );
      res.status(201).json({ id, url });
    } catch (e) {
      res.status(500).json({ error: e.message || 'Error guardando video' });
    }
  });
});

app.delete(
  '/api/admin/videos/:id',
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await dbGet('SELECT * FROM videos WHERE id = ?', [id]);
    if (existing) {
      if (existing.url && existing.url.includes('.blob.vercel-storage.com') && process.env.BLOB_READ_WRITE_TOKEN) {
        try {
          await del(existing.url);
        } catch {
          // ignore cleanup failure
        }
      } else if (!IS_VERCEL && existing.source_type === 'local' && existing.url.startsWith('/uploads/videos/')) {
        const filePath = path.join(UPLOADS_DIR, path.basename(existing.url));
        if (fs.existsSync(filePath)) {
          try {
            fs.unlinkSync(filePath);
          } catch {
            // ignore
          }
        }
      }
    }
    await dbRun('DELETE FROM videos WHERE id = ?', [id]);
    res.json({ ok: true });
  })
);

// Serve built frontend in local production mode if dist/ exists
if (!IS_VERCEL) {
  const DIST_DIR = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err?.message || 'Error interno del servidor' });
});

if (!IS_VERCEL) {
  app.listen(PORT, () => {
    console.log(`PausaActiva API escuchando en http://localhost:${PORT}`);
  });
}

export default app;
