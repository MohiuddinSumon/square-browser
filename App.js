/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * App.js - Main application entry point
 * Sets up navigation and provides browser context to all screens
 */
import React, { useEffect, useRef } from 'react';
import { NavigationContainer, useNavigation } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { View, TouchableOpacity, StyleSheet, Text, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrowserProvider, useBrowser } from './context/BrowserContext';
import BrowserScreen from './screens/BrowserScreen';
import HistoryScreen from './screens/HistoryScreen';
import BookmarksScreen from './screens/BookmarksScreen';
import ProductsScreen from './screens/ProductsScreen';
import SettingsScreen from './screens/SettingsScreen';
import AccountabilityScreen from './screens/AccountabilityScreen';
import PrivacyPolicyScreen from './screens/PrivacyPolicyScreen';
import TermsOfServiceScreen from './screens/TermsOfServiceScreen';
import LandingPage from './components/LandingPage';
import { StatusBar } from 'expo-status-bar';
import { DialogHost } from './components/AppDialog';
import ErrorBoundary from './components/ErrorBoundary';
import { getTheme } from './theme';
import { routeLink } from './utils/siteApp';

const Stack = createStackNavigator();

// Custom Bottom Navigation Bar Component
const CustomBottomNav = () => {
  const navigation = useNavigation();
  const { tabs, setShowTabSwitcher, navigateTo, isDarkMode, t, activeTab, canGoBack: tabCanGoBack, canGoForward: tabCanGoForward, goBack, goForward,
          timerEnabled, limitReached, strictMode, appView } = useBrowser();
  const timerWallActive = timerEnabled && limitReached && strictMode;
  const insets = useSafeAreaInsets();
  // The home page has no web page behind it to move through.
  const onPage = activeTab.url !== 'about:blank';
  const canGoBack = onPage && tabCanGoBack;
  const canGoForward = onPage && tabCanGoForward;

  const handleHome = () => {
    navigateTo('about:blank');
    navigation.navigate('Browser');
  };

  const handleTabs = () => {
    setShowTabSwitcher(true);
  };

  const handleSettings = () => {
    navigation.navigate('Settings');
  };

  const { colors } = getTheme(isDarkMode);
  const button = ({ icon, label, onPress, disabled, children }) => (
    <TouchableOpacity
      style={[styles.navButton, disabled && styles.navButtonDisabled]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
    >
      {children || <Ionicons name={icon} size={23} color={colors.textSecondary} />}
    </TouchableOpacity>
  );

  // An installed site is shown without the browser's bars.
  if (appView) return null;

  return (
    <View style={[styles.bottomNav, { backgroundColor: colors.surface, borderTopColor: colors.separator, paddingBottom: Math.max(insets.bottom - 8, 0) }]}>
      {button({ icon: 'chevron-back', label: t('nav.back'), onPress: () => { navigation.navigate('Browser'); goBack(); }, disabled: timerWallActive || !canGoBack })}
      {button({ icon: 'chevron-forward', label: t('nav.forward'), onPress: () => { navigation.navigate('Browser'); goForward(); }, disabled: timerWallActive || !canGoForward })}
      {button({ icon: 'home-outline', label: t('nav.home'), onPress: handleHome, disabled: timerWallActive })}
      {button({
        label: t('nav.tabs', { count: tabs.length }),
        onPress: handleTabs,
        disabled: timerWallActive,
        // The app icon's square, holding the number of tabs.
        children: (
          <View style={[styles.tabsSquare, { borderColor: colors.textSecondary }]}>
            <Text style={[styles.tabCount, { color: colors.textSecondary }]} allowFontScaling={false}>
              {tabs.length > 99 ? '99' : tabs.length}
            </Text>
          </View>
        ),
      })}
      {button({ icon: 'settings-outline', label: t('nav.settings'), onPress: handleSettings, disabled: timerWallActive })}
    </View>
  );
};

// Component to handle incoming URLs
const UrlHandler = () => {
  const { appReady, navigateToNewTab, siteApps, openSiteApp } = useBrowser();
  const navigation = useNavigation();
  const initialHandled = useRef(false);

  // A ref, so listening does not restart every time the tabs or installed sites change.
  const handle = useRef(null);
  handle.current = (url) => {
    const route = routeLink(url, siteApps);
    if (route.type === 'ignore') return;
    navigation.navigate('Browser');
    if (route.type === 'app') openSiteApp(route.app);
    else navigateToNewTab(route.url);
  };

  // Only once the saved tabs and installed sites are loaded: loading them afterwards would
  // replace the tab a link just opened.
  useEffect(() => {
    if (!appReady) return undefined;
    const subscription = Linking.addEventListener('url', ({ url }) => handle.current(url));
    // Once per mount: if Android recreates the activity, an icon tap arrives only this way.
    if (!initialHandled.current) {
      initialHandled.current = true;
      Linking.getInitialURL()
        .then((url) => { if (url) handle.current(url); })
        .catch((error) => console.error('[UrlHandler] Error handling initial URL:', error));
    }
    return () => subscription.remove();
  }, [appReady]);

  return null;
};

// Status bar styled from the app's own theme. Without this the icons follow the *system*
// theme, so they turn dark-on-dark (invisible) in dark mode whenever a page is showing.
const ThemedStatusBar = () => {
  const { isDarkMode } = useBrowser();
  return <StatusBar style={isDarkMode ? 'light' : 'dark'} />;
};

// Main App Component
function AppNavigator() {
  // Show landing page on web, browser app on mobile
  const { t, isDarkMode } = useBrowser();
  const initialRoute = Platform.OS === 'web' ? 'Landing' : 'Browser';

  return (
    <ErrorBoundary t={t} isDarkMode={isDarkMode}>
      <UrlHandler />
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
        }}
        initialRouteName={initialRoute}
      >
        <Stack.Screen name="Landing" component={LandingPage} options={{ headerShown: false }} />
        <Stack.Screen name="Browser" component={BrowserScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} options={{ headerShown: false }} />
        <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} options={{ headerShown: false }} />
        <Stack.Screen name="TermsOfService" component={TermsOfServiceScreen} options={{ headerShown: false }} />
        <Stack.Screen name="History" component={HistoryScreen} />
        <Stack.Screen name="Bookmarks" component={BookmarksScreen} />
        <Stack.Screen name="Products" component={ProductsScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Accountability" component={AccountabilityScreen} options={{ headerShown: false }} />
      </Stack.Navigator>
      {Platform.OS !== 'web' && <CustomBottomNav />}
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <BrowserProvider>
        <NavigationContainer>
          <ThemedStatusBar />
          <AppNavigator />
          <DialogHost />
        </NavigationContainer>
      </BrowserProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  bottomNav: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  navButton: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center' },
  navButtonDisabled: { opacity: 0.35 },
  tabsSquare: { minWidth: 22, height: 22, paddingHorizontal: 2, borderWidth: 2, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  tabCount: { fontSize: 11, lineHeight: 14, fontWeight: '700' },
});
