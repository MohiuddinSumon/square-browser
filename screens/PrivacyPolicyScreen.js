/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * PrivacyPolicyScreen.js - Privacy policy (legal) screen
 */
import React from 'react';
import { View, ScrollView, Text, StyleSheet } from 'react-native';
import { useBrowser } from '../context/BrowserContext';
import { getTheme } from '../theme';
import ScreenHeader from '../components/ScreenHeader';

const PrivacyPolicyScreen = ({ navigation }) => {
  const { isDarkMode, t } = useBrowser();
  const theme = getTheme(isDarkMode);
  const { colors } = theme;

  const sections = [
    {
      title: '1. Introduction',
      body: 'SquareBrowser is committed to your privacy. This policy explains how we handle your data.',
    },
    {
      title: '2. Local Storage Only',
      body: (
        <Text>
          All your browsing history, bookmarks, and usage statistics are stored{' '}
          <Text style={{ fontWeight: 'bold' }}>locally on your device</Text>. We do not use any external
          servers to store your personal browsing data.
        </Text>
      ),
    },
    {
      title: '3. Accountability Focus',
      body: 'To promote mindful browsing, history is permanent and cannot be deleted within the app. No incognito mode is provided.',
    },
    {
      title: '4. Data Collection',
      body: 'We do not collect or sell your data to third parties. Your data is yours, kept on your device for your own accountability.',
    },
    {
      title: '5. Camera, Microphone and Location',
      body: 'Some websites need these, for example for video calls, ID checks or maps. SquareBrowser asks you first, for that site only, and forgets your answer when the app closes. If you allow it, the website receives the picture, sound or location directly, under its own privacy policy. SquareBrowser does not record, store or send any of it to us. A photo or video you take for an upload stays in the app\'s private temporary storage so the website can receive it, and is deleted the next time the app starts.',
    },
  ];

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.groupedBackground }]}>
      <ScreenHeader title={t('settings.privacy')} onBack={() => navigation.goBack()} />
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={[styles.date, { color: colors.textSecondary }]}>Last Updated: December 30, 2026</Text>

        {sections.map((section, index) => (
          <View key={index} style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">{section.title}</Text>
            <Text style={[styles.text, { color: colors.text }]}>{section.body}</Text>
          </View>
        ))}

        <Text style={[styles.footer, { color: colors.textSecondary }]}>
          By using SquareBrowser, you agree to this local-first privacy approach.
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
export default PrivacyPolicyScreen;
