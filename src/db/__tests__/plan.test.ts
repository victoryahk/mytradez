import { MIGRATIONS } from '../migrations';
import { pendingMigrations, type Migration } from '../plan';

describe('pendingMigrations', () => {
  it('accepts the shipped sequence and skips versions already applied', () => {
    const versions = MIGRATIONS.map((migration) => migration.version);
    expect(pendingMigrations([], MIGRATIONS).map((migration) => migration.version)).toEqual(
      [...versions].sort((a, b) => a - b),
    );
    expect(pendingMigrations(versions, MIGRATIONS)).toEqual([]);
  });

  it('applies missing versions in order', () => {
    const migrations: Migration[] = [
      { version: 2, statements: ['select 2'] },
      { version: 1, statements: ['select 1'] },
    ];
    expect(pendingMigrations([1], migrations).map((migration) => migration.version)).toEqual([2]);
  });

  it('rejects duplicate or gapped versions', () => {
    expect(() => pendingMigrations([], [{ version: 1, statements: [] }, { version: 1, statements: [] }])).toThrow(
      /unique/i,
    );
    expect(() =>
      pendingMigrations([], [
        { version: 1, statements: [] },
        { version: 3, statements: [] },
      ]),
    ).toThrow(/missing 2/);
  });
});
