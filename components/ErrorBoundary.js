/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * ErrorBoundary — shows a "try again" screen when a screen fails to draw. Without it a single
 * bad value (one malformed bookmark, say) closes the whole app, every time it starts.
 */
import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { getTheme } from '../theme';

class ErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const { t, isDarkMode } = this.props;
    const { colors, borderRadius } = getTheme(isDarkMode);
    return (
      <View style={[styles.wrap, { backgroundColor: colors.groupedBackground }]}>
        <Text style={[styles.title, { color: colors.text }]}>{t('error.title')}</Text>
        <Text style={[styles.message, { color: colors.textSecondary }]}>{t('error.message')}</Text>
        <Pressable
          style={[styles.button, { backgroundColor: colors.accent, borderRadius: borderRadius.md }]}
          onPress={() => this.setState({ failed: false })}
          accessibilityRole="button"
        >
          <Text style={[styles.buttonText, { color: colors.textOnPrimary }]}>{t('error.retry')}</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', padding: 32 },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 8 },
  message: { fontSize: 16, lineHeight: 23, marginBottom: 24 },
  button: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '600' },
});

export default ErrorBoundary;
