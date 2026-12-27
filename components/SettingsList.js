/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * SettingsList — the grouped lists used by Settings, Accountability and Products.
 *
 *   <Section title footnote> puts its children in one card with a line between them.
 *   <Row icon label hint value onPress> is a tappable row (chevron shown).
 *   <Row ... switchValue onSwitch> is a setting: the whole row toggles it.
 *   <Row ... right> shows any control at the end instead.
 */
import React from 'react';
import { View, Text, StyleSheet, Pressable, Switch } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useBrowser } from '../context/BrowserContext';
import { getTheme } from '../theme';

export const ThemedSwitch = ({ value, onValueChange, label }) => {
  const { isDarkMode } = useBrowser();
  const { colors } = getTheme(isDarkMode);
  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: colors.borderStrong, true: colors.accent }}
      thumbColor="#FFFFFF"
      activeThumbColor="#FFFFFF" // web only
      ios_backgroundColor={colors.borderStrong}
      accessibilityLabel={label}
    />
  );
};

export const Section = ({ title, footnote, children }) => {
  const { isDarkMode } = useBrowser();
  const { colors, borderRadius } = getTheme(isDarkMode);
  const rows = React.Children.toArray(children);
  return (
    <View style={styles.section}>
      {title ? (
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]} accessibilityRole="header">{title}</Text>
      ) : null}
      <View style={[styles.card, { backgroundColor: colors.surface, borderRadius: borderRadius.md }]}>
        {rows.map((row, index) => (
          <React.Fragment key={row.key}>
            {index > 0 && <View style={[styles.hairline, { backgroundColor: colors.separator }]} />}
            {row}
          </React.Fragment>
        ))}
      </View>
      {footnote ? <Text style={[styles.footnote, { color: colors.textSecondary }]}>{footnote}</Text> : null}
    </View>
  );
};

export const Row = ({
  icon, iconColor, label, labelColor, hint, note, noteColor, value,
  onPress, switchValue, onSwitch, right, role, selected,
}) => {
  const { isDarkMode } = useBrowser();
  const { colors, animation } = getTheme(isDarkMode);
  const isSwitch = typeof onSwitch === 'function';
  const press = isSwitch ? () => onSwitch(!switchValue) : onPress;

  const content = (
    <>
      {icon ? <Ionicons name={icon} size={22} color={iconColor || colors.accent} /> : null}
      <View style={styles.texts}>
        <Text style={[styles.label, { color: labelColor || colors.text }]}>{label}</Text>
        {hint ? <Text style={[styles.hint, { color: colors.textSecondary }]}>{hint}</Text> : null}
        {note ? <Text style={[styles.hint, { color: noteColor || colors.accent }]}>{note}</Text> : null}
      </View>
      {value != null ? <Text style={[styles.value, { color: colors.textSecondary }]} numberOfLines={1}>{value}</Text> : null}
      {isSwitch ? (
        // The row handles the tap, so the switch itself only shows the state.
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <ThemedSwitch value={switchValue} />
        </View>
      ) : null}
      {right}
      {role === 'radio' ? (
        <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? colors.accent : colors.textTertiary} />
      ) : null}
      {onPress && !right && role !== 'radio' ? <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} /> : null}
    </>
  );

  if (!press) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && { opacity: animation.pressOpacity }]}
      onPress={press}
      accessibilityRole={isSwitch ? 'switch' : role || 'button'}
      accessibilityState={isSwitch ? { checked: !!switchValue } : role === 'radio' ? { checked: !!selected } : undefined}
      accessibilityLabel={[label, value, hint].filter((x) => x != null && x !== '').join(', ')}
    >
      {content}
    </Pressable>
  );
};

/** A choice in a row of options, or a small action. */
export const Chip = ({ label, selected, onPress, accessibilityLabel, role = 'button', danger, flex }) => {
  const { isDarkMode } = useBrowser();
  const { colors, borderRadius, animation } = getTheme(isDarkMode);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      style={({ pressed }) => [
        styles.chip,
        flex && { flexGrow: 1, paddingHorizontal: 6 },
        { borderRadius: borderRadius.sm, backgroundColor: selected ? colors.accent : colors.surfaceAlt },
        pressed && { opacity: animation.pressOpacity },
      ]}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={role === 'button' ? undefined : { checked: !!selected }}
    >
      <Text numberOfLines={1} style={[styles.chipText, { color: selected ? colors.textOnPrimary : danger ? colors.danger : colors.text }]}>{label}</Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  section: { marginTop: 24, paddingHorizontal: 16 },
  sectionTitle: { fontSize: 15, fontWeight: '600', marginBottom: 8, paddingHorizontal: 4 },
  footnote: { fontSize: 13, lineHeight: 18, marginTop: 8, paddingHorizontal: 4 },
  card: { overflow: 'hidden' },
  hairline: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    minHeight: 52, paddingVertical: 10, paddingHorizontal: 16,
  },
  texts: { flex: 1 }, // long translations wrap instead of running under the control
  label: { fontSize: 16, lineHeight: 22 },
  hint: { fontSize: 13, lineHeight: 18, marginTop: 1 },
  value: { fontSize: 15, maxWidth: '45%' },
  chip: { minHeight: 40, minWidth: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 15, fontWeight: '600' },
});
