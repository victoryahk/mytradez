type Slot<T> = {
  current: T | null;
  /** Bumped when the slot is dropped so a late open cannot store itself again. */
  generation: number;
  pending: Promise<T> | null;
};

export type JournalGate<T> = {
  open(start: () => Promise<T>): Promise<T>;
  drop(): T | null;
};

export function createJournalGate<T>(): JournalGate<T> {
  const slot: Slot<T> = { current: null, generation: 0, pending: null };
  return {
    open(start) {
      if (slot.current) {
        return Promise.resolve(slot.current);
      }
      if (!slot.pending) {
        const generation = slot.generation;
        const pending = start()
          .then((opened) => {
            if (slot.pending === pending) {
              slot.pending = null;
            }
            if (slot.generation === generation) {
              slot.current = opened;
            }
            return opened;
          })
          .catch((error: unknown) => {
            if (slot.pending === pending) {
              slot.pending = null;
            }
            throw error;
          });
        slot.pending = pending;
      }
      return slot.pending;
    },
    drop() {
      const current = slot.current;
      slot.generation += 1;
      slot.current = null;
      slot.pending = null;
      return current;
    },
  };
}

/**
 * One gate per page, including after the module is evaluated again by a hot reload.
 * A fresh page has a fresh globalThis, so it still opens its own database.
 */
export function sharedJournalGate<T>(key: string): JournalGate<T> {
  const host = globalThis as typeof globalThis & Record<string, JournalGate<T> | undefined>;
  const existing = host[key];
  if (existing) {
    return existing;
  }
  const created = createJournalGate<T>();
  host[key] = created;
  return created;
}
