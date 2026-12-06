import type { SQLiteDatabase } from 'expo-sqlite';

import { MIGRATIONS } from './migrations';
import { pendingMigrations, type Migration } from './plan';

const MIGRATION_TABLE = `CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY NOT NULL,
  applied_at TEXT NOT NULL
)`;

export async function migrate(
  db: SQLiteDatabase,
  migrations: readonly Migration[] = MIGRATIONS,
): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON');
  await db.execAsync(MIGRATION_TABLE);
  const applied = await db.getAllAsync<{ version: number }>(
    'SELECT version FROM schema_migrations ORDER BY version ASC',
  );
  const pending = pendingMigrations(
    applied.map((row) => row.version),
    migrations,
  );
  for (const migration of pending) {
    await applyMigration(db, migration);
  }
}

async function applyMigration(db: SQLiteDatabase, migration: Migration): Promise<void> {
  const pauseForeignKeys = foreignKeysPaused(migration);
  if (pauseForeignKeys) {
    await db.execAsync('PRAGMA foreign_keys = OFF');
  }
  try {
    await db.withTransactionAsync(async () => {
      for (const statement of migration.statements) {
        await db.execAsync(statement);
      }
      if (pauseForeignKeys) {
        const violations = await db.getAllAsync<unknown>('PRAGMA foreign_key_check');
        if (violations.length > 0) {
          throw new Error(`Migration ${migration.version} left foreign key violations`);
        }
      }
      await db.runAsync(
        'INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)',
        [migration.version, new Date().toISOString()],
      );
    });
  } finally {
    if (pauseForeignKeys) {
      await db.execAsync('PRAGMA foreign_keys = ON');
    }
  }
}

function foreignKeysPaused(migration: Migration): boolean {
  const mode = migration.foreignKeys ?? 'on';
  switch (mode) {
    case 'on':
      return false;
    case 'off':
      return true;
    default: {
      const unexpected: never = mode;
      throw new Error(`Unknown foreign key mode: ${String(unexpected)}`);
    }
  }
}
