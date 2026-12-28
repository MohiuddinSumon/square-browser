/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * ProtectionGate — the one place that asks for the partner's PIN or explains the 24-hour
 * wait when the commitment lock holds back a change (see utils/protection.js).
 *
 *   const [requestChange, gate] = useProtectedChange();
 *   const status = await requestChange('timer', nextValue); // 'applied' | 'pending' | 'cancelled'
 *   ...render {gate} somewhere in the screen.
 */
import React, { useCallback, useRef, useState } from 'react';
import { Text, TextInput, StyleSheet } from 'react-native';
import { useBrowser } from '../context/BrowserContext';
import { showDialog, DialogFrame, DialogButton } from './AppDialog';
import { getTheme } from '../theme';
import { formatClock, formatLongDate } from '../i18n';

export const useProtectedChange = () => {
  const { requestProtectionChange, cancelPendingChange, isDarkMode, language, t } = useBrowser();
  const { dialog, borderRadius } = getTheme(isDarkMode);
  const [pinRequest, setPinRequest] = useState(null); // { type, value }
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const resolver = useRef(null);

  const finish = (status) => {
    setPinRequest(null);
    setPin('');
    setError(false);
    if (resolver.current) resolver.current(status);
    resolver.current = null;
  };

  const explainPending = useCallback((type, applyAt) => {
    const when = new Date(applyAt);
    showDialog(
      t('commitment.pendingTitle'),
      t('commitment.pendingMessage', { date: formatLongDate(language, when), time: formatClock(language, when) }),
      [
        { text: t('commitment.undo'), style: 'cancel', onPress: () => cancelPendingChange(type) },
        { text: t('common.ok') },
      ],
    );
  }, [cancelPendingChange, language, t]);

  const requestChange = useCallback(async (type, value) => {
    const result = await requestProtectionChange(type, value);
    if (result.status === 'pending') {
      explainPending(type, result.applyAt);
      return 'pending';
    }
    if (result.status === 'needPin') {
      return new Promise((resolve) => {
        resolver.current = resolve;
        setPinRequest({ type, value });
      });
    }
    return result.status;
  }, [requestProtectionChange, explainPending]);

  const submitPin = async () => {
    const result = await requestProtectionChange(pinRequest.type, pinRequest.value, { pin });
    if (result.status === 'badPin') {
      setError(true);
      setPin('');
      return;
    }
    finish(result.status);
  };

  const waitInstead = async () => {
    const { type, value } = pinRequest;
    const result = await requestProtectionChange(type, value, { wait: true });
    finish(result.status);
    if (result.status === 'pending') explainPending(type, result.applyAt);
  };

  const gate = (
    <DialogFrame
      visible={pinRequest != null}
      onClose={() => finish('cancelled')}
      icon="lock-closed-outline"
      title={t('commitment.pinTitle')}
      message={t('commitment.pinMessage')}
    >
      <TextInput
        value={pin}
        onChangeText={(text) => { setPin(text.replace(/\D/g, '').slice(0, 8)); setError(false); }}
        keyboardType="number-pad"
        secureTextEntry
        autoFocus
        maxLength={8}
        accessibilityLabel={t('commitment.pinTitle')}
        style={[styles.input, { color: dialog.text, borderColor: error ? dialog.danger : dialog.line, borderRadius: borderRadius.sm }]}
        placeholder="••••"
        placeholderTextColor={dialog.textSoft}
        onSubmitEditing={submitPin}
      />
      {error && <Text style={[styles.error, { color: dialog.onDangerSoft }]}>{t('commitment.wrongPin')}</Text>}
      <DialogButton label={t('commitment.unlock')} onPress={submitPin} />
      <DialogButton label={t('commitment.waitInstead')} onPress={waitInstead} tone="goSoft" />
      <DialogButton label={t('common.cancel')} onPress={() => finish('cancelled')} tone="quiet" />
    </DialogFrame>
  );

  return [requestChange, gate];
};

const styles = StyleSheet.create({
  input: { borderWidth: 1, paddingHorizontal: 14, minHeight: 50, fontSize: 22, letterSpacing: 6, textAlign: 'center' },
  error: { fontSize: 14 },
});
