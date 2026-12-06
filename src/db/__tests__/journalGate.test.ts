import { createJournalGate, sharedJournalGate } from '../journalGate';

describe('journal gate', () => {
  it('opens once and reuses that connection after the module is evaluated again', async () => {
    const key = 'mytradez.test.reuse';
    let opens = 0;
    const start = async () => {
      opens += 1;
      return { id: opens };
    };
    const first = sharedJournalGate<{ id: number }>(key);
    const opened = await first.open(start);
    const reloaded = sharedJournalGate<{ id: number }>(key);
    expect(await reloaded.open(start)).toBe(opened);
    expect(await first.open(async () => ({ id: 99 }))).toBe(opened);
    expect(opens).toBe(1);
    delete (globalThis as Record<string, unknown>)[key];
  });

  it('lets a failed open be tried again, then keeps the successful connection', async () => {
    const gate = createJournalGate<{ id: number }>();
    let opens = 0;
    const start = async () => {
      opens += 1;
      if (opens === 1) {
        throw new Error('storage in use');
      }
      return { id: opens };
    };
    await expect(gate.open(start)).rejects.toThrow(/storage in use/);
    const opened = await gate.open(start);
    expect(opened.id).toBe(2);
    expect(await gate.open(async () => ({ id: 50 }))).toBe(opened);
    expect(opens).toBe(2);
  });

  it('drops the open connection so the page can close it before a reload', async () => {
    const gate = createJournalGate<{ id: number }>();
    const opened = await gate.open(async () => ({ id: 1 }));
    expect(gate.drop()).toBe(opened);
    expect(gate.drop()).toBeNull();
    const next = await gate.open(async () => ({ id: 2 }));
    expect(next).not.toBe(opened);
    expect(next.id).toBe(2);
  });
});
