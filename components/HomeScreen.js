/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * HomeScreen — opens on the question the browser exists for: how much time went where today,
 * and how much is left. Bookmarks and most-visited sites follow.
 */
import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Alert, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useBrowser } from '../context/BrowserContext';
import { getTheme } from '../theme';
import { formatDuration as formatDurationWith } from '../i18n';
import { hostOf } from '../utils/url';
import SiteIcon from './SiteIcon';

const HomeScreen = ({ bottomInset = 0 }) => {
  const {
    history, bookmarks, navigateTo, addTab, todayStats, yesterdayStats, isDarkMode, t,
    timerEnabled, dailyLimitMs, extensionMs, todayElapsedMs,
  } = useBrowser();
  const navigation = useNavigation();
  const { colors, borderRadius, animation } = getTheme(isDarkMode);
  const duration = (ms) => formatDurationWith(t, ms);

  const quotes = t('home.quotes');
  // Picked once per visit; the text follows the current language.
  const quoteIndex = useMemo(() => Math.floor(Math.random() * quotes.length), []); // eslint-disable-line react-hooks/exhaustive-deps

  const sum = (stats) => Object.values(stats).reduce((a, b) => a + b, 0);
  // The timer counts all time in the browser, so with a limit on, show the number it uses.
  const usedToday = timerEnabled ? todayElapsedMs : sum(todayStats);
  const usedYesterday = sum(yesterdayStats);
  const limit = dailyLimitMs + (extensionMs || 0);
  const left = Math.max(0, limit - todayElapsedMs);
  const runningOut = left <= 10 * 60000;

  const topToday = useMemo(
    () => Object.entries(todayStats).filter(([, ms]) => ms >= 60000).sort((a, b) => b[1] - a[1]).slice(0, 3),
    [todayStats]
  );

  const quickBookmarks = useMemo(() => [...bookmarks].reverse().slice(0, 4), [bookmarks]);

  const mostVisited = useMemo(() => {
    const byUrl = new Map();
    history.forEach((item) => {
      const known = byUrl.get(item.url);
      if (!known || known.visitCount < item.visitCount) byUrl.set(item.url, item);
    });
    return [...byUrl.values()].sort((a, b) => b.visitCount - a.visitCount).slice(0, 5);
  }, [history]);

  const handleLongPress = (url) => {
    Alert.alert(t('home.siteOptions'), url, [
      { text: t('home.openCurrentTab'), onPress: () => navigateTo(url) },
      { text: t('home.openNewTab'), onPress: () => addTab(url) },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };

  const card = { backgroundColor: colors.surface, borderRadius: borderRadius.lg };
  const hairline = <View style={[styles.hairline, { backgroundColor: colors.separator }]} />;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.groupedBackground }}
      contentContainerStyle={[styles.content, { paddingBottom: 24 + bottomInset }]}
      showsVerticalScrollIndicator={false}
      // Otherwise the first tap with the keyboard open only closes the keyboard.
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.today, card]}>
        <View style={styles.totalRow}>
          <Text style={[styles.total, { color: colors.text }]}>{duration(usedToday)}</Text>
          <Text style={[styles.totalLabel, { color: colors.textSecondary }]}>{t('home.browsedToday')}</Text>
        </View>

        {timerEnabled ? (
          <>
            <View
              style={[styles.track, { backgroundColor: colors.surfaceAlt }]}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(Math.min(1, todayElapsedMs / limit) * 100) }}
            >
              <View
                style={[
                  styles.fill,
                  { width: `${Math.min(100, (todayElapsedMs / limit) * 100)}%`, backgroundColor: runningOut ? colors.warning : colors.accent },
                ]}
              />
            </View>
            <Text style={[styles.detail, { color: runningOut ? colors.warning : colors.textSecondary }]}>
              {left > 0
                ? t('home.leftOfLimit', { time: duration(left), limit: duration(limit) })
                : t('home.limitUsed', { limit: duration(limit) })}
            </Text>
          </>
        ) : (
          <>
            <Text style={[styles.detail, { color: colors.textSecondary }]}>{t('home.noLimit')}</Text>
            <Pressable
              onPress={() => navigation.navigate('Settings')}
              style={({ pressed }) => [
                styles.setLimit,
                { backgroundColor: colors.accent, borderRadius: borderRadius.md },
                pressed && { opacity: animation.pressOpacity },
              ]}
              accessibilityRole="button"
            >
              <Text style={[styles.setLimitText, { color: colors.textOnPrimary }]}>{t('home.setLimit')}</Text>
            </Pressable>
          </>
        )}
        {usedYesterday >= 60000 && (
          <Text style={[styles.detail, { color: colors.textSecondary, marginTop: 2 }]}>
            {t('home.yesterday', { time: duration(usedYesterday) })}
          </Text>
        )}

        {topToday.length > 0 && (
          <View style={[styles.sites, { borderTopColor: colors.separator }]}>
            <Text style={[styles.sitesTitle, { color: colors.text }]} accessibilityRole="header">{t('home.whereTodayWent')}</Text>
            {topToday.map(([host, ms]) => (
              <View key={host} style={styles.siteTime} accessible>
                <SiteIcon url={`https://${host}`} size={24} />
                <Text style={[styles.siteTimeHost, { color: colors.text }]} numberOfLines={1}>{hostOf(`https://${host}`)}</Text>
                <Text style={[styles.siteTimeValue, { color: colors.text }]}>{duration(ms)}</Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={[styles.quoteCard, { backgroundColor: colors.accentSoft, borderRadius: borderRadius.lg }]}>
        <Text style={[styles.quote, { color: colors.text }]}>{quotes[quoteIndex]}</Text>
      </View>

      <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">{t('home.quickAccess')}</Text>
      {quickBookmarks.length > 0 ? (
        <View style={styles.shortcuts}>
          {quickBookmarks.map((bookmark) => (
            <Pressable
              key={bookmark.id}
              style={({ pressed }) => [styles.shortcut, pressed && { opacity: animation.pressOpacity }]}
              onPress={() => navigateTo(bookmark.url)}
              onLongPress={() => handleLongPress(bookmark.url)}
              accessibilityRole="link"
              accessibilityLabel={bookmark.title || hostOf(bookmark.url)}
            >
              <SiteIcon url={bookmark.url} size={52} />
              <Text style={[styles.shortcutName, { color: colors.text }]} numberOfLines={1}>{hostOf(bookmark.url)}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>{t('home.quickAccessEmpty')}</Text>
      )}

      {mostVisited.length > 0 && (
        <>
          <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">{t('home.mostVisited')}</Text>
          <View style={[card, { overflow: 'hidden' }]}>
            {mostVisited.map((site, index) => (
              <React.Fragment key={site.url}>
                {index > 0 && hairline}
                <Pressable
                  style={({ pressed }) => [styles.site, pressed && { opacity: animation.pressOpacity }]}
                  onPress={() => navigateTo(site.url)}
                  onLongPress={() => handleLongPress(site.url)}
                  accessibilityRole="link"
                  accessibilityLabel={`${site.title || hostOf(site.url)}, ${t('history.visited', { count: site.visitCount })}`}
                >
                  <SiteIcon url={site.url} size={36} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.siteTitle, { color: colors.text }]} numberOfLines={1}>{site.title || hostOf(site.url)}</Text>
                    <Text style={[styles.siteMeta, { color: colors.textSecondary }]} numberOfLines={1}>{hostOf(site.url)}</Text>
                  </View>
                  <Text style={[styles.siteMeta, { color: colors.textSecondary }]}>{`${site.visitCount}×`}</Text>
                </Pressable>
              </React.Fragment>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: { padding: 16 },
  today: { padding: 20 },
  totalRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 10 },
  total: { fontSize: 44, lineHeight: 52, fontWeight: '700', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  totalLabel: { fontSize: 17 },
  track: { height: 10, borderRadius: 5, overflow: 'hidden', marginTop: 12, marginBottom: 10 },
  fill: { height: 10, borderRadius: 5 },
  detail: { fontSize: 15, lineHeight: 21 },
  setLimit: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 14, marginBottom: 6 },
  setLimitText: { fontSize: 16, fontWeight: '600' },
  sites: { marginTop: 18, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, gap: 12 },
  sitesTitle: { fontSize: 15, fontWeight: '600' },
  siteTime: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  siteTimeHost: { flex: 1, fontSize: 15 },
  siteTimeValue: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  quoteCard: { marginTop: 12, paddingHorizontal: 20, paddingVertical: 22 },
  // The one serif on the screen, so the quote reads as someone speaking and not as a label.
  quote: { fontFamily: Platform.select({ ios: 'Georgia', web: 'Georgia, serif', default: 'serif' }), fontSize: 23, lineHeight: 32 },
  sectionTitle: { fontSize: 18, fontWeight: '600', letterSpacing: -0.2, marginTop: 28, marginBottom: 12, paddingHorizontal: 4 },
  shortcuts: { flexDirection: 'row' },
  shortcut: { width: '25%', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  shortcutName: { fontSize: 13, textAlign: 'center', alignSelf: 'stretch' },
  empty: { fontSize: 15, lineHeight: 21, paddingHorizontal: 4 },
  hairline: { height: StyleSheet.hairlineWidth, marginLeft: 66 },
  site: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingHorizontal: 16, paddingVertical: 10 },
  siteTitle: { fontSize: 16, lineHeight: 21 },
  siteMeta: { fontSize: 13, lineHeight: 18 },
});

export default HomeScreen;
