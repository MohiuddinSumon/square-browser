/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * SearchField — the search box on History and Bookmarks.
 */
import React from 'react';
import { View, TextInput, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useBrowser } from '../context/BrowserContext';
import { getTheme } from '../theme';

const SearchField = ({ value, onChangeText, placeholder }) => {
  const { isDarkMode, t } = useBrowser();
  const { colors, borderRadius } = getTheme(isDarkMode);
  return (
    <View style={[styles.field, { backgroundColor: colors.surfaceAlt, borderRadius: borderRadius.md }]}>
      <Ionicons name="search" size={18} color={colors.textTertiary} />
      <TextInput
        style={[styles.input, { color: colors.text }]}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel={placeholder}
        value={value}
        onChangeText={onChangeText}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
      />
      {value.length > 0 && (
        <Pressable
          onPress={() => onChangeText('')}
          style={styles.clear}
          accessibilityRole="button"
          accessibilityLabel={t('common.clear')}
        >
          <Ionicons name="close-circle" size={20} color={colors.textTertiary} />
        </Pressable>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingLeft: 14 },
  input: { flex: 1, fontSize: 16, marginLeft: 10, paddingVertical: 0, paddingRight: 12, minHeight: 48 },
  clear: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});

export default SearchField;
