import { journalOpenCopy } from '../journalOpen';
import { createSingleFlight } from '../singleFlight';
import { disclosureProps, radioChoiceProps, radioGroupProps, toggleProps } from '../choiceState';
import { clearControlTarget, colorSwatchTarget, manageTagsTarget, MIN_TOUCH_TARGET } from '../touch';

describe('createSingleFlight', () => {
  it('lets three overlapping calls run one task', async () => {
    const gate = createSingleFlight();
    let started = 0;
    const task = async () => {
      started += 1;
      await Promise.resolve();
      return 'saved';
    };
    const run = async () => {
      if (!gate.enter()) {
        return undefined;
      }
      try {
        return await task();
      } finally {
        gate.leave();
      }
    };
    const results = await Promise.all([run(), run(), run()]);
    expect(started).toBe(1);
    expect(results.filter((result) => result === 'saved')).toEqual(['saved']);
  });

  it('allows another save after the first one finishes', async () => {
    const gate = createSingleFlight();
    const once = async () => {
      if (!gate.enter()) {
        return false;
      }
      try {
        await Promise.resolve();
        return true;
      } finally {
        gate.leave();
      }
    };
    expect(await once()).toBe(true);
    expect(await once()).toBe(true);
  });
});

describe('touch targets', () => {
  it('keeps color swatches and Manage tags at least 44 by 44', () => {
    expect(MIN_TOUCH_TARGET).toBeGreaterThanOrEqual(44);
    expect(colorSwatchTarget.width).toBeGreaterThanOrEqual(44);
    expect(colorSwatchTarget.height).toBeGreaterThanOrEqual(44);
    expect(manageTagsTarget.minWidth).toBeGreaterThanOrEqual(44);
    expect(manageTagsTarget.minHeight).toBeGreaterThanOrEqual(44);
    expect(clearControlTarget.minWidth).toBeGreaterThanOrEqual(44);
    expect(clearControlTarget.minHeight).toBeGreaterThanOrEqual(44);
  });
});

describe('choice state on web', () => {
  it('exposes the selected choice as a checked radio and the details toggle as expanded', () => {
    expect(radioGroupProps('Long or short').accessibilityRole).toBe('radiogroup');
    expect(radioChoiceProps(true)).toMatchObject({
      accessibilityRole: 'radio',
      'aria-checked': true,
      accessibilityState: { selected: true, checked: true },
    });
    expect(radioChoiceProps(false)['aria-checked']).toBe(false);
    expect(disclosureProps(true)).toMatchObject({
      accessibilityRole: 'button',
      'aria-expanded': true,
      accessibilityState: { expanded: true },
    });
    expect(disclosureProps(false)['aria-expanded']).toBe(false);
    expect(toggleProps(true)['aria-pressed']).toBe(true);
    expect(toggleProps(false)['aria-pressed']).toBe(false);
  });
});

describe('journalOpenCopy', () => {
  it('explains the web storage lock without the browser error', () => {
    const copy = journalOpenCopy(
      new Error(
        "Failed to execute 'createSyncAccessHandle' on 'FileSystemFileHandle': Access Handles cannot be created if there is another open Access Handle or Writable stream associated with the same file.",
      ),
    );
    expect(copy.body).toMatch(/web preview/i);
    expect(copy.body).not.toMatch(/createSyncAccessHandle/);
    expect(copy.detail).toMatch(/other tabs/i);
    expect(copy.detail).toMatch(/phone/i);
  });

  it('keeps other database errors', () => {
    expect(journalOpenCopy(new Error('unable to open database file'))).toEqual({
      body: 'The journal database on this device could not be opened.',
      detail: 'unable to open database file',
    });
  });
});
