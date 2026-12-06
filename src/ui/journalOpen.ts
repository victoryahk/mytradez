export type JournalOpenCopy = {
  body: string;
  detail?: string;
};

const WEB_STORAGE_LOCK = /createSyncAccessHandle|another open Access Handle/i;

export function journalOpenCopy(error: unknown): JournalOpenCopy {
  const raw = error instanceof Error && error.message.trim().length > 0 ? error.message : 'Unknown database error';
  if (WEB_STORAGE_LOCK.test(raw)) {
    return {
      body: 'This web preview could not open its local database because that storage is already in use.',
      detail:
        'Close other tabs for this preview, then try again. The phone app stores the journal in its own database.',
    };
  }
  return {
    body: 'The journal database on this device could not be opened.',
    detail: raw,
  };
}
