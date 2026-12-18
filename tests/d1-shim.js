// D1 de mentira sobre node:sqlite, para probar las consultas de server/src/d1.js y schema.sql.
import { readFileSync } from 'node:fs';

export async function sqliteD1(schemaPath) {
  let DatabaseSync;
  try { ({ DatabaseSync } = await import('node:sqlite')); } catch { return null; }
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    first: async () => db.prepare(sql).get(...args) ?? null,
    run: async () => db.prepare(sql).run(...args),
  });
  const d1 = {
    prepare: (sql) => stmt(sql),
    batch: async (list) => Promise.all(list.map((s) => s.run())),
    exec: (sql) => db.exec(sql),
  };
  if (schemaPath) db.exec(readFileSync(schemaPath, 'utf8'));
  return d1;
}
