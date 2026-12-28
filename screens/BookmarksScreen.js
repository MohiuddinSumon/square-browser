/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * BookmarksScreen — saved pages: open, search, remove.
 */
import React, { useState, useMemo } from 'react';
import { View, Text, FlatList, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useBrowser } from '../context/BrowserContext';
import { showDialog } from '../components/AppDialog';
import { getTheme } from '../theme';
import ScreenHeader from '../components/ScreenHeader';
import SearchField from '../components/SearchField';
import SiteIcon from '../components/SiteIcon';
import { readableUrl } from '../utils/url';

const BookmarksScreen = ({ navigation }) => {
  const { bookmarks, navigateTo, toggleBookmark, isDarkMode, t } = useBrowser();
  const { colors, borderRadius, animation } = getTheme(isDarkMode);
  const [searchQuery, setSearchQuery] = useState('');

  const query = searchQuery.trim().toLowerCase();
  const shown = useMemo(
    () => bookmarks.filter((b) => !query ||
      (b.title || '').toLowerCase().includes(query) || (b.url || '').toLowerCase().includes(query)),
    [bookmarks, query]
  );

  const open = (url) => {
    navigation.navigate('Browser');
    navigateTo(url);
  };

  const confirmRemove = (bookmark) => {
    showDialog(t('bookmarks.removeTitle'), t('bookmarks.removeMessage', { title: bookmark.title }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.remove'), style: 'destructive', onPress: () => toggleBookmark(bookmark.url, bookmark.title) },
    ]);
  };

  const renderItem = ({ item, index }) => {
    const r = borderRadius.md;
    const first = index === 0;
    const last = index === shown.length - 1;
    return (
      <View
        style={[
          styles.item,
          {
            backgroundColor: colors.surface,
            borderTopLeftRadius: first ? r : 0,
            borderTopRightRadius: first ? r : 0,
            borderBottomLeftRadius: last ? r : 0,
            borderBottomRightRadius: last ? r : 0,
          },
        ]}
      >
        <Pressable
          style={({ pressed }) => [styles.open, pressed && { opacity: animation.pressOpacity }]}
          onPress={() => open(item.url)}
          accessibilityRole="link"
        >
          <SiteIcon url={item.url} size={36} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{item.title}</Text>
            <Text style={[styles.url, { color: colors.textSecondary }]} numberOfLines={1}>{readableUrl(item.url)}</Text>
          </View>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.remove, pressed && { opacity: animation.pressOpacity }]}
          onPress={() => confirmRemove(item)}
          accessibilityRole="button"
          accessibilityLabel={`${t('common.remove')}: ${item.title}`}
        >
          <Ionicons name="trash-outline" size={20} color={colors.textTertiary} />
        </Pressable>
        {!last && <View style={[styles.hairline, { backgroundColor: colors.separator }]} />}
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.groupedBackground }}>
      <ScreenHeader
        title={t('bookmarks.title')}
        subtitle={t('bookmarks.count', { count: bookmarks.length })}
        onBack={() => navigation.goBack()}
      />
      {bookmarks.length > 0 && (
        <View style={styles.tools}>
          <SearchField value={searchQuery} onChangeText={setSearchQuery} placeholder={t('bookmarks.search')} />
        </View>
      )}
      <FlatList
        data={shown}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={(
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>{t(query ? 'bookmarks.noMatch' : 'bookmarks.empty')}</Text>
            <Text style={[styles.emptyHint, { color: colors.textSecondary }]}>{t(query ? 'bookmarks.noMatchHint' : 'bookmarks.emptyHint')}</Text>
          </View>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  tools: { paddingHorizontal: 16, paddingTop: 8 },
  list: { padding: 16, paddingBottom: 32, flexGrow: 1 },
  item: { flexDirection: 'row', alignItems: 'center' },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingLeft: 16, paddingVertical: 10 },
  title: { fontSize: 16, lineHeight: 21 },
  url: { fontSize: 13, lineHeight: 18 },
  remove: { width: 52, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  hairline: { position: 'absolute', left: 66, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyTitle: { fontSize: 18, fontWeight: '600' },
  emptyHint: { fontSize: 15, lineHeight: 21, marginTop: 6, textAlign: 'center' },
});

export default BookmarksScreen;
