export const MIN_TOUCH_TARGET = 44;

export const colorSwatchTarget = {
  width: MIN_TOUCH_TARGET,
  height: MIN_TOUCH_TARGET,
  borderRadius: MIN_TOUCH_TARGET / 2,
  borderWidth: 2,
};

export const manageTagsTarget = {
  minWidth: MIN_TOUCH_TARGET,
  minHeight: MIN_TOUCH_TARGET,
  justifyContent: 'center' as const,
  paddingHorizontal: 8,
};

export const clearControlTarget = {
  minWidth: MIN_TOUCH_TARGET,
  minHeight: MIN_TOUCH_TARGET,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
};
