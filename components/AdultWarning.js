/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * AdultWarning — covers a page that looks like an adult page but is on no list. The filter is
 * guessing, so the user can go on or say it is wrong. When the site labels itself as adult
 * (reason 'label') it is no guess, and there is no "continue".
 */
import React from 'react';
import { ScrollView, View, Text, StyleSheet } from 'react-native';
import { DialogButton, DialogIcon } from './AppDialog';
import { DISPLAY_FONT } from '../theme';

const AdultWarning = ({ site, reason, onBack, onContinue, onFalseAlarm, theme, t }) => {
  const { dialog } = theme;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: dialog.page }]} accessibilityViewIsModal>
      <ScrollView contentContainerStyle={styles.content}>
        <DialogIcon name="eye-off-outline" tone="danger" />
        <Text style={[styles.title, { color: dialog.text }]} accessibilityRole="header">{t('blocking.warnTitle')}</Text>
        <Text style={[styles.message, { color: dialog.textSoft }]}>
          {t(reason === 'label' ? 'blocking.warnLabel' : 'blocking.warnWords', { site })}
        </Text>
        <DialogButton label={t('blocking.warnBack')} onPress={onBack} />
        {reason !== 'label' && <DialogButton label={t('blocking.warnContinue')} onPress={onContinue} tone="risk" />}
        <DialogButton label={t('blocking.warnFalseAlarm')} onPress={onFalseAlarm} tone="quiet" />
        <Text style={[styles.hint, { color: dialog.textSoft }]}>{t('blocking.warnFalseAlarmHint')}</Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 10, maxWidth: 480, width: '100%', alignSelf: 'center' },
  title: { fontFamily: DISPLAY_FONT, fontSize: 29, lineHeight: 36, fontWeight: '700' },
  message: { fontSize: 16, lineHeight: 23, marginBottom: 14 },
  hint: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
});

export default AdultWarning;
