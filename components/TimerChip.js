/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * TimerChip - Displays remaining daily browsing time in the address bar.
 * Pure presentational component — no context calls (the parent passes `t` for the unit labels).
 */
import { getTheme } from '../theme';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

const TimerChip = ({ remainingMs, isDarkMode, t }) => {
  const { colors } = getTheme(isDarkMode);
  const minutes = Math.floor(remainingMs / 60000);
  const seconds = Math.floor((remainingMs % 60000) / 1000);

  let displayText;
  if (remainingMs >= 3600000) {
    const hours = Math.floor(remainingMs / 3600000);
    const mins = Math.floor((remainingMs % 3600000) / 60000);
    displayText = mins > 0
      ? `${hours}${t('units.h')} ${mins}${t('units.m')}`
      : `${hours}${t('units.h')}`;
  } else if (remainingMs >= 60000) {
    displayText = `${minutes}${t('units.m')}`;
  } else {
    displayText = `${seconds}${t('units.s')}`;
  }

  // Quiet until time is short: amber for the last 10 minutes, red for the last 2.
  const chipColor = remainingMs <= 120000 ? colors.danger
    : remainingMs <= 600000 ? colors.warning
      : colors.textSecondary;

  return (
    <View
      style={[styles.chip, { backgroundColor: colors.surfaceAlt }]}
      accessible
      accessibilityLabel={t('address.timeLeft', { time: displayText })}
    >
      <Text style={[styles.chipText, { color: chipColor }]} maxFontSizeMultiplier={1.3}>{displayText}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  chip: {
    borderRadius: 8,
    minHeight: 32,
    paddingHorizontal: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});

export default TimerChip;
