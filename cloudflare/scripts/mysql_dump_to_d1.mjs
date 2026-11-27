#!/usr/bin/env node
// Convert this project's MySQL INSERT statements to SQLite/D1 SQL.
// Output contains student data and password hashes; keep it local/uncommitted.
import fs from 'node:fs';
import path from 'node:path';

const allowedTables = new Set(['admins', 'attendance_logs', 'messages', 'students']);
const escapes = new Map([
  ['0', '\0'], ['b', '\b'], ['n', '\n'], ['r', '\r'], ['t', '\t'],
  ['Z', '\x1a'], ['\\', '\\'], ["'", "'"], ['"', '"'], ['%', '%'], ['_', '_'],
]);

function splitStatements(sql) {
  const statements = [];
  let start = 0, quote = '', lineComment = false, blockComment = false;
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i], next = sql[i + 1] ?? '';
    if (lineComment) {
      if (ch === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (ch === '*' && next === '/') { blockComment = false; i += 1; }
      continue;
    }
    if (quote) {
      if ((quote === "'" || quote === '"') && ch === '\\' && next) { i += 1; continue; }
      if (ch === quote) {
        if (next === quote) { i += 1; continue; }
        quote = '';
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
    if (ch === '#' || (ch === '-' && next === '-' && (!sql[i + 2] || /\s/.test(sql[i + 2])))) {
      lineComment = true;
      if (ch === '-') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') { blockComment = true; i += 1; continue; }
    if (ch === ';') {
      const statement = sql.slice(start, i).trim();
      if (statement) statements.push(statement);
      start = i + 1;
    }
  }
  const tail = sql.slice(start).trim();
  if (tail) statements.push(tail);
  return statements;
}

function stripLeadingComments(statement) {
  let text = statement.trimStart();
  while (true) {
    if (text.startsWith('/*')) {
      const end = text.indexOf('*/', 2);
      if (end < 0) return '';
      text = text.slice(end + 2).trimStart();
      continue;
    }
    if (text.startsWith('#') || (text.startsWith('--') && (!text[2] || /\s/.test(text[2])))) {
      const end = text.indexOf('\n');
      if (end < 0) return '';
      text = text.slice(end + 1).trimStart();
      continue;
    }
    return text;
  }
}

function readQuoted(input, start) {
  const quote = input[start];
  let value = '';
  for (let i = start + 1; i < input.length; i += 1) {
    const ch = input[i], next = input[i + 1] ?? '';
    if (ch === '\\' && quote !== '`' && next) {
      value += escapes.get(next) ?? next;
      i += 1;
      continue;
    }
    if (ch === quote) {
      if (next === quote) { value += quote; i += 1; continue; }
      return { value, end: i + 1 };
    }
    value += ch;
  }
  throw new Error('Unterminated quoted SQL value.');
}

function parseValues(input) {
  let i = 0;
  const rows = [];
  while (i < input.length) {
    while (i < input.length && (input[i] === ',' || /\s/.test(input[i]))) i += 1;
    if (i >= input.length) break;
    if (input[i] !== '(') throw new Error(`Expected row at offset ${i}.`);
    i += 1;
    const row = [];
    while (true) {
      while (i < input.length && /\s/.test(input[i])) i += 1;
      if (i >= input.length) throw new Error('Unterminated VALUES row.');
      if (input[i] === "'" || input[i] === '"') {
        const parsed = readQuoted(input, i);
        row.push({ type: 'text', value: parsed.value });
        i = parsed.end;
      } else {
        const start = i;
        while (i < input.length && input[i] !== ',' && input[i] !== ')') i += 1;
        const atom = input.slice(start, i).trim();
        const valid = /^(?:NULL|DEFAULT|TRUE|FALSE|[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?|X'[0-9a-fA-F]*')$/i;
        if (!atom || !valid.test(atom)) throw new Error(`Unsupported SQL value token at offset ${start}.`);
        row.push({ type: 'sql', value: /^(NULL|DEFAULT|TRUE|FALSE)$/i.test(atom) ? atom.toUpperCase() : atom });
      }
      while (i < input.length && /\s/.test(input[i])) i += 1;
      if (input[i] === ',') { i += 1; continue; }
      if (input[i] === ')') { i += 1; break; }
      throw new Error(`Expected comma or closing parenthesis at offset ${i}.`);
    }
    rows.push(row);
  }
  return rows;
}

function quoteValue(value) {
  return value.type === 'sql' ? value.value : `'${value.value.replaceAll("'", "''")}'`;
}

function convertInsert(statement) {
  const match = statement.match(/^\s*(INSERT(?:\s+IGNORE)?|REPLACE)\s+INTO\s+`?([A-Za-z_][\w]*)`?\s*(\([^)]*\))?\s+VALUES\s*([\s\S]*)$/i);
  if (!match) return null;
  const [, mode, table, columns, valuesText] = match;
  if (!allowedTables.has(table)) throw new Error(`Unexpected table in dump: ${table}`);
  const rows = parseValues(valuesText);
  if (!rows.length) return null;
  let insertVerb = 'INSERT';
  if (/^REPLACE/i.test(mode)) insertVerb = 'INSERT OR REPLACE';
  else if (/IGNORE/i.test(mode)) insertVerb = 'INSERT OR IGNORE';
  let columnSql = '';
  if (columns) {
    const names = [...columns.matchAll(/`([^`]+)`|([A-Za-z_][\w]*)/g)].map(m => m[1] ?? m[2]);
    if (!names.length) throw new Error(`Could not parse columns for ${table}.`);
    columnSql = ` (${names.map(name => `"${name.replaceAll('"', '""')}"`).join(', ')})`;
  }
  const rowSql = rows.map(row => `(${row.map(quoteValue).join(', ')})`).join(',\n');
  return { sql: `${insertVerb} INTO "${table}"${columnSql} VALUES\n${rowSql};`, table, count: rows.length };
}

function main() {
  const [inputPath, outputPath] = process.argv.slice(2);
  if (!inputPath || !outputPath) {
    throw new Error('Usage: node mysql_dump_to_d1.mjs <input.sql> <private-output.sql>');
  }
  const source = fs.readFileSync(inputPath, 'utf8').replace(/^\uFEFF/, '');
  const outputs = [];
  const counts = new Map();
  for (const rawStatement of splitStatements(source)) {
    const statement = stripLeadingComments(rawStatement);
    if (!/^\s*(INSERT|REPLACE)\b/i.test(statement)) continue;
    const converted = convertInsert(statement);
    if (!converted) throw new Error('Found an INSERT statement that could not be converted safely.');
    outputs.push(converted.sql);
    counts.set(converted.table, (counts.get(converted.table) ?? 0) + converted.count);
  }
  if (!outputs.length) throw new Error('No supported INSERT statements were found.');
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${outputs.join('\n\n')}\n`, 'utf8');
  console.log('Converted rows by table:');
  for (const [table, count] of [...counts].sort(([a], [b]) => a.localeCompare(b))) {
    console.log(`  ${table}: ${count}`);
  }
  console.log(`Private import file: ${outputPath}`);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Conversion failed.');
  process.exitCode = 1;
}
