// D1 de prueba sobre node:sqlite, con la misma interfaz mínima que usa la API.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import type { D1Like, D1Result, D1Statement } from "../server/vales/api.ts";

export function createTestDb(): D1Like {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(readFileSync(new URL("../migrations/0001_vales.sql", import.meta.url), "utf8"));

  const stmt = (sql: string, values: unknown[] = []): D1Statement => ({
    bind: (...v: unknown[]) => stmt(sql, v),
    first: async <T>() => (db.prepare(sql).get(...(values as never[])) as T) ?? null,
    all: async <T>() => ({ results: db.prepare(sql).all(...(values as never[])) as T[] }),
    run: async () => {
      const r = db.prepare(sql).run(...(values as never[]));
      return { meta: { changes: Number(r.changes) } } as D1Result;
    },
  });

  return {
    prepare: (sql) => stmt(sql),
    batch: async (statements) => {
      db.exec("BEGIN");
      try {
        const out: D1Result[] = [];
        for (const s of statements) out.push(await s.run());
        db.exec("COMMIT");
        return out;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
