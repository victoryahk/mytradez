import { Pressable, StyleSheet, Text, View } from 'react-native';

import { complianceScore, type RuleMark } from '../../calc';
import type { Rule } from '../../db';
import { useJournal } from '../../theme/JournalContext';

const MARKS: { mark: RuleMark; label: string }[] = [
  { mark: 'followed', label: 'Followed' },
  { mark: 'broken', label: 'Broken' },
  { mark: 'unset', label: 'Unset' },
];

export function marksFromChecks(
  checks: readonly { ruleId: string; followed: boolean }[],
): Record<string, RuleMark> {
  const marks: Record<string, RuleMark> = {};
  for (const check of checks) {
    marks[check.ruleId] = check.followed ? 'followed' : 'broken';
  }
  return marks;
}

export function checklistRules(
  rules: readonly Rule[],
  marks: Readonly<Record<string, RuleMark>>,
): Rule[] {
  return rules.filter((rule) => rule.active || (marks[rule.id] != null && marks[rule.id] !== 'unset'));
}

export function RuleChecklist({
  rules,
  marks,
  onChange,
  onManage,
}: {
  rules: readonly Rule[];
  marks: Readonly<Record<string, RuleMark>>;
  onChange?: (ruleId: string, mark: RuleMark) => void;
  onManage?: () => void;
}) {
  const { colors } = useJournal();
  const visible = checklistRules(rules, marks);
  const score = complianceScore(visible.map((rule) => marks[rule.id] ?? 'unset'));
  const scoreText = score.rated === 0 ? 'No rules rated' : `${score.followed} of ${score.rated}`;
  return (
    <View>
      <View style={styles.heading}>
        <Text style={[styles.title, { color: colors.text }]}>Rules</Text>
        {onManage ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Manage rules"
            onPress={onManage}
            style={styles.manage}>
            <Text style={{ color: colors.accent, fontWeight: '600' }}>Manage rules</Text>
          </Pressable>
        ) : null}
      </View>
      <Text accessibilityLabel={`Compliance ${scoreText}`} style={[styles.score, { color: colors.text }]}>
        {scoreText}
      </Text>
      {visible.length === 0 ? (
        <Text style={{ color: colors.muted }}>No rules yet. Rules you add stay on this device.</Text>
      ) : null}
      {visible.map((rule) => {
        const current = marks[rule.id] ?? 'unset';
        return (
          <View key={rule.id} style={[styles.rule, { borderColor: colors.border }]}>
            <Text style={[styles.name, { color: colors.text }]}>
              {rule.name}
              {rule.active ? '' : ' (archived)'}
            </Text>
            <View style={styles.marks}>
              {MARKS.map((choice) => {
                const selected = current === choice.mark;
                return (
                  <Pressable
                    key={choice.mark}
                    accessibilityRole="button"
                    accessibilityLabel={`${rule.name} ${choice.label}`}
                    accessibilityState={{ selected }}
                    disabled={!onChange}
                    onPress={() => onChange?.(rule.id, choice.mark)}
                    style={({ pressed }) => [
                      styles.mark,
                      {
                        backgroundColor: selected ? colors.accent : colors.card,
                        borderColor: selected ? colors.accent : colors.border,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}>
                    <Text style={{ color: selected ? colors.accentText : colors.text, fontWeight: '600' }}>
                      {choice.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  manage: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  score: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
  },
  rule: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  marks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  mark: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
