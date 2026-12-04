import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';
import { encryptSecret, hashPassword } from './crypto.js';

const IS_PG = Boolean(process.env.DATABASE_URL);
let pgSql = null;
let sqliteDb = null;
let initPromise = null;

function toPgSql(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

async function getPg() {
  if (!pgSql) {
    pgSql = neon(process.env.DATABASE_URL);
  }
  return pgSql;
}

async function getSqlite() {
  if (!sqliteDb) {
    const { DatabaseSync } = await import('node:sqlite');
    const dataDir = process.env.VERCEL
      ? path.join('/tmp', 'pausa-activa-data')
      : path.resolve(process.cwd(), 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    const dbPath = path.join(dataDir, 'pausas_activas.db');
    sqliteDb = new DatabaseSync(dbPath);
    sqliteDb.exec('PRAGMA journal_mode = WAL;');
    sqliteDb.exec('PRAGMA foreign_keys = ON;');
  }
  return sqliteDb;
}

export async function dbAll(sql, params = []) {
  if (IS_PG) {
    const pg = await getPg();
    return await pg.query(toPgSql(sql), params);
  }
  const db = await getSqlite();
  return db.prepare(sql).all(...params);
}

export async function dbGet(sql, params = []) {
  const rows = await dbAll(sql, params);
  return rows[0] || null;
}

export async function dbRun(sql, params = []) {
  if (IS_PG) {
    const pg = await getPg();
    await pg.query(toPgSql(sql), params);
    return;
  }
  const db = await getSqlite();
  db.prepare(sql).run(...params);
}

export async function dbInsert(sql, params = []) {
  if (IS_PG) {
    const pg = await getPg();
    const withReturning = /\bRETURNING\b/i.test(sql) ? sql : `${sql} RETURNING id`;
    const rows = await pg.query(toPgSql(withReturning), params);
    return Number(rows[0]?.id || 0);
  }
  const db = await getSqlite();
  const info = db.prepare(sql).run(...params);
  return Number(info.lastInsertRowid);
}

export function getLocalDateStr(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.APP_TIMEZONE || 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export const DEFAULT_SETTINGS = {
  company_name: 'ActiVamente · Equipo Remoto',
  pausa_activa_min: 10,
  almuerzo_min: 60,
  bano_min: 10,
  break_min: 15,
  falla_alert_min: 15,
  auto_reminder_interval_min: 120,
  visual_20_20_20_enabled: true,
  sound_enabled_default: true,
  enabled_modules: [
    'videos',
    'english',
    'visual',
    'breathing',
    'mobility',
    'braingym',
    'ergonomics',
  ],
};

export async function getSettingsObject() {
  const rows = await dbAll('SELECT key, value FROM settings');
  const out = { ...DEFAULT_SETTINGS, blob_enabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN) };
  for (const r of rows) {
    try {
      out[r.key] = JSON.parse(r.value);
    } catch {
      out[r.key] = r.value;
    }
  }
  return out;
}

export async function setSetting(key, value) {
  await dbRun(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, JSON.stringify(value)]
  );
}

async function createSchemaPg() {
  const pg = await getPg();
  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT DEFAULT '',
      department TEXT DEFAULT 'Operaciones',
      shift_label TEXT DEFAULT '08:00 - 17:00',
      role TEXT NOT NULL DEFAULT 'user',
      active INTEGER NOT NULL DEFAULT 1,
      password_hash TEXT NOT NULL,
      password_enc TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_login_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS password_history (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      password_hash TEXT NOT NULL,
      password_enc TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      reason TEXT DEFAULT 'Actualización de clave',
      is_current INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS credential_dispatches (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      channel TEXT NOT NULL,
      sent_by TEXT NOT NULL,
      note TEXT DEFAULT '',
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS schedules (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      time_hhmm TEXT NOT NULL,
      days_json TEXT NOT NULL DEFAULT '[1,2,3,4,5]',
      target_type TEXT NOT NULL DEFAULT 'all',
      target_value TEXT DEFAULT '',
      message TEXT NOT NULL DEFAULT '¡Es hora de tu Pausa Activa! Desconéctate unos minutos, estira y recarga energía.',
      duration_min INTEGER NOT NULL DEFAULT 10,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS work_sessions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      work_date TEXT NOT NULL,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      hydration_glasses INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS activity_logs (
      id SERIAL PRIMARY KEY,
      session_id INTEGER NOT NULL REFERENCES work_sessions(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      module_used TEXT DEFAULT '',
      detail TEXT DEFAULT '',
      started_at TEXT NOT NULL,
      ended_at TEXT,
      allowed_seconds INTEGER NOT NULL DEFAULT 0,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      exceeded INTEGER NOT NULL DEFAULT 0,
      resolved INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS videos (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      category TEXT NOT NULL DEFAULT 'integral',
      source_type TEXT NOT NULL DEFAULT 'youtube',
      url TEXT NOT NULL,
      duration_min INTEGER NOT NULL DEFAULT 5,
      created_by TEXT DEFAULT 'admin',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS live_alerts (
      id TEXT PRIMARY KEY,
      target_user_id TEXT NOT NULL DEFAULT 'all',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      duration_min INTEGER NOT NULL DEFAULT 10,
      triggered_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
  ];
  for (const st of statements) {
    await pg.query(st);
  }
}

async function createSchemaSqlite() {
  const db = await getSqlite();
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT DEFAULT '',
      department TEXT DEFAULT 'Operaciones',
      shift_label TEXT DEFAULT '08:00 - 17:00',
      role TEXT NOT NULL DEFAULT 'user',
      active INTEGER NOT NULL DEFAULT 1,
      password_hash TEXT NOT NULL,
      password_enc TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS password_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      password_hash TEXT NOT NULL,
      password_enc TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      reason TEXT DEFAULT 'Actualización de clave',
      is_current INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS credential_dispatches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      channel TEXT NOT NULL,
      sent_by TEXT NOT NULL,
      note TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      time_hhmm TEXT NOT NULL,
      days_json TEXT NOT NULL DEFAULT '[1,2,3,4,5]',
      target_type TEXT NOT NULL DEFAULT 'all',
      target_value TEXT DEFAULT '',
      message TEXT NOT NULL DEFAULT '¡Es hora de tu Pausa Activa! Desconéctate unos minutos, estira y recarga energía.',
      duration_min INTEGER NOT NULL DEFAULT 10,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS work_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      work_date TEXT NOT NULL,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      hydration_glasses INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      module_used TEXT DEFAULT '',
      detail TEXT DEFAULT '',
      started_at TEXT NOT NULL,
      ended_at TEXT,
      allowed_seconds INTEGER NOT NULL DEFAULT 0,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      exceeded INTEGER NOT NULL DEFAULT 0,
      resolved INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (session_id) REFERENCES work_sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      category TEXT NOT NULL DEFAULT 'integral',
      source_type TEXT NOT NULL DEFAULT 'youtube',
      url TEXT NOT NULL,
      duration_min INTEGER NOT NULL DEFAULT 5,
      created_by TEXT DEFAULT 'admin',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS live_alerts (
      id TEXT PRIMARY KEY,
      target_user_id TEXT NOT NULL DEFAULT 'all',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      duration_min INTEGER NOT NULL DEFAULT 10,
      triggered_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

const EQUIPO = [
  { username: 'jullie.silva', full_name: 'Jullie Viviana Silva Cer\u00f3n', email: 'jullie.silva@activamente.local', department: 'Coordinadora de Bienestar', pass: '472562' },
  { username: 'jose.renteria', full_name: 'Jos\u00e9 Fernando Renter\u00eda Esteban', email: 'jose.renteria@activamente.local', department: 'Analista de Operaciones', pass: '690267' },
  { username: 'edwar.ordonez', full_name: 'Edwar Giobany Ord\u00f3\u00f1ez Toro', email: 'edwar.ordonez@activamente.local', department: 'Desarrollador de Software', pass: '798675' },
  { username: 'leidy.aguado', full_name: 'Leidy Carolina Aguado Valencia', email: 'leidy.aguado@activamente.local', department: 'Analista de Talento Humano', pass: '396508' },
];

async function ensureTeamUsers() {
  const nowIso = new Date().toISOString();
  for (const m of EQUIPO) {
    const existing = await dbGet('SELECT username FROM users WHERE username = ?', [m.username]);
    if (existing) continue;
    const pHash = hashPassword(m.pass);
    const pEnc = encryptSecret(m.pass);
    const userId = await dbInsert(
      'INSERT INTO users (username, full_name, email, department, shift_label, role, active, password_hash, password_enc, created_at, updated_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [m.username, m.full_name, m.email, m.department, '08:00 - 17:00', 'user', 1, pHash, pEnc, nowIso, nowIso, nowIso]
    );
    await dbRun(
      'INSERT INTO password_history (user_id, password_hash, password_enc, changed_by, reason, is_current, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [userId, pHash, pEnc, 'admin', 'Creacion de cuenta', 1, nowIso]
    );
  }
}
async function seedDefaults() {
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    const existing = await dbGet('SELECT key FROM settings WHERE key = ?', [k]);
    if (!existing) {
      await setSetting(k, v);
    }
  }

  const countRow = await dbGet('SELECT COUNT(*) as c FROM users');
  if (Number(countRow?.c || 0) > 0) return;

  const now = new Date();
  const nowIso = now.toISOString();

  const createSeedUser = async (u, initialPassword, priorPassword = null) => {
    const pHash = hashPassword(initialPassword);
    const pEnc = encryptSecret(initialPassword);
    const userId = await dbInsert(
      `INSERT INTO users (username, full_name, email, department, shift_label, role, active, password_hash, password_enc, created_at, updated_at, last_login_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        u.username,
        u.full_name,
        u.email,
        u.department,
        u.shift_label,
        u.role,
        1,
        pHash,
        pEnc,
        nowIso,
        nowIso,
        u.last_login_at || null,
      ]
    );
    if (priorPassword) {
      const oldDate = new Date(now.getTime() - 1000 * 60 * 60 * 24 * 15).toISOString();
      await dbRun(
        `INSERT INTO password_history (user_id, password_hash, password_enc, changed_by, reason, is_current, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [userId, hashPassword(priorPassword), encryptSecret(priorPassword), 'admin', 'Contraseña inicial anterior', 0, oldDate]
      );
    }
    await dbRun(
      `INSERT INTO password_history (user_id, password_hash, password_enc, changed_by, reason, is_current, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        pHash,
        pEnc,
        'admin',
        priorPassword ? 'Cambio programado por administrador' : 'Creación de cuenta',
        1,
        nowIso,
      ]
    );
    return userId;
  };

  await createSeedUser(
    {
      username: 'admin',
      full_name: 'Administrador General',
      email: 'admin@pausaactiva.local',
      department: 'Talento Humano y SST',
      shift_label: '08:00 - 17:00',
      role: 'admin',
      last_login_at: nowIso,
    },
    'Admin2026!'
  );

  const mariaId = await createSeedUser(
    {
      username: 'maria.gomez',
      full_name: 'María Gómez',
      email: 'maria.gomez@empresa.com',
      department: 'Operaciones',
      shift_label: '08:00 - 17:00',
      role: 'user',
      last_login_at: new Date(now.getTime() - 1000 * 60 * 115).toISOString(),
    },
    'Usuario2026!',
    'ClaveAntigua123!'
  );

  const carlosId = await createSeedUser(
    {
      username: 'carlos.ruiz',
      full_name: 'Carlos Ruiz',
      email: 'carlos.ruiz@empresa.com',
      department: 'Soporte Técnico',
      shift_label: '08:00 - 17:00',
      role: 'user',
      last_login_at: new Date(now.getTime() - 1000 * 60 * 95).toISOString(),
    },
    'Usuario2026!'
  );

  const lauraId = await createSeedUser(
    {
      username: 'laura.mendez',
      full_name: 'Laura Méndez',
      email: 'laura.mendez@empresa.com',
      department: 'Atención al Cliente',
      shift_label: '09:00 - 18:00',
      role: 'user',
      last_login_at: new Date(now.getTime() - 1000 * 60 * 65).toISOString(),
    },
    'Usuario2026!'
  );

  const andresId = await createSeedUser(
    {
      username: 'andres.silva',
      full_name: 'Andrés Silva',
      email: 'andres.silva@empresa.com',
      department: 'Desarrollo',
      shift_label: '08:30 - 17:30',
      role: 'user',
      last_login_at: new Date(now.getTime() - 1000 * 60 * 60 * 20).toISOString(),
    },
    'Usuario2026!'
  );

  const schedSql = `INSERT INTO schedules (title, time_hhmm, days_json, target_type, target_value, message, duration_min, active, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
  await dbRun(schedSql, [
    'Pausa Activa · Mañana (Movilidad y Visión)',
    '10:00',
    JSON.stringify([1, 2, 3, 4, 5]),
    'all',
    '',
    '¡Es hora de tu Pausa Activa de la mañana! Estira cuello, hombros y descansa tu vista 10 minutos.',
    10,
    1,
    nowIso,
  ]);
  await dbRun(schedSql, [
    'Pausa Activa · Tarde (Activación y Mente)',
    '15:30',
    JSON.stringify([1, 2, 3, 4, 5]),
    'all',
    '',
    '¡Es hora de tu Pausa Activa de la tarde! Levántate, hidrátate y desconecta tu mente por 10 minutos.',
    10,
    1,
    nowIso,
  ]);
  await dbRun(schedSql, [
    'Micro-Pausa · Cierre Ergonómico',
    '17:00',
    JSON.stringify([1, 2, 3, 4, 5]),
    'all',
    '',
    'Cierra tu jornada liberando tensión en espalda y muñecas con 5 minutos de estiramiento.',
    5,
    1,
    nowIso,
  ]);

  const starterVideos = [
    {
      title: 'Pausa Activa Completa en Oficina y Teletrabajo (5 min)',
      description:
        'Rutina guiada de estiramiento general para cuello, hombros, espalda y brazos frente al computador.',
      category: 'integral',
      url: 'https://www.youtube.com/watch?v=6fnLKyRJsrs',
      duration_min: 5,
    },
    {
      title: 'Ejercicios para Cuello y Hombros · Alivio de Tensión',
      description:
        'Movilidad cervical suave y liberación de trapecios ideal tras 2 horas frente a la pantalla.',
      category: 'cuello_hombros',
      url: 'https://www.youtube.com/watch?v=SedzswEwpPw',
      duration_min: 6,
    },
    {
      title: 'Estiramientos de Manos y Muñecas (Prevención Túnel Carpiano)',
      description:
        'Ejercicios rápidos para relajar flexores y extensores de muñeca tras uso prolongado de teclado y ratón.',
      category: 'manos_munecas',
      url: 'https://www.youtube.com/watch?v=EiRC80FJbHU',
      duration_min: 5,
    },
    {
      title: 'Movilidad de Espalda y Postura desde la Silla',
      description:
        'Secuencia para descomprimir zona lumbar y abrir el pecho sin necesidad de equipo.',
      category: 'espalda_postura',
      url: 'https://www.youtube.com/watch?v=M-8FvC3GD8c',
      duration_min: 7,
    },
    {
      title: 'Activación de Piernas y Circulación de Pie',
      description:
        'Elevaciones de talones, movilidad de cadera y activación venosa para combatir el sedentarismo.',
      category: 'piernas_circulacion',
      url: 'https://www.youtube.com/watch?v=tAUf7aajBWE',
      duration_min: 6,
    },
  ];
  for (const v of starterVideos) {
    await dbRun(
      `INSERT INTO videos (title, description, category, source_type, url, duration_min, created_by, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [v.title, v.description, v.category, 'youtube', v.url, v.duration_min, 'admin', 1, nowIso]
    );
  }

  const sessSql = `INSERT INTO work_sessions (user_id, work_date, started_at, ended_at, status, hydration_glasses)
                   VALUES (?, ?, ?, ?, ?, ?)`;
  const logSql = `INSERT INTO activity_logs (session_id, user_id, type, module_used, detail, started_at, ended_at, allowed_seconds, duration_seconds, exceeded, resolved)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

  const todayStr = getLocalDateStr(now);

  const mStart = new Date(now.getTime() - 115 * 60 * 1000);
  const mBreakStart = new Date(now.getTime() - 45 * 60 * 1000);
  const mBreakEnd = new Date(now.getTime() - 36 * 60 * 1000);
  const mSessId = await dbInsert(sessSql, [mariaId, todayStr, mStart.toISOString(), null, 'active', 3]);
  await dbRun(logSql, [mSessId, mariaId, 'working', '', 'Inicio de jornada', mStart.toISOString(), mBreakStart.toISOString(), 0, 70 * 60, 0, 0]);
  await dbRun(logSql, [mSessId, mariaId, 'pausa_activa', 'videos', 'Pausa Activa Completa en Oficina', mBreakStart.toISOString(), mBreakEnd.toISOString(), 600, 540, 0, 0]);
  await dbRun(logSql, [mSessId, mariaId, 'working', '', 'Retorno al trabajo', mBreakEnd.toISOString(), null, 0, 0, 0, 0]);

  const cStart = new Date(now.getTime() - 95 * 60 * 1000);
  const cBathStart = new Date(now.getTime() - 50 * 60 * 1000);
  const cBathEnd = new Date(now.getTime() - 43 * 60 * 1000);
  const cPaStart = new Date(now.getTime() - 4 * 60 * 1000);
  const cSessId = await dbInsert(sessSql, [carlosId, todayStr, cStart.toISOString(), null, 'active', 2]);
  await dbRun(logSql, [cSessId, carlosId, 'working', '', 'Inicio de jornada', cStart.toISOString(), cBathStart.toISOString(), 0, 45 * 60, 0, 0]);
  await dbRun(logSql, [cSessId, carlosId, 'bano', '', 'Ida al baño', cBathStart.toISOString(), cBathEnd.toISOString(), 600, 420, 0, 0]);
  await dbRun(logSql, [cSessId, carlosId, 'working', '', 'Retorno al trabajo', cBathEnd.toISOString(), cPaStart.toISOString(), 0, 39 * 60, 0, 0]);
  await dbRun(logSql, [cSessId, carlosId, 'pausa_activa', 'english', 'Micro-lección de Inglés', cPaStart.toISOString(), null, 600, 0, 0, 0]);

  const lStart = new Date(now.getTime() - 65 * 60 * 1000);
  const lBrkStart = new Date(now.getTime() - 28 * 60 * 1000);
  const lBrkEnd = new Date(now.getTime() - 15 * 60 * 1000);
  const lSessId = await dbInsert(sessSql, [lauraId, todayStr, lStart.toISOString(), null, 'active', 2]);
  await dbRun(logSql, [lSessId, lauraId, 'working', '', 'Inicio de jornada', lStart.toISOString(), lBrkStart.toISOString(), 0, 37 * 60, 0, 0]);
  await dbRun(logSql, [lSessId, lauraId, 'break', '', 'Break café e hidratación', lBrkStart.toISOString(), lBrkEnd.toISOString(), 900, 780, 0, 0]);
  await dbRun(logSql, [lSessId, lauraId, 'working', '', 'Retorno al trabajo', lBrkEnd.toISOString(), null, 0, 0, 0, 0]);

  const demoModules = ['videos', 'english', 'breathing', 'visual', 'mobility', 'braingym'];
  const demoUsers = [mariaId, carlosId, lauraId, andresId];
  for (let daysAgo = 1; daysAgo <= 4; daysAgo++) {
    const dayDate = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const dayStr = getLocalDateStr(dayDate);
    for (let idx = 0; idx < demoUsers.length; idx++) {
      const uid = demoUsers[idx];
      const s0 = new Date(dayDate);
      s0.setHours(8, 5 + idx * 7, 0, 0);
      const sEnd = new Date(dayDate);
      sEnd.setHours(17, 0, 0, 0);
      const sid = await dbInsert(sessSql, [
        uid,
        dayStr,
        s0.toISOString(),
        sEnd.toISOString(),
        'completed',
        5 + (idx % 3),
      ]);

      const pa1Start = new Date(dayDate);
      pa1Start.setHours(10, 0, 0, 0);
      const pa1End = new Date(pa1Start.getTime() + 9 * 60 * 1000);
      await dbRun(logSql, [sid, uid, 'working', '', 'Bloque mañana', s0.toISOString(), pa1Start.toISOString(), 0, Math.round((pa1Start - s0) / 1000), 0, 0]);
      await dbRun(logSql, [sid, uid, 'pausa_activa', demoModules[(daysAgo + idx) % demoModules.length], 'Pausa activa mañana', pa1Start.toISOString(), pa1End.toISOString(), 600, 540, 0, 0]);

      const lunchStart = new Date(dayDate);
      lunchStart.setHours(12, 30, 0, 0);
      const lunchEnd = new Date(lunchStart.getTime() + 58 * 60 * 1000);
      await dbRun(logSql, [sid, uid, 'working', '', 'Bloque mediodía', pa1End.toISOString(), lunchStart.toISOString(), 0, Math.round((lunchStart - pa1End) / 1000), 0, 0]);
      await dbRun(logSql, [sid, uid, 'almuerzo', '', 'Hora de almuerzo', lunchStart.toISOString(), lunchEnd.toISOString(), 3600, 3480, 0, 0]);

      const pa2Start = new Date(dayDate);
      pa2Start.setHours(15, 30, 0, 0);
      const pa2End = new Date(pa2Start.getTime() + 10 * 60 * 1000);
      await dbRun(logSql, [sid, uid, 'working', '', 'Bloque tarde', lunchEnd.toISOString(), pa2Start.toISOString(), 0, Math.round((pa2Start - lunchEnd) / 1000), 0, 0]);
      await dbRun(logSql, [sid, uid, 'pausa_activa', demoModules[(daysAgo + idx + 2) % demoModules.length], 'Pausa activa tarde', pa2Start.toISOString(), pa2End.toISOString(), 600, 600, 0, 0]);

      await dbRun(logSql, [sid, uid, 'working', '', 'Cierre de jornada', pa2End.toISOString(), sEnd.toISOString(), 0, Math.round((sEnd - pa2End) / 1000), 0, 0]);
    }
  }
}

export async function ensureDb() {
  if (!initPromise) {
    initPromise = (async () => {
      if (IS_PG) {
        await createSchemaPg();
      } else {
        await createSchemaSqlite();
      }
      await seedDefaults();
      try { await ensureTeamUsers(); console.log('ensureTeamUsers OK'); } catch (e) { console.error('ensureTeamUsers FALLO:', e); }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}
