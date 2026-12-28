/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * AdultWarning — covers a page that looks like an adult page but is on no list. The filter is
 * guessing, so the user can go on or say it is wrong. When the site labels itself as adult
 * (reason 'label') it is no guess, and there is no "continue".
 */
import React from 'react';
import { ScrollView, View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const AdultWarning = ({ site, reason, onBack, onContinue, onFalseAlarm, theme, t }) => {
  const { colors, borderRadius, animation } = theme;
  const pressed = (style) => ({ pressed: down }) => [style, down && { opacity: animation.pressOpacity }];

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.groupedBackground }]} accessibilityViewIsModal>
      <ScrollView contentContainerStyle={styles.content}>
        <Ionicons name="eye-off-outline" size={40} color={colors.textSecondary} />
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">{t('blocking.warnTitle')}</Text>
        <Text style={[styles.message, { color: colors.textSecondary }]}>
          {t(reason === 'label' ? 'blocking.warnLabel' : 'blocking.warnWords', { site })}
        </Text>
        <Pressable
          style={pressed([styles.button, { backgroundColor: colors.accent, borderRadius: borderRadius.md }])}
          onPress={onBack}
          accessibilityRole="button"
        >
          <Text style={[styles.buttonText, { color: colors.textOnPrimary }]}>{t('blocking.warnBack')}</Text>
        </Pressable>
        {reason !== 'label' && (
          <Pressable
            style={pressed([styles.button, { backgroundColor: colors.surface, borderRadius: borderRadius.md }])}
            onPress={onContinue}
            accessibilityRole="button"
          >
            <Text style={[styles.buttonText, { color: colors.text }]}>{t('blocking.warnContinue')}</Text>
          </Pressable>
        )}
        <Pressable style={pressed(styles.link)} onPress={onFalseAlarm} accessibilityRole="button">
          <Text style={[styles.buttonText, { color: colors.accent }]}>{t('blocking.warnFalseAlarm')}</Text>
        </Pressable>
        <Text style={[styles.hint, { color: colors.textSecondary }]}>{t('blocking.warnFalseAlarmHint')}</Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', padding: 24, maxWidth: 480, width: '100%', alignSelf: 'center' },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.3, marginTop: 16 },
  message: { fontSize: 16, lineHeight: 23, marginTop: 8, marginBottom: 24 },
  button: { minHeight: 50, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginBottom: 10 },
  buttonText: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
  link: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
});

export default AdultWarning;
