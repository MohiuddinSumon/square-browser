/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * AppDialog — every popup in the app, in the look of the website: warm card, serif heading,
 * green for the safe choice and red for the risky one.
 *
 *   showDialog(title, message, buttons, { icon, tone, key, onDismiss })   // like Alert.alert
 *     buttons: [{ text, onPress, style: 'cancel' | 'risk' | 'destructive' | undefined }]
 *     key: one at a time; a repeat while it is open, or just after, is ignored
 *
 * Android stacks system alerts, so two reports of the same blocked page needed two taps to
 * close. Here a new dialog waits for the current one, and repeats are dropped by key.
 *
 * DialogFrame and DialogButton are for dialogs with their own content (exit, PIN, time limit).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useBrowser } from '../context/BrowserContext';
import { getTheme, DISPLAY_FONT } from '../theme';

const REPEAT_MS = 1000;

const queue = [];
const closedAt = new Map();
let notifyHost = () => {};

export const showDialog = (title, message, buttons, options = {}) => {
  const { key } = options;
  if (key && (queue.some((d) => d.key === key) || Date.now() - (closedAt.get(key) || 0) < REPEAT_MS)) return;
  // iOS can't show this modal while another one (such as the tab sheet) is open.
  if (Platform.OS === 'ios') {
    Alert.alert(title, message, buttons && buttons.map((b) => (b.style === 'risk' ? { ...b, style: 'destructive' } : b)), options);
    return;
  }
  queue.push({ title, message, buttons, ...options });
  notifyHost();
};

const close = (dialog) => {
  if (queue[0] !== dialog) return false; // a second tap during the fade-out
  queue.shift();
  if (dialog.key) closedAt.set(dialog.key, Date.now());
  notifyHost();
  return true;
};

export const DialogButton = ({ label, onPress, tone = 'go' }) => {
  const { isDarkMode } = useBrowser();
  const { dialog, borderRadius, animation } = getTheme(isDarkMode);
  const [background, color] = {
    go: [dialog.go, dialog.onGo],
    goSoft: [dialog.goSoft, dialog.onGoSoft],
    danger: [dialog.danger, dialog.onDanger],
    risk: [dialog.dangerSoft, dialog.onDangerSoft],
    quiet: ['transparent', dialog.textSoft],
  }[tone];
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, borderRadius: borderRadius.md },
        pressed && { opacity: animation.pressOpacity },
      ]}
      accessibilityRole="button"
    >
      <Text style={[styles.buttonText, { color }]}>{label}</Text>
    </Pressable>
  );
};

export const DialogIcon = ({ name, tone = 'go' }) => {
  const { isDarkMode } = useBrowser();
  const { dialog } = getTheme(isDarkMode);
  const risky = tone === 'danger';
  return (
    <View style={[styles.icon, { backgroundColor: risky ? dialog.dangerSoft : dialog.goSoft }]}>
      <Ionicons name={name} size={26} color={risky ? dialog.onDangerSoft : dialog.onGoSoft} />
    </View>
  );
};

export const DialogFrame = ({ visible, onClose, icon, tone, title, message, children }) => {
  const { isDarkMode } = useBrowser();
  const { colors, dialog } = getTheme(isDarkMode);
  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.scrim }]}>
        {onClose && <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} importantForAccessibility="no" />}
        <View style={[styles.card, { backgroundColor: dialog.card, borderColor: dialog.line }]} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={styles.content} bounces={false} keyboardShouldPersistTaps="handled">
            {icon && <DialogIcon name={icon} tone={tone} />}
            <Text style={[styles.title, { color: dialog.text }]} accessibilityRole="header">{title}</Text>
            {!!message && <Text style={[styles.message, { color: dialog.textSoft }]}>{message}</Text>}
            <View style={styles.actions}>{children}</View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const TONES = { destructive: 'danger', risk: 'risk', cancel: 'quiet' };

/** Shows what showDialog asks for. Rendered once, in App.js. */
export const DialogHost = () => {
  const { t } = useBrowser();
  const [current, setCurrent] = useState(null);
  // Kept while the dialog fades out, so it doesn't go blank.
  const last = useRef(null);

  useEffect(() => {
    notifyHost = () => setCurrent(queue[0] || null);
    notifyHost();
    return () => { notifyHost = () => {}; };
  }, []);

  if (current) last.current = current;
  const dialog = last.current;
  if (!dialog) return null;

  const given = dialog.buttons && dialog.buttons.length > 0 ? dialog.buttons : [{ text: t('common.ok') }];
  // "Cancel" goes last, wherever the caller put it.
  const buttons = [...given.filter((b) => b.style !== 'cancel'), ...given.filter((b) => b.style === 'cancel')];
  const firstPlain = buttons.findIndex((b) => !b.style);

  return (
    <DialogFrame
      visible={!!current}
      onClose={() => close(dialog) && dialog.onDismiss && dialog.onDismiss()}
      icon={dialog.icon}
      tone={dialog.tone}
      title={dialog.title}
      message={dialog.message}
    >
      {buttons.map((b, i) => (
        <DialogButton
          key={b.text}
          label={b.text}
          tone={TONES[b.style] || (i === firstPlain ? 'go' : 'goSoft')}
          onPress={() => close(dialog) && b.onPress && b.onPress()}
        />
      ))}
    </DialogFrame>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 400, maxHeight: '90%', borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  content: { padding: 24, paddingBottom: 16 },
  icon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  title: { fontFamily: DISPLAY_FONT, fontSize: 25, lineHeight: 31, fontWeight: '700' },
  message: { fontSize: 16, lineHeight: 23, marginTop: 8 },
  actions: { marginTop: 22, gap: 10 },
  button: { minHeight: 50, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 8 },
  buttonText: { fontSize: 16, lineHeight: 21, fontWeight: '600', textAlign: 'center' },
});
