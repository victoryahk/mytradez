export function radioGroupProps(label: string) {
  return {
    accessibilityRole: 'radiogroup' as const,
    accessibilityLabel: label,
  };
}

export function radioChoiceProps(selected: boolean) {
  return {
    accessibilityRole: 'radio' as const,
    accessibilityState: { selected, checked: selected },
    'aria-checked': selected,
  };
}

export function toggleProps(selected: boolean) {
  return {
    accessibilityRole: 'button' as const,
    accessibilityState: { selected, checked: selected },
    'aria-pressed': selected,
  };
}

export function disclosureProps(expanded: boolean) {
  return {
    accessibilityRole: 'button' as const,
    accessibilityState: { expanded },
    'aria-expanded': expanded,
  };
}
