import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { appLockEnabled } from '../lock/policy';
import { sharedJournalGate } from './journalGate';
import { migrate } from './migrate';
import { APP_LOCK_PREFERENCE_KEY, getPreference, THEME_PREFERENCE_KEY } from './preferences';

export const DATABASE_NAME = 'mytradez.db';

export type OpenedJournal = {
  db: SQLiteDatabase;
  scheme: 'dark' | 'light';
  appLock: boolean;
};

const JOURNAL_GATE_KEY = 'mytradez.journal';
const PAGE_HIDE_KEY = 'mytradez.journalPageHide';

const journalGate = sharedJournalGate<OpenedJournal>(JOURNAL_GATE_KEY);

export function openJournal(): Promise<OpenedJournal> {
  return journalGate.open(openOnce);
}

function releaseJournal(): void {
  const opened = journalGate.drop();
  if (!opened) {
    return;
  }
  try {
    opened.db.closeSync();
  } catch {
    void opened.db.closeAsync().catch(() => undefined);
  }
}

if (typeof window !== 'undefined') {
  const host = globalThis as typeof globalThis & Record<string, boolean | undefined>;
  if (!host[PAGE_HIDE_KEY]) {
    host[PAGE_HIDE_KEY] = true;
    window.addEventListener('pagehide', releaseJournal);
  }
}

async function openOnce(): Promise<OpenedJournal> {
  const db = await openDatabaseAsync(DATABASE_NAME);
  try {
    await migrate(db);
    const [stored, lock] = await Promise.all([
      getPreference(db, THEME_PREFERENCE_KEY),
      getPreference(db, APP_LOCK_PREFERENCE_KEY),
    ]);
    return { db, scheme: stored === 'light' ? 'light' : 'dark', appLock: appLockEnabled(lock) };
  } catch (error) {
    await db.closeAsync().catch(() => undefined);
    throw error;
  }
}
