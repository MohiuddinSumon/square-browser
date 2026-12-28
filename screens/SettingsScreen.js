/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * SettingsScreen.js — app settings. Limits come first: they are what the app is for. Rows and
 * cards come from components/SettingsList.js.
 */
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Platform, Modal, Linking, Share } from 'react-native';
import { File } from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import { useBrowser } from '../context/BrowserContext';
import { showDialog } from '../components/AppDialog';
import Constants from 'expo-constants';
import { getTheme } from '../theme';
import ScreenHeader from '../components/ScreenHeader';
import { Section, Row, Chip } from '../components/SettingsList';
import { LANGUAGES, formatDuration } from '../i18n';
import { SEARCH_ENGINES, getSearchEngine } from '../utils/url';
import { useProtectedChange } from '../components/ProtectionGate';
import { dayKey } from '../utils/date';
import { historyToCsv, historyToHtml, bookmarksToHtml, parseBookmarks } from '../utils/exportData';
import { saveTextToDownloads, isDownloadSaveAvailable } from '../modules/square-downloads';
import { isNativeWebViewAvailable } from '../modules/square-webview';

const STORE_URL = 'https://play.google.com/store/apps/details?id=com.squarebrowser.app';
const LIMIT_PRESETS = [30, 60, 120, 180, 360]; // minutes

// Web page text sizes offered in Settings (percent; Android only)
const TEXT_ZOOM_STEPS = [80, 90, 100, 115, 130, 150, 175, 200];

const SettingsScreen = ({ navigation }) => {
  const {
    history,
    bookmarks,
    desktopMode,
    setDesktopMode,
    adBlockEnabled,
    setAdBlockEnabled,
    isDarkMode,
    toggleDarkMode,
    urlBarPosition,
    setUrlBarPositionPref,
    autoHideNavBar,
    setAutoHideNavBarPref,
    enhancedCompatEnabled,
    setEnhancedCompatPref,
    backgroundPlayEnabled,
    setBackgroundPlayPref,
    pullToRefreshEnabled,
    setPullToRefreshPref,
    nativeWebViewEnabled,
    nativeWebViewActive,
    setNativeWebViewPref,
    timerEnabled,
    dailyLimitMs,
    strictMode,
    language,
    setLanguagePref,
    searchEngine,
    setSearchEnginePref,
    darkPagesEnabled,
    setDarkPagesPref,
    textZoom,
    setTextZoomPref,
    importBookmarks,
    t,
  } = useBrowser();

  const theme = getTheme(isDarkMode);
  const { colors, borderRadius, animation } = theme;

  const appVersion = Constants?.expoConfig?.version || Constants?.manifest?.version || '1.0.0';
  const [localLimitMinutes, setLocalLimitMinutes] = useState(Math.round(dailyLimitMs / 60000));
  // Which option list is open: 'language' | 'search' | 'textZoom' | null
  const [picker, setPicker] = useState(null);
  const currentLanguageName = (LANGUAGES.find((l) => l.code === language) || LANGUAGES[0]).name;

  const pickers = {
    language: {
      title: t('settings.chooseLanguage'),
      options: LANGUAGES.map((l) => ({ value: l.code, label: l.name })),
      selected: language,
      onSelect: setLanguagePref,
    },
    search: {
      title: t('settings.chooseSearchEngine'),
      options: SEARCH_ENGINES.map((e) => ({ value: e.id, label: e.name })),
      selected: searchEngine,
      onSelect: setSearchEnginePref,
    },
    textZoom: {
      title: t('settings.textSize'),
      options: TEXT_ZOOM_STEPS.map((v) => ({ value: v, label: `${v}%` })),
      selected: textZoom,
      onSelect: setTextZoomPref,
    },
    urlBar: {
      title: t('settings.urlBarPosition'),
      options: ['top', 'bottom'].map((v) => ({ value: v, label: t('settings.' + v) })),
      selected: urlBarPosition,
      onSelect: setUrlBarPositionPref,
    },
  };
  const openPicker = picker ? pickers[picker] : null;

  // Timer changes go through the commitment lock; if one is held back, show the real limit again.
  const [requestChange, protectionGate] = useProtectedChange();
  const changeTimer = async (next) => {
    const status = await requestChange('timer', next);
    if (status !== 'applied') setLocalLimitMinutes(Math.round(dailyLimitMs / 60000));
  };

  // Exports are written to the Downloads folder (Android).
  const exportFile = async (fileName, mimeType, text) => {
    if (!isDownloadSaveAvailable) {
      showDialog(t('data.title'), t('data.notAvailable'));
      return;
    }
    try {
      const saved = await saveTextToDownloads(fileName, mimeType, text);
      showDialog(t('data.title'), t('data.exported', { name: saved }));
    } catch (e) {
      showDialog(t('data.title'), t('data.exportFailed'));
    }
  };

  const today = dayKey();
  const exportHistoryCsv = () =>
    exportFile(`squarebrowser-history-${today}.csv`, 'text/csv', historyToCsv(history));
  const exportHistoryHtml = () =>
    exportFile(`squarebrowser-history-${today}.html`, 'text/html', historyToHtml(history, t('data.historyFileTitle')));
  const exportBookmarks = () =>
    exportFile(`squarebrowser-bookmarks-${today}.html`, 'text/html', bookmarksToHtml(bookmarks));

  const handleImportBookmarks = async () => {
    try {
      const picked = await File.pickFileAsync({ mimeTypes: ['text/html', 'application/json', 'text/plain'] });
      if (!picked || picked.canceled || !picked.result) return;
      const count = await importBookmarks(parseBookmarks(await picked.result.text()));
      showDialog(t('data.title'), count > 0 ? t('data.imported', { count }) : t('data.importNone'));
    } catch (e) {
      showDialog(t('data.title'), t('data.importFailed'));
    }
  };

  // Keep local picker in sync when context loads from AsyncStorage
  useEffect(() => {
    setLocalLimitMinutes(Math.round(dailyLimitMs / 60000));
  }, [dailyLimitMs]);

  const setLimitMinutes = (minutes) => {
    setLocalLimitMinutes(minutes);
    changeTimer({ enabled: true, dailyLimitMs: minutes * 60000, strictMode });
  };
  const limitLabel = localLimitMinutes % 60 === 0
    ? `${localLimitMinutes / 60}${t('units.h')}`
    : formatDuration(t, localLimitMinutes * 60000);

  const rateApp = () => {
    Linking.openURL('market://details?id=com.squarebrowser.app').catch(() => Linking.openURL(STORE_URL).catch(() => {}));
  };
  const shareApp = () => {
    Share.share({ message: t('settings.shareMessage', { url: STORE_URL }) }).catch(() => {});
  };

  const engineNote = nativeWebViewEnabled !== nativeWebViewActive
    ? t('settings.engineRestart')
    : t(nativeWebViewActive ? 'settings.newEngineInUse' : 'settings.classicEngineInUse');

  return (
    <View style={{ flex: 1, backgroundColor: colors.groupedBackground }}>
      <ScreenHeader title={t('settings.title')} onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <Section title={t('settings.limits')}>
          <Row
            icon="timer-outline"
            label={t('settings.dailyLimit')}
            switchValue={timerEnabled}
            onSwitch={(enabled) => changeTimer({ enabled, dailyLimitMs: localLimitMinutes * 60000, strictMode })}
          />
          {timerEnabled && (
            <View style={styles.limit}>
              <View style={styles.stepper}>
                <Chip label="−15" accessibilityLabel={`−15${t('units.m')}`} onPress={() => setLimitMinutes(Math.max(5, localLimitMinutes - 15))} />
                <Text style={[styles.limitValue, { color: colors.text }]} accessibilityLiveRegion="polite">{limitLabel}</Text>
                <Chip label="+15" accessibilityLabel={`+15${t('units.m')}`} onPress={() => setLimitMinutes(Math.min(1435, localLimitMinutes + 15))} />
              </View>
              <View style={styles.presets}>
                {LIMIT_PRESETS.map((minutes) => (
                  <Chip
                    key={minutes}
                    flex
                    role="radio"
                    label={minutes < 60 ? `${minutes}${t('units.m')}` : `${minutes / 60}${t('units.h')}`}
                    selected={localLimitMinutes === minutes}
                    onPress={() => setLimitMinutes(minutes)}
                  />
                ))}
              </View>
            </View>
          )}
          {timerEnabled && (
            <Row
              icon="lock-closed-outline"
              label={t('settings.strictMode')}
              hint={t('settings.strictModeHint')}
              switchValue={strictMode}
              onSwitch={(strict) => changeTimer({ enabled: true, dailyLimitMs: localLimitMinutes * 60000, strictMode: strict })}
            />
          )}
          <Row
            icon="shield-checkmark-outline"
            label={t('accountability.title')}
            hint={t('accountability.subtitle')}
            onPress={() => navigation.navigate('Accountability')}
          />
        </Section>

        <Section title={t('settings.saved')}>
          <Row icon="time-outline" label={t('settings.history')} value={String(history.length)} onPress={() => navigation.navigate('History')} />
          <Row icon="bookmark-outline" label={t('settings.bookmarks')} value={String(bookmarks.length)} onPress={() => navigation.navigate('Bookmarks')} />
        </Section>

        <Section title={t('settings.browsing')}>
          <Row icon="search-outline" label={t('settings.searchEngine')} value={getSearchEngine(searchEngine).name} onPress={() => setPicker('search')} />
          <Row icon="shield-outline" label={t('settings.adBlocker')} switchValue={adBlockEnabled} onSwitch={setAdBlockEnabled} />
          {Platform.OS !== 'web' && (
            <Row
              icon="refresh-outline"
              label={t('settings.pullToRefresh')}
              hint={t('settings.pullToRefreshHint')}
              switchValue={pullToRefreshEnabled !== false}
              onSwitch={setPullToRefreshPref}
            />
          )}
          {Platform.OS === 'android' && (
            <Row
              icon="musical-notes-outline"
              label={t('settings.backgroundPlay')}
              hint={t('settings.backgroundPlayHint')}
              switchValue={backgroundPlayEnabled !== false}
              onSwitch={setBackgroundPlayPref}
            />
          )}
        </Section>

        <Section title={t('settings.appearance')}>
          <Row icon="language-outline" label={t('settings.language')} value={currentLanguageName} onPress={() => setPicker('language')} />
          <Row icon="moon-outline" label={t('settings.darkMode')} switchValue={isDarkMode} onSwitch={toggleDarkMode} />
          <Row
            icon="contrast-outline"
            label={t('settings.darkPages')}
            hint={t('settings.darkPagesHint')}
            switchValue={darkPagesEnabled}
            onSwitch={setDarkPagesPref}
          />
          {Platform.OS === 'android' && (
            <Row icon="text-outline" label={t('settings.textSize')} value={`${textZoom}%`} onPress={() => setPicker('textZoom')} />
          )}
          <Row icon="swap-vertical-outline" label={t('settings.urlBarPosition')} value={t('settings.' + urlBarPosition)} onPress={() => setPicker('urlBar')} />
          <Row icon="eye-off-outline" label={t('settings.autoHideUrlBar')} switchValue={autoHideNavBar} onSwitch={setAutoHideNavBarPref} />
        </Section>

        <Section title={t('settings.compatibility')}>
          <Row icon="desktop-outline" label={t('settings.desktopMode')} switchValue={desktopMode} onSwitch={setDesktopMode} />
          <Row
            icon="globe-outline"
            label={t('settings.enhancedCompat')}
            hint={t('settings.enhancedCompatHint')}
            switchValue={enhancedCompatEnabled !== false}
            onSwitch={setEnhancedCompatPref}
          />
          {/* On = classic engine (react-native-webview); off = SquareBrowser's own engine, the default. */}
          {isNativeWebViewAvailable && (
            <Row
              icon="flask-outline"
              label={t('settings.classicEngine')}
              hint={t('settings.classicEngineHint')}
              note={engineNote}
              noteColor={nativeWebViewEnabled !== nativeWebViewActive ? colors.warning : colors.accent}
              switchValue={nativeWebViewEnabled === false}
              onSwitch={(classic) => setNativeWebViewPref(!classic)}
            />
          )}
        </Section>

        <Section title={t('data.title')}>
          <Row icon="document-text-outline" label={t('data.exportHistoryCsv')} onPress={exportHistoryCsv} />
          <Row icon="globe-outline" label={t('data.exportHistoryHtml')} onPress={exportHistoryHtml} />
          <Row icon="bookmark-outline" label={t('data.exportBookmarks')} onPress={exportBookmarks} />
          <Row icon="download-outline" label={t('data.importBookmarks')} onPress={handleImportBookmarks} />
        </Section>

        <Section title={t('settings.aboutLegal')} footnote={t('settings.footer', { version: appVersion })}>
          <Row icon="share-social-outline" label={t('settings.share')} onPress={shareApp} />
          {Platform.OS === 'android' && <Row icon="star-outline" label={t('settings.rate')} onPress={rateApp} />}
          <Row icon="apps-outline" label={t('settings.products')} onPress={() => navigation.navigate('Products')} />
          <Row icon="shield-half-outline" label={t('settings.privacy')} onPress={() => navigation.navigate('PrivacyPolicy')} />
          <Row icon="document-text-outline" label={t('settings.terms')} onPress={() => navigation.navigate('TermsOfService')} />
        </Section>
      </ScrollView>

      <Modal
        visible={openPicker != null}
        transparent
        animationType="fade"
        onRequestClose={() => setPicker(null)}
      >
        <Pressable
          style={[styles.languageOverlay, { backgroundColor: colors.scrim }]}
          onPress={() => setPicker(null)}
        >
          {/* Inner Pressable swallows taps so only the dimmed area closes the picker */}
          <Pressable style={[styles.languageSheet, { backgroundColor: colors.surface, borderRadius: borderRadius.md }]}>
            <Text style={[styles.languageTitle, { color: colors.text }]}>{openPicker?.title}</Text>
            {openPicker?.options.map((option, index) => {
              const selected = option.value === openPicker.selected;
              return (
                <View key={String(option.value)}>
                  {index > 0 && <View style={[styles.languageHairline, { backgroundColor: colors.separator }]} />}
                  <Pressable
                    style={({ pressed }) => [styles.languageRow, pressed && { opacity: animation.pressOpacity }]}
                    onPress={() => {
                      openPicker.onSelect(option.value);
                      setPicker(null);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                  >
                    <Text style={[styles.languageName, { color: selected ? colors.accent : colors.text, fontWeight: selected ? '600' : '400' }]}>
                      {option.label}
                    </Text>
                    {selected && <Ionicons name="checkmark" size={20} color={colors.accent} />}
                  </Pressable>
                </View>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>

      {protectionGate}
    </View>
  );
};

const styles = StyleSheet.create({
  limit: { paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  limitValue: { flexShrink: 1, textAlign: 'center', fontSize: 26, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  languageOverlay: { flex: 1, justifyContent: 'center', paddingHorizontal: 32 },
  languageSheet: { paddingVertical: 8, overflow: 'hidden' },
  languageTitle: { fontSize: 18, fontWeight: '600', paddingHorizontal: 20, paddingVertical: 12 },
  languageHairline: { height: StyleSheet.hairlineWidth, marginLeft: 20 },
  languageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: 20 },
  languageName: { fontSize: 16 },
});

export default SettingsScreen;
