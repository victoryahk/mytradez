import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useJournal } from '../../theme/JournalContext';
import { radioChoiceProps, radioGroupProps } from '../choiceState';

export function TextField({
  label,
  value,
  onChangeText,
  error,
  placeholder,
  keyboardType,
  inputMode,
  autoCapitalize = 'none',
  autoComplete,
  spellCheck,
  textContentType,
  multiline = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  placeholder?: string;
  keyboardType?: 'default' | 'decimal-pad' | 'ascii-capable';
  inputMode?: 'decimal' | 'text';
  autoCapitalize?: 'none' | 'sentences' | 'characters';
  autoComplete?: 'off';
  spellCheck?: boolean;
  textContentType?: 'none';
  multiline?: boolean;
}) {
  const { colors } = useJournal();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        keyboardType={keyboardType}
        inputMode={inputMode}
        autoCapitalize={autoCapitalize}
        autoComplete={autoComplete}
        autoCorrect={false}
        spellCheck={spellCheck}
        textContentType={textContentType}
        multiline={multiline}
        style={[
          styles.input,
          multiline ? styles.multiline : null,
          {
            color: colors.text,
            backgroundColor: colors.card,
            borderColor: error ? colors.negative : colors.border,
          },
        ]}
      />
      <FieldError message={error} />
    </View>
  );
}

export function ChoiceRow<T extends string>({
  label,
  value,
  options,
  onChange,
  error,
}: {
  label: string;
  value: T | '';
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  error?: string;
}) {
  const { colors } = useJournal();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <View {...radioGroupProps(label)} style={styles.choices}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              {...radioChoiceProps(selected)}
              accessibilityLabel={option.label}
              onPress={() => onChange(option.value)}
              style={({ pressed }) => [
                styles.choice,
                {
                  backgroundColor: selected ? colors.accent : colors.card,
                  borderColor: selected ? colors.accent : colors.border,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}>
              <Text style={{ color: selected ? colors.accentText : colors.text, fontWeight: '600' }}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <FieldError message={error} />
    </View>
  );
}

export function FieldError({ message, detail }: { message?: string; detail?: string }) {
  const { colors } = useJournal();
  if (!message) {
    return null;
  }
  return (
    <View accessibilityLiveRegion="polite">
      <Text style={[styles.error, { color: colors.negative }]}>{message}</Text>
      {detail ? (
        <Text style={[styles.errorDetail, { color: colors.negative }]}>{detail}</Text>
      ) : null}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useJournal();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primary,
        { backgroundColor: colors.accent, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
      ]}>
      <Text style={[styles.primaryLabel, { color: colors.accentText }]}>{label}</Text>
    </Pressable>
  );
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
  input: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  multiline: {
    minHeight: 96,
    paddingTop: 12,
    textAlignVertical: 'top',
  },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  choice: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 44,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  errorDetail: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  primary: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
});
