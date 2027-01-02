import React, { useState, useEffect } from 'react';
import { View, TextInput, TouchableOpacity, StyleSheet, Keyboard } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useBrowser } from '../context/BrowserContext';
import TimerChip from './TimerChip';
import { getTheme } from '../theme';

const AddressBar = () => {
  const { currentUrl, history, refresh, navigateTo, toggleBookmark, checkIsBookmarked, isDarkMode,
          timerEnabled, dailyLimitMs, todayElapsedMs, limitReached, extensionMs, appView, canInstallSite, installSite, t } = useBrowser();

  const remainingMs = Math.max(0, dailyLimitMs + (extensionMs || 0) - todayElapsedMs);
  const showChip = timerEnabled && !limitReached && !appView;
  
  const theme = getTheme(isDarkMode);
  const colors = {
    bg: theme.colors.surface,
    inputBg: theme.colors.surfaceAlt,
    text: theme.colors.text,
    border: theme.colors.separator,
    accent: theme.colors.accent,
    secure: theme.colors.success,
    warning: theme.colors.warning,
  };
  const [urlInput, setUrlInput] = useState(currentUrl === 'about:blank' ? '' : currentUrl);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    const showSubscription = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hideSubscription = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  // Sync with currentUrl ONLY when not focused
  useEffect(() => {
    if (!isFocused) {
      const normalizedTarget = currentUrl === 'about:blank' ? '' : currentUrl;
      setUrlInput(normalizedTarget);
    }
  }, [currentUrl, isFocused]);

  useEffect(() => {
    if (currentUrl !== 'about:blank') {
      checkIsBookmarked(currentUrl).then(setIsBookmarked);
    } else {
      setIsBookmarked(false);
    }
  }, [currentUrl, checkIsBookmarked]);

  const handleGo = () => {
    if (urlInput.trim()) {
      navigateTo(urlInput.trim());
    }
  };

  const handleBookmarkToggle = () => {
    // The page's own title (it is in the history by now), not its address.
    const visit = history.findLast((entry) => entry.url === currentUrl);
    toggleBookmark(currentUrl, visit?.title).then((bookmarked) => {
      setIsBookmarked(bookmarked);
    });
  };

  const isHome = currentUrl === 'about:blank';

  const getSecureIcon = () => {
    if (currentUrl === 'about:blank') {
      return 'search';
    }
    if (currentUrl.startsWith('https://')) {
      return 'lock-closed';
    }
    return 'lock-open';
  };

  const currentIconColor = isHome
    ? theme.colors.textTertiary
    : (currentUrl.startsWith('https://') ? colors.secure : colors.warning);

  return (
    <View style={styles.container}>
      <View style={styles.addressBarContainer}>
        <View style={[styles.urlContainer, { backgroundColor: colors.inputBg }]}>
          <Ionicons 
            name={getSecureIcon()} 
            size={14} 
            color={currentIconColor} 
            style={styles.lockIcon}
          />
          <TextInput
            style={[styles.urlInput, { color: colors.text }]}
            value={urlInput}
            onChangeText={setUrlInput}
            onSubmitEditing={handleGo}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            placeholder={t('address.placeholder')}
            placeholderTextColor={theme.colors.textTertiary}
            accessibilityLabel={t('address.placeholder')}
            maxFontSizeMultiplier={1.3}
            autoCapitalize="none"
            autoCorrect={false}
            selectTextOnFocus={true}
            returnKeyType="go"
            blurOnSubmit={true}
          />
        </View>
        {!keyboardVisible && (
          <>
            {!isHome && (
              <>
                <TouchableOpacity
                  style={styles.iconButton}
                  onPress={handleBookmarkToggle}
                  accessibilityRole="button"
                  accessibilityLabel={t(isBookmarked ? 'address.removeBookmark' : 'address.addBookmark')}
                >
                  <Ionicons
                    name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                    size={20}
                    color={isBookmarked ? colors.accent : theme.colors.textSecondary}
                  />
                </TouchableOpacity>
                {canInstallSite && !appView && (
                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={installSite}
                    accessibilityRole="button"
                    accessibilityLabel={t('siteApp.install')}
                  >
                    <Ionicons name="add-circle-outline" size={21} color={theme.colors.textSecondary} />
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.iconButton}
                  onPress={refresh}
                  accessibilityRole="button"
                  accessibilityLabel={t('address.reload')}
                >
                  <Ionicons name="refresh" size={21} color={theme.colors.textSecondary} />
                </TouchableOpacity>
              </>
            )}
            {showChip && <TimerChip remainingMs={remainingMs} isDarkMode={isDarkMode} t={t} />}
          </>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  // Height must match URL_BAR_HEIGHT in BrowserScreen.js.
  container: { paddingVertical: 5, paddingHorizontal: 10 },
  addressBarContainer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  urlContainer: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 12, paddingHorizontal: 12, height: 44, marginRight: 4 },
  lockIcon: { marginRight: 8 },
  urlInput: { flex: 1, fontSize: 15, paddingVertical: 0, margin: 0, height: 44 },
  iconButton: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
});

export default AddressBar;
