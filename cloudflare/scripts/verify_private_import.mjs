#!/usr/bin/env node
// Local-only structural check. Prints table counts only, never row contents.
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const schemaPath = new URL('../migrations/0001_initial.sql', import.meta.url);
const dataPath = new URL('../private-import.sql', import.meta.url);
if (!fs.existsSync(dataPath)) {
  throw new Error('Private import is missing; run mysql_dump_to_d1.mjs first.');
}

const db = new DatabaseSync(':memory:');
try {
  db.exec(fs.readFileSync(schemaPath, 'utf8'));
  db.exec(fs.readFileSync(dataPath, 'utf8'));
  for (const table of ['admins', 'attendance_logs', 'messages', 'students']) {
    const row = db.prepare(`SELECT COUNT(*) AS row_count FROM "${table}"`).get();
    console.log(`${table}: ${row.row_count} rows imported into local SQLite check`);
  }
  const assignedGrade = db.prepare("PRAGMA table_info('admins')").all().some(col => col.name === 'assigned_grade');
  const guardianEmail = db.prepare("PRAGMA table_info('students')").all().some(col => col.name === 'guardian_email');
  if (!assignedGrade || !guardianEmail) throw new Error('Required account/student columns are missing.');
  console.log('Required teacher-assignment and guardian-email columns are present.');
} finally {
  db.close();
}
