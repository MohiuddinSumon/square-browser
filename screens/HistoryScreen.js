/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * HistoryScreen — the permanent history, grouped by day. Read-only by design: there is no
 * delete here. A SectionList draws only the rows on screen, so years of history stay smooth.
 */
import React, { useMemo, useState } from 'react';
import { View, Text, SectionList, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useBrowser } from '../context/BrowserContext';
import { getTheme } from '../theme';
import ScreenHeader from '../components/ScreenHeader';
import SearchField from '../components/SearchField';
import SiteIcon from '../components/SiteIcon';
import { Chip } from '../components/SettingsList';
import { formatLongDate, formatClock } from '../i18n';
import { dayKey, shiftDay } from '../utils/date';
import { readableUrl } from '../utils/url';

const TIME_FILTERS = [
  { key: 'all', labelKey: 'history.filterAll' },
  { key: 'today', labelKey: 'history.filterToday' },
  { key: 'week', labelKey: 'history.filterWeek' },
];

const HistoryScreen = ({ navigation }) => {
  const { history, navigateTo, isDarkMode, language, t } = useBrowser();
  const { colors, borderRadius, animation } = getTheme(isDarkMode);

  const [collapsed, setCollapsed] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [timeFilter, setTimeFilter] = useState('all');
  const filtering = searchQuery.trim() !== '' || timeFilter !== 'all';

  const filteredHistory = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfToday.getDate() - startOfToday.getDay());

    const q = searchQuery.trim().toLowerCase();
    return history.filter((entry) => {
      const ts = new Date(entry.timestamp);
      if (timeFilter === 'today' && ts < startOfToday) return false;
      if (timeFilter === 'week' && ts < startOfWeek) return false;
      return !q || (entry.title || '').toLowerCase().includes(q) || (entry.url || '').toLowerCase().includes(q);
    });
  }, [history, searchQuery, timeFilter]);

  // Newest first, grouped by day. The key is the ISO date so it stays the same in every
  // language (collapse state is stored by key); only the label is localised.
  const days = useMemo(() => {
    const today = dayKey();
    const yesterday = dayKey(shiftDay(-1));
    const groups = new Map();
    for (let i = filteredHistory.length - 1; i >= 0; i--) {
      const entry = filteredHistory[i];
      const date = new Date(entry.timestamp);
      const key = dayKey(date);
      if (!groups.has(key)) {
        const title = key === today ? t('history.filterToday')
          : key === yesterday ? t('history.yesterday')
            : formatLongDate(language, date);
        groups.set(key, { key, title, entries: [] });
      }
      groups.get(key).entries.push(entry);
    }
    return [...groups.values()];
  }, [filteredHistory, language, t]);

  const sections = useMemo(
    () => days.map((day) => ({ ...day, data: collapsed[day.key] ? [] : day.entries })),
    [days, collapsed]
  );

  const openEntry = (url) => {
    navigation.navigate('Browser');
    navigateTo(url);
  };

  const renderDay = ({ section }) => (
    <Pressable
      style={[styles.day, { backgroundColor: colors.groupedBackground }]}
      onPress={() => setCollapsed((prev) => ({ ...prev, [section.key]: !prev[section.key] }))}
      accessibilityRole="button"
      accessibilityState={{ expanded: !collapsed[section.key] }}
      accessibilityLabel={`${section.title}, ${t('history.entries', { count: section.entries.length })}`}
    >
      <Text style={[styles.dayTitle, { color: colors.text }]}>{section.title}</Text>
      <Text style={[styles.dayCount, { color: colors.textSecondary }]}>{section.entries.length}</Text>
      <Ionicons name={collapsed[section.key] ? 'chevron-forward' : 'chevron-down'} size={18} color={colors.textTertiary} />
    </Pressable>
  );

  const renderEntry = ({ item, index, section }) => {
    const first = index === 0;
    const last = index === section.data.length - 1;
    const r = borderRadius.md;
    return (
      <Pressable
        style={({ pressed }) => [
          styles.entry,
          {
            backgroundColor: colors.surface,
            borderTopLeftRadius: first ? r : 0,
            borderTopRightRadius: first ? r : 0,
            borderBottomLeftRadius: last ? r : 0,
            borderBottomRightRadius: last ? r : 0,
          },
          pressed && { opacity: animation.pressOpacity },
        ]}
        onPress={() => openEntry(item.url)}
        accessibilityRole="link"
      >
        <SiteIcon url={item.url} size={32} />
        <View style={[styles.entryBody, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.entryTitle, { color: colors.text }]} numberOfLines={1}>{item.title}</Text>
            <Text style={[styles.entryUrl, { color: colors.textSecondary }]} numberOfLines={1}>{readableUrl(item.url)}</Text>
            {item.visitCount > 1 && (
              <Text style={[styles.entryMeta, { color: colors.textTertiary }]}>{t('history.visited', { count: item.visitCount })}</Text>
            )}
          </View>
          <Text style={[styles.entryMeta, { color: colors.textTertiary }]}>{formatClock(language, new Date(item.timestamp))}</Text>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.groupedBackground }}>
      <ScreenHeader
        title={t('history.title')}
        subtitle={t('history.entries', { count: filteredHistory.length })}
        onBack={() => navigation.goBack()}
      />
      <View style={styles.tools}>
        <SearchField value={searchQuery} onChangeText={setSearchQuery} placeholder={t('history.search')} />
        <View style={styles.filters}>
          {TIME_FILTERS.map((f) => (
            <Chip key={f.key} role="radio" label={t(f.labelKey)} selected={timeFilter === f.key} onPress={() => setTimeFilter(f.key)} />
          ))}
        </View>
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(item, index) => item.id || `${item.timestamp}-${index}`}
        renderSectionHeader={renderDay}
        renderItem={renderEntry}
        stickySectionHeadersEnabled
        keyboardShouldPersistTaps="handled"
        initialNumToRender={14}
        contentContainerStyle={styles.list}
        ListEmptyComponent={(
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>{t(filtering ? 'history.noMatch' : 'history.empty')}</Text>
            <Text style={[styles.emptyHint, { color: colors.textSecondary }]}>{t(filtering ? 'history.noMatchHint' : 'history.emptyHint')}</Text>
          </View>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  tools: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4, gap: 10 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  list: { paddingHorizontal: 16, paddingBottom: 32, flexGrow: 1 },
  day: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingTop: 10, paddingHorizontal: 4 },
  dayTitle: { flex: 1, fontSize: 17, fontWeight: '600' },
  dayCount: { fontSize: 14, fontVariant: ['tabular-nums'] },
  entry: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, gap: 12 },
  entryBody: { flex: 1, flexDirection: 'row', gap: 12, paddingVertical: 11, paddingRight: 14, minHeight: 60 },
  entryTitle: { fontSize: 16, lineHeight: 21 },
  entryUrl: { fontSize: 13, lineHeight: 18 },
  entryMeta: { fontSize: 12, lineHeight: 18, fontVariant: ['tabular-nums'] },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyTitle: { fontSize: 18, fontWeight: '600' },
  emptyHint: { fontSize: 15, lineHeight: 21, marginTop: 6, textAlign: 'center' },
});

export default HistoryScreen;
