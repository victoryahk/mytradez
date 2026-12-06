import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';

type Param = string | number | null;

function bind(params?: unknown): Param[] {
  if (params == null) {
    return [];
  }
  if (Array.isArray(params)) {
    return params as Param[];
  }
  throw new Error('Test database only accepts array parameters');
}

export function openMemoryDatabase(): SQLiteDatabase {
  const db = new DatabaseSync(':memory:');
  let depth = 0;
  const api = {
    async execAsync(source: string): Promise<void> {
      try {
        db.exec(source);
      } catch (error) {
        throw asError(error);
      }
    },
    async runAsync(source: string, params?: unknown): Promise<{ changes: number; lastInsertRowId: number }> {
      try {
        const result = db.prepare(source).run(...bind(params));
        return { changes: result.changes, lastInsertRowId: 0 };
      } catch (error) {
        throw asError(error);
      }
    },
    async getAllAsync<T>(source: string, params?: unknown): Promise<T[]> {
      return db.prepare(source).all(...bind(params)) as T[];
    },
    async getFirstAsync<T>(source: string, params?: unknown): Promise<T | null> {
      const row = db.prepare(source).get(...bind(params));
      return (row as T | undefined) ?? null;
    },
    async withTransactionAsync(task: () => Promise<void>): Promise<void> {
      if (depth > 0) {
        await task();
        return;
      }
      depth += 1;
      db.exec('BEGIN');
      try {
        await task();
        db.exec('COMMIT');
      } catch (error) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // Keep the error from the migration or write.
        }
        throw error;
      } finally {
        depth -= 1;
      }
    },
  };
  return api as unknown as SQLiteDatabase;
}

function asError(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }
  if (typeof error === 'object' && error != null && 'message' in error && typeof error.message === 'string') {
    return new Error(error.message);
  }
  return new Error('Database request failed');
}
