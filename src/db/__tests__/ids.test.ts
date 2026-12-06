import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createId } from '../ids';
import { migrate } from '../migrate';
import { insertRule } from '../rules';
import { insertTag } from '../tags';
import { insertTrade } from '../trades';
import type { NewTrade } from '../types';
import { openMemoryDatabase } from './memory';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function stock(): NewTrade {
  return {
    symbol: 'NVDA',
    side: 'long',
    instrument: 'stock',
    status: 'open',
    quantity: 1,
    multiplier: 1,
    entryPriceCents: 1000,
    exitPriceCents: null,
    stopPriceCents: null,
    targetPriceCents: null,
    feesCents: 0,
    openedAt: '2026-01-02T15:00:00.000Z',
    closedAt: null,
    notes: '',
    screenshotPath: null,
    underlying: null,
    optionType: null,
    strikeCents: null,
    expiration: null,
  };
}

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === '__tests__' || entry.name === 'node_modules') {
      continue;
    }
    const full = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...sourceFiles(full));
    } else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

describe('createId', () => {
  it('saves a trade, a rule, and a tag when crypto.randomUUID is missing', async () => {
    const cryptoApi = globalThis.crypto;
    const original = cryptoApi.randomUUID;
    Object.defineProperty(cryptoApi, 'randomUUID', {
      configurable: true,
      writable: true,
      value: undefined,
    });
    try {
      expect(cryptoApi.randomUUID).toBeUndefined();
      expect(createId()).toMatch(UUID_V4);

      const db = openMemoryDatabase();
      await migrate(db);
      const trade = await insertTrade(db, stock());
      const rule = await insertRule(db, { name: 'sell short', description: '', active: true });
      const tag = await insertTag(db, 'Breakout');

      expect(trade.symbol).toBe('NVDA');
      expect(trade.id).toMatch(UUID_V4);
      expect(rule.id).toMatch(UUID_V4);
      expect(tag.id).toMatch(UUID_V4);
      expect(new Set([trade.id, rule.id, tag.id]).size).toBe(3);
    } finally {
      Object.defineProperty(cryptoApi, 'randomUUID', {
        configurable: true,
        writable: true,
        value: original,
      });
    }
  });

  it('does not call crypto.randomUUID from app code', () => {
    const root = process.cwd();
    const files = [...sourceFiles(join(root, 'src')), ...sourceFiles(join(root, 'app'))];
    const hits = files.filter((file) => /\brandomUUID\b/.test(readFileSync(file, 'utf8')));
    expect(hits).toEqual([]);
  });
});
