export type Migration = {
  version: number;
  statements: readonly string[];
  /**
   * `off` when the migration rebuilds a table other tables reference.
   * SQLite cascades a DROP while foreign keys are enabled, so the runner
   * pauses them for that migration and checks integrity before recording it.
   */
  foreignKeys?: 'on' | 'off';
};

export function pendingMigrations(
  appliedVersions: readonly number[],
  migrations: readonly Migration[],
): Migration[] {
  assertMigrationSequence(migrations);
  const applied = new Set(appliedVersions);
  return [...migrations]
    .sort((a, b) => a.version - b.version)
    .filter((migration) => !applied.has(migration.version));
}

export function assertMigrationSequence(migrations: readonly Migration[]): void {
  const versions = migrations.map((migration) => migration.version);
  if (new Set(versions).size !== versions.length) {
    throw new Error('Migration versions must be unique');
  }
  const sorted = [...versions].sort((a, b) => a - b);
  for (let index = 0; index < sorted.length; index += 1) {
    const expected = index + 1;
    if (sorted[index] !== expected) {
      throw new Error(`Migration versions must be contiguous from 1; missing ${expected}`);
    }
  }
}
