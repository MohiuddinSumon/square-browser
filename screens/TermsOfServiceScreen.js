/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * TermsOfServiceScreen.js - Terms of service (legal) screen
 */
import React from 'react';
import { View, ScrollView, Text, StyleSheet } from 'react-native';
import { useBrowser } from '../context/BrowserContext';
import { getTheme } from '../theme';
import ScreenHeader from '../components/ScreenHeader';

const TermsOfServiceScreen = ({ navigation }) => {
  const { isDarkMode, t } = useBrowser();
  const theme = getTheme(isDarkMode);
  const { colors } = theme;

  const sections = [
    {
      title: '1. Acceptance of Terms',
      body: 'By installing and using SquareBrowser, you acknowledge that this is an accountability-focused tool.',
    },
    {
      title: '2. Use of the App',
      body: 'You agree to use SquareBrowser for mindful browsing. You understand that the app is designed to record your history permanently to provide full transparency and accountability.',
    },
    {
      title: '3. No Incognito/Private Mode',
      body: 'SquareBrowser does not offer a private browsing mode. Every action performed within the browser is logged locally.',
    },
    {
      title: '4. Limitation of Liability',
      body: 'SquareBrowser is provided “as is”. We are not responsible for any content viewed or the impact of permanent history logging on your personal or professional life.',
    },
  ];

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.groupedBackground }]}>
      <ScreenHeader title={t('settings.terms')} onBack={() => navigation.goBack()} />
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={[styles.date, { color: colors.textSecondary }]}>Last Updated: January 4, 2026</Text>

        {sections.map((section, index) => (
          <View key={index} style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">{section.title}</Text>
            <Text style={[styles.text, { color: colors.text }]}>{section.body}</Text>
          </View>
        ))}

        <Text style={[styles.footer, { color: colors.textSecondary }]}>
          This app is a tool for self-discipline. Use it wisely.
        </Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { flex: 1 },
  content: { padding: 20, paddingBottom: 40 },
  date: { fontSize: 14, marginBottom: 20 },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 18, lineHeight: 24, fontWeight: '600', marginBottom: 6 },
  text: { fontSize: 16, lineHeight: 25 },
  footer: { fontSize: 14, lineHeight: 20 },
});
export default TermsOfServiceScreen;
