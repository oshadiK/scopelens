import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const dir = path.join(process.cwd(), 'data');
fs.mkdirSync(dir, { recursive: true });

// keep one connection alive across hot reloads
export const db = (globalThis.__scopelensDb ||= (() => {
  const d = new Database(path.join(dir, 'scopelens.db'));
  d.pragma('journal_mode = WAL');
  d.pragma('foreign_keys = ON');
  d.exec(`
    CREATE TABLE IF NOT EXISTS projects(
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, baseline_days REAL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS versions(
      id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      version_no INTEGER NOT NULL, notes TEXT NOT NULL, result TEXT NOT NULL, engine TEXT, req_count INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS change_requests(
      id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      title TEXT NOT NULL, description TEXT DEFAULT '', requested_by TEXT DEFAULT '', type TEXT DEFAULT 'New feature',
      status TEXT DEFAULT 'Proposed', effort_days REAL DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
  `);
  return d;
})());
