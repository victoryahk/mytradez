import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useJournal } from '../../theme/JournalContext';
import { clearControlTarget } from '../touch';
import { formatDay, formatTimestamp, toDatetimeLocalValue } from '../../trades/form';
import { formatDayLabel, formatWhen } from '../../trades/format';
import { FieldError } from './fields';

export function DateTimeField({
  label,
  value,
  onChange,
  mode,
  error,
  optional = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  mode: 'datetime' | 'date';
  error?: string;
  optional?: boolean;
}) {
  const { colors } = useJournal();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<'date' | 'time'>('date');
  const [pending, setPending] = useState<Date | null>(null);

  if (Platform.OS === 'web') {
    return (
      <View style={styles.field}>
        <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
        <input
          aria-label={label}
          type={mode === 'date' ? 'date' : 'datetime-local'}
          value={mode === 'date' ? value : toDatetimeLocalValue(value)}
          onChange={(event) => {
            const next = event.currentTarget.value;
            if (!next) {
              onChange('');
              return;
            }
            if (mode === 'date') {
              onChange(next);
              return;
            }
            const parsed = new Date(next);
            onChange(Number.isNaN(parsed.getTime()) ? '' : formatTimestamp(parsed));
          }}
          style={{
            width: '100%',
            boxSizing: 'border-box',
            minHeight: 48,
            fontSize: 16,
            padding: '12px 14px',
            borderRadius: 12,
            border: `1px solid ${error ? colors.negative : colors.border}`,
            backgroundColor: colors.card,
            color: colors.text,
          }}
        />
        {optional && value ? <ClearButton onPress={() => onChange('')} /> : null}
        <FieldError message={error} />
      </View>
    );
  }

  const shown = value
    ? mode === 'date'
      ? formatDayLabel(value)
      : formatWhen(value)
    : optional
      ? 'None'
      : 'Choose';

  function apply(date: Date) {
    onChange(mode === 'date' ? formatDay(date) : formatTimestamp(date));
  }

  function onPickerChange(event: DateTimePickerEvent, date?: Date) {
    if (event.type === 'dismissed' || !date) {
      setOpen(false);
      setPhase('date');
      return;
    }
    if (Platform.OS === 'android' && mode === 'datetime' && phase === 'date') {
      setPending(date);
      setPhase('time');
      return;
    }
    const chosen =
      Platform.OS === 'android' && mode === 'datetime' && pending
        ? combineDateAndTime(pending, date)
        : date;
    apply(chosen);
    if (Platform.OS === 'android') {
      setOpen(false);
      setPhase('date');
      setPending(null);
    }
  }

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => {
          setPhase('date');
          setPending(null);
          setOpen(true);
        }}
        style={({ pressed }) => [
          styles.picker,
          {
            backgroundColor: colors.card,
            borderColor: error ? colors.negative : colors.border,
            opacity: pressed ? 0.85 : 1,
          },
        ]}>
        <Text style={{ color: value ? colors.text : colors.muted, fontSize: 16 }}>{shown}</Text>
      </Pressable>
      {optional && value ? <ClearButton onPress={() => onChange('')} /> : null}
      <FieldError message={error} />
      {open && Platform.OS === 'android' && mode === 'datetime' && phase === 'date' ? (
        <DateTimePicker mode="date" value={selectedDate(value, mode)} onChange={onPickerChange} />
      ) : null}
      {open && Platform.OS === 'android' && mode === 'datetime' && phase === 'time' ? (
        <DateTimePicker mode="time" value={pending ?? selectedDate(value, mode)} onChange={onPickerChange} />
      ) : null}
      {open && (Platform.OS !== 'android' || mode === 'date') ? (
        <DateTimePicker
          value={selectedDate(value, mode)}
          mode={mode === 'date' ? 'date' : 'datetime'}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={onPickerChange}
        />
      ) : null}
      {open && Platform.OS === 'ios' ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Done ${label}`} onPress={() => setOpen(false)}>
          <Text style={[styles.done, { color: colors.accent }]}>Done</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ClearButton({ onPress }: { onPress: () => void }) {
  const { colors } = useJournal();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Clear" onPress={onPress} style={[styles.clear, clearControlTarget]}>
      <Text style={{ color: colors.accent, fontWeight: '600' }}>Clear</Text>
    </Pressable>
  );
}

function selectedDate(value: string, mode: 'datetime' | 'date'): Date {
  if (mode === 'date') {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (match) {
      return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }
  }
  if (value) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

function combineDateAndTime(day: Date, time: Date): Date {
  const combined = new Date(day);
  combined.setHours(time.getHours(), time.getMinutes(), 0, 0);
  return combined;
}

const styles = StyleSheet.create({
  field: {
    marginBottom: 16,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 8,
  },
  picker: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  clear: {
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
  },
  done: {
    fontSize: 16,
    fontWeight: '700',
    paddingVertical: 8,
  },
});
