import { useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Tag } from '../../db';
import type { Instrument, OptionType, Side } from '../../model';
import {
  calendarDayFromTimestamp,
  moreDetailsHasError,
  normalizeTicker,
  numberFieldProps,
  tickerFieldProps,
  withTradeDate,
  type TradeFormErrors,
  type TradeFormValues,
} from '../../trades/form';
import { useJournal } from '../../theme/JournalContext';
import { disclosureProps, toggleProps } from '../choiceState';
import { manageTagsTarget } from '../touch';
import { ChoiceRow, FieldError, PrimaryButton, TextField } from './fields';
import { DateTimeField } from './DateTimeField';

const INSTRUMENTS: { value: Instrument; label: string }[] = [
  { value: 'stock', label: 'Stock' },
  { value: 'option', label: 'Option' },
  { value: 'crypto', label: 'Crypto' },
  { value: 'other', label: 'Other' },
];

const SIDES: { value: Side; label: string }[] = [
  { value: 'long', label: 'Long' },
  { value: 'short', label: 'Short' },
];

const OPTION_TYPES: { value: OptionType; label: string }[] = [
  { value: 'call', label: 'Call' },
  { value: 'put', label: 'Put' },
];

export function TradeForm({
  values,
  errors,
  tags,
  saving,
  submitLabel,
  onChange,
  onPickScreenshot,
  onSubmit,
  onManageTags,
  children,
}: {
  values: TradeFormValues;
  errors: TradeFormErrors;
  tags: readonly Tag[];
  saving: boolean;
  submitLabel: string;
  onChange: (values: TradeFormValues) => void;
  onPickScreenshot: () => void;
  onSubmit: () => void;
  onManageTags: () => void;
  children?: ReactNode;
}) {
  const { colors } = useJournal();
  const option = values.instrument === 'option';
  const visibleTags = tags.filter((tag) => !tag.archived || values.tagIds.includes(tag.id));
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailsShown = detailsOpen || moreDetailsHasError(errors);

  function patch(partial: Partial<TradeFormValues>) {
    onChange({ ...values, ...partial });
  }

  function chooseInstrument(instrument: Instrument) {
    patch({
      instrument,
      ...(instrument === 'option'
        ? {}
        : { underlying: '', optionType: '', strike: '', expiration: '' }),
    });
  }

  function toggleTag(id: string) {
    const selected = values.tagIds.includes(id);
    patch({
      tagIds: selected ? values.tagIds.filter((tagId) => tagId !== id) : [...values.tagIds, id],
    });
  }

  return (
    <View>
      {errors.form ? <FieldError message={errors.form} detail={errors.formDetail} /> : null}
      <TextField
        label="Ticker"
        value={values.symbol}
        onChangeText={(symbol) => patch({ symbol: normalizeTicker(symbol) })}
        error={errors.symbol}
        placeholder="DEMO"
        autoCapitalize={tickerFieldProps.autoCapitalize}
        autoComplete={tickerFieldProps.autoComplete}
        spellCheck={tickerFieldProps.spellCheck}
        keyboardType={tickerFieldProps.keyboardType}
        textContentType={tickerFieldProps.textContentType}
      />
      <ChoiceRow
        label="Long or short"
        value={values.side}
        options={SIDES}
        onChange={(side) => patch({ side })}
        error={errors.side}
      />
      <TextField
        label={option ? 'Contracts' : 'Quantity'}
        value={values.quantity}
        onChangeText={(quantity) => patch({ quantity })}
        error={errors.quantity}
        placeholder="1"
        keyboardType={numberFieldProps.keyboardType}
        inputMode={numberFieldProps.inputMode}
      />
      {option ? (
        <Text style={[styles.hint, { color: colors.muted }]}>Contracts use a multiplier of 100.</Text>
      ) : null}
      <TextField
        label="Entry price"
        value={values.entryPrice}
        onChangeText={(entryPrice) => patch({ entryPrice })}
        error={errors.entryPrice}
        placeholder="0.00"
        keyboardType={numberFieldProps.keyboardType}
        inputMode={numberFieldProps.inputMode}
      />
      <DateTimeField
        label="Date"
        mode="date"
        value={calendarDayFromTimestamp(values.openedAt)}
        onChange={(day) => patch(withTradeDate(values, day))}
        error={errors.openedAt}
      />
      <TextField
        label="Exit price"
        value={values.exitPrice}
        onChangeText={(exitPrice) => patch({ exitPrice })}
        error={errors.exitPrice}
        placeholder="Optional"
        keyboardType={numberFieldProps.keyboardType}
        inputMode={numberFieldProps.inputMode}
      />
      <Text style={[styles.hint, { color: colors.muted }]}>Leave this blank if the trade is still open.</Text>
      <Pressable
        {...disclosureProps(detailsShown)}
        accessibilityLabel={detailsShown ? 'Hide details' : 'More details'}
        onPress={() => setDetailsOpen((open) => !open)}
        style={({ pressed }) => [
          styles.detailsToggle,
          { borderColor: colors.border, backgroundColor: colors.card, opacity: pressed ? 0.85 : 1 },
        ]}>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{detailsShown ? 'Hide details' : 'More details'}</Text>
      </Pressable>
      {detailsShown ? (
        <View>
      <ChoiceRow
        label="Asset type"
        value={values.instrument}
        options={INSTRUMENTS}
        onChange={chooseInstrument}
        error={errors.instrument}
      />
      <DateTimeField
        label="Exit time"
        mode="datetime"
        optional
        value={values.closedAt}
        onChange={(closedAt) => patch({ closedAt })}
        error={errors.closedAt}
      />
      {values.exitPrice.trim().length > 0 && values.closedAt.trim().length === 0 ? (
        <Text style={[styles.hint, { color: colors.muted }]}>Closes at the entry time.</Text>
      ) : null}
      <TextField
        label="Fees"
        value={values.fees}
        onChangeText={(fees) => patch({ fees })}
        error={errors.fees}
        placeholder="0.00"
        keyboardType={numberFieldProps.keyboardType}
        inputMode={numberFieldProps.inputMode}
      />
      <TextField
        label="Stop price"
        value={values.stopPrice}
        onChangeText={(stopPrice) => patch({ stopPrice })}
        error={errors.stopPrice}
        placeholder="Optional"
        keyboardType={numberFieldProps.keyboardType}
        inputMode={numberFieldProps.inputMode}
      />
      <TextField
        label="Target"
        value={values.targetPrice}
        onChangeText={(targetPrice) => patch({ targetPrice })}
        error={errors.targetPrice}
        placeholder="Optional"
        keyboardType={numberFieldProps.keyboardType}
        inputMode={numberFieldProps.inputMode}
      />
      {option ? (
        <View>
          <TextField
            label="Underlying"
            value={values.underlying}
            onChangeText={(underlying) => patch({ underlying: normalizeTicker(underlying) })}
            error={errors.underlying}
            placeholder="TEST"
            autoCapitalize={tickerFieldProps.autoCapitalize}
            autoComplete={tickerFieldProps.autoComplete}
            spellCheck={tickerFieldProps.spellCheck}
            keyboardType={tickerFieldProps.keyboardType}
            textContentType={tickerFieldProps.textContentType}
          />
          <ChoiceRow
            label="Call or put"
            value={values.optionType}
            options={OPTION_TYPES}
            onChange={(optionType) => patch({ optionType })}
            error={errors.optionType}
          />
          <TextField
            label="Strike"
            value={values.strike}
            onChangeText={(strike) => patch({ strike })}
            error={errors.strike}
            placeholder="0.00"
            keyboardType={numberFieldProps.keyboardType}
            inputMode={numberFieldProps.inputMode}
          />
          <DateTimeField
            label="Expiration"
            mode="date"
            value={values.expiration}
            onChange={(expiration) => patch({ expiration })}
            error={errors.expiration}
          />
        </View>
      ) : null}
      <TextField
        label="Notes"
        value={values.notes}
        onChangeText={(notes) => patch({ notes })}
        error={errors.notes}
        autoCapitalize="sentences"
        multiline
      />
      <View style={styles.field}>
        <Text style={[styles.label, { color: colors.text }]}>Screenshot</Text>
        {values.screenshotPath ? (
          <Image
            accessibilityLabel="Screenshot"
            source={{ uri: values.screenshotPath }}
            style={[styles.preview, { backgroundColor: colors.card }]}
          />
        ) : (
          <Text style={[styles.hint, { color: colors.muted }]}>Optional. Stored on this device.</Text>
        )}
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={values.screenshotPath ? 'Replace screenshot' : 'Add screenshot'}
            onPress={onPickScreenshot}
            style={({ pressed }) => [
              styles.secondary,
              { borderColor: colors.border, backgroundColor: colors.card, opacity: pressed ? 0.8 : 1 },
            ]}>
            <Text style={{ color: colors.text, fontWeight: '600' }}>
              {values.screenshotPath ? 'Replace screenshot' : 'Add screenshot'}
            </Text>
          </Pressable>
          {values.screenshotPath ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove screenshot"
              onPress={() => patch({ screenshotPath: '' })}
              style={({ pressed }) => [styles.secondary, { borderColor: colors.border, opacity: pressed ? 0.8 : 1 }]}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>Remove</Text>
            </Pressable>
          ) : null}
        </View>
        <FieldError message={errors.screenshotPath} />
      </View>
      <View style={styles.field}>
        <View style={styles.tagHeading}>
          <Text style={[styles.label, { color: colors.text, marginBottom: 0 }]}>Tags</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Manage tags"
            onPress={onManageTags}
            style={styles.manageTags}>
            <Text style={{ color: colors.accent, fontWeight: '600' }}>Manage tags</Text>
          </Pressable>
        </View>
        {visibleTags.length === 0 ? (
          <Text style={[styles.hint, { color: colors.muted }]}>No tags yet.</Text>
        ) : (
          <View style={styles.tags}>
            {visibleTags.map((tag) => {
              const selected = values.tagIds.includes(tag.id);
              return (
                <Pressable
                  key={tag.id}
                  {...toggleProps(selected)}
                  accessibilityLabel={tag.archived ? `${tag.name} archived` : tag.name}
                  onPress={() => toggleTag(tag.id)}
                  style={({ pressed }) => [
                    styles.tag,
                    {
                      backgroundColor: selected ? colors.accent : colors.card,
                      borderColor: selected ? colors.accent : colors.border,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}>
                  <View style={[styles.swatch, { backgroundColor: tag.color }]} />
                  <Text style={{ color: selected ? colors.accentText : colors.text, fontWeight: '600' }}>
                    {tag.name}
                    {tag.archived ? ' (archived)' : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
      {children ? <View style={styles.detailsExtra}>{children}</View> : null}
        </View>
      ) : null}
      <PrimaryButton label={saving ? 'Saving…' : submitLabel} onPress={onSubmit} disabled={saving} />
    </View>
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
  hint: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: -8,
    marginBottom: 16,
  },
  detailsToggle: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailsExtra: {
    marginTop: 8,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  secondary: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: {
    width: '100%',
    height: 180,
    borderRadius: 12,
  },
  tagHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  manageTags: manageTagsTarget,
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  swatch: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
});
