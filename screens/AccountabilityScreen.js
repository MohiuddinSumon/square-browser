/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * AccountabilityScreen.js — schedules, the block list / SafeSearch, the commitment lock and
 * the weekly summary for an accountability partner.
 *
 * Every change goes through useProtectedChange (components/ProtectionGate.js), so the
 * commitment lock can hold back changes that make limits weaker. Rules live in
 * utils/protection.js.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Modal, TextInput, Share } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useBrowser } from '../context/BrowserContext';
import { showDialog } from '../components/AppDialog';
import { getTheme } from '../theme';
import ScreenHeader from '../components/ScreenHeader';
import { Section, Row, Chip, ThemedSwitch } from '../components/SettingsList';
import { useProtectedChange } from '../components/ProtectionGate';
import { formatClock, formatLongDate } from '../i18n';
import {
  validateSchedules, formatMinutes, normalizeDomain, makeSalt, hashPin, isValidPin, MAX_SCHEDULES,
} from '../utils/protection';
import { buildWeeklySummary } from '../utils/exportData';
import { loadAllUsage } from '../utils/storage';

const COMMITMENT_MODES = ['off', 'delay', 'pin'];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

const AccountabilityScreen = ({ navigation }) => {
  const {
    schedules,
    blocking,
    commitment,
    pendingChanges,
    cancelPendingChange,
    timerEnabled,
    dailyLimitMs,
    strictMode,
    isDarkMode,
    language,
    t,
  } = useBrowser();
  const theme = getTheme(isDarkMode);
  const { colors, borderRadius } = theme;
  const [requestChange, protectionGate] = useProtectedChange();

  const [editing, setEditing] = useState(null); // schedule being edited, or null
  const [siteInput, setSiteInput] = useState('');
  const [pinSetup, setPinSetup] = useState(null); // { pin, confirm, error }

  const dayNames = t('schedules.days');
  const describeDays = (days) =>
    days.length === 7 ? t('schedules.everyDay') : [...days].sort().map((d) => dayNames[d]).join(', ');

  // ---- Commitment lock ----
  const chooseMode = (mode) => {
    if (mode === commitment.mode) return;
    if (mode === 'pin') {
      setPinSetup({ pin: '', confirm: '', error: null });
      return;
    }
    requestChange('commitment', { mode, pinHash: null, salt: null });
  };

  const savePin = async () => {
    if (!isValidPin(pinSetup.pin)) {
      setPinSetup({ ...pinSetup, error: t('commitment.pinInvalid') });
      return;
    }
    if (pinSetup.pin !== pinSetup.confirm) {
      setPinSetup({ ...pinSetup, error: t('commitment.pinMismatch') });
      return;
    }
    const salt = makeSalt();
    const pin = pinSetup.pin;
    setPinSetup(null);
    await requestChange('commitment', { mode: 'pin', salt, pinHash: hashPin(pin, salt) });
  };

  // ---- Schedules ----
  const saveSchedules = async (next) => {
    const error = validateSchedules(next);
    if (error) {
      showDialog(t('schedules.title'), t(error));
      return false;
    }
    await requestChange('schedules', next);
    return true;
  };

  const startNewSchedule = () => {
    if (schedules.length >= MAX_SCHEDULES) {
      showDialog(t('schedules.title'), t('schedules.errorTooMany'));
      return;
    }
    setEditing({ id: null, enabled: true, start: 23 * 60, end: 6 * 60, days: [...ALL_DAYS] });
  };

  const saveEditing = async () => {
    const schedule = { ...editing, id: editing.id || Date.now().toString(36) };
    const next = editing.id
      ? schedules.map((s) => (s.id === editing.id ? schedule : s))
      : [...schedules, schedule];
    if (await saveSchedules(next)) setEditing(null);
  };

  const deleteEditing = async () => {
    const next = schedules.filter((s) => s.id !== editing.id);
    setEditing(null);
    await requestChange('schedules', next);
  };

  const shiftTime = (field, delta) => {
    setEditing((e) => ({ ...e, [field]: (e[field] + delta + 1440) % 1440 }));
  };

  const toggleDay = (day) => {
    setEditing((e) => ({
      ...e,
      days: e.days.includes(day) ? e.days.filter((d) => d !== day) : [...e.days, day],
    }));
  };

  // ---- Block list ----
  const addSite = () => {
    const domain = normalizeDomain(siteInput);
    if (!domain) {
      showDialog(t('blocking.sites'), t('blocking.invalidDomain'));
      return;
    }
    setSiteInput('');
    if (blocking.sites.includes(domain)) return;
    requestChange('blocking', { ...blocking, sites: [...blocking.sites, domain] });
  };

  // ---- Weekly summary ----
  const sendSummary = async () => {
    const usage = await loadAllUsage();
    const message = buildWeeklySummary(t, usage, {
      timerEnabled,
      dailyLimitMs,
      strictMode,
      scheduleCount: schedules.filter((s) => s.enabled).length,
      blockedSiteCount: blocking.sites.length,
      adult: blocking.adult,
      safeSearch: blocking.safeSearch,
      commitmentMode: commitment.mode,
    });
    Share.share({ message }).catch(() => {});
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.groupedBackground }}>
      <ScreenHeader title={t('accountability.title')} onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {pendingChanges.length > 0 && (
          <Section title={t('commitment.pendingSection')}>
            {pendingChanges.map((change) => {
              const when = new Date(change.applyAt);
              return (
                <Row
                  key={change.type}
                  icon="hourglass-outline"
                  iconColor={colors.warning}
                  label={t('commitment.change_' + change.type)}
                  hint={t('commitment.pendingApplies', { date: formatLongDate(language, when), time: formatClock(language, when) })}
                  right={<Chip label={t('commitment.undo')} onPress={() => cancelPendingChange(change.type)} />}
                />
              );
            })}
          </Section>
        )}

        <Section title={t('schedules.title')} footnote={t('schedules.hint')}>
          {schedules.map((s) => (
            <Row
              key={s.id}
              icon="moon-outline"
              label={`${formatMinutes(s.start)} – ${formatMinutes(s.end)}`}
              hint={describeDays(s.days)}
              onPress={() => setEditing({ ...s, days: [...s.days] })}
              right={(
                <ThemedSwitch
                  label={`${formatMinutes(s.start)} – ${formatMinutes(s.end)}`}
                  value={s.enabled}
                  onValueChange={(enabled) => saveSchedules(schedules.map((x) => (x.id === s.id ? { ...x, enabled } : x)))}
                />
              )}
            />
          ))}
          <Row icon="add-circle-outline" label={t('schedules.add')} labelColor={colors.accent} onPress={startNewSchedule} />
        </Section>

        <Section title={t('blocking.title')}>
          <Row
            icon="eye-off-outline"
            label={t('blocking.adult')}
            hint={t('blocking.adultHint')}
            switchValue={blocking.adult}
            onSwitch={(adult) => requestChange('blocking', { ...blocking, adult })}
          />
          <Row
            icon="search-outline"
            label={t('blocking.safeSearch')}
            hint={t('blocking.safeSearchHint')}
            switchValue={blocking.safeSearch}
            onSwitch={(safeSearch) => requestChange('blocking', { ...blocking, safeSearch })}
          />
        </Section>

        <Section title={t('blocking.sites')}>
          {blocking.sites.map((site) => (
            <Row
              key={site}
              icon="ban-outline"
              iconColor={colors.danger}
              label={site}
              right={(
                <Pressable
                  onPress={() => requestChange('blocking', { ...blocking, sites: blocking.sites.filter((d) => d !== site) })}
                  style={styles.remove}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('common.remove')}: ${site}`}
                >
                  <Ionicons name="close" size={20} color={colors.textTertiary} />
                </Pressable>
              )}
            />
          ))}
          <View style={styles.addRow}>
            <TextInput
              value={siteInput}
              onChangeText={setSiteInput}
              placeholder={t('blocking.addPlaceholder')}
              placeholderTextColor={colors.textTertiary}
              accessibilityLabel={t('blocking.sites')}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="done"
              onSubmitEditing={addSite}
              style={[styles.addInput, { color: colors.text, backgroundColor: colors.surfaceAlt, borderRadius: borderRadius.sm }]}
            />
            <Chip label={t('blocking.add')} selected={siteInput.trim() !== ''} onPress={addSite} />
          </View>
        </Section>

        {blocking.allowed.length > 0 && (
          <Section title={t('blocking.allowedTitle')} footnote={t('blocking.allowedHint')}>
            {blocking.allowed.map((site) => (
              <Row
                key={site}
                icon="checkmark-circle-outline"
                label={site}
                right={(
                  <Pressable
                    onPress={() => requestChange('blocking', { ...blocking, allowed: blocking.allowed.filter((d) => d !== site) })}
                    style={styles.remove}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('common.remove')}: ${site}`}
                  >
                    <Ionicons name="close" size={20} color={colors.textTertiary} />
                  </Pressable>
                )}
              />
            ))}
          </Section>
        )}

        <Section title={t('commitment.title')} footnote={t('commitment.hint')}>
          {COMMITMENT_MODES.map((mode) => (
            <Row
              key={mode}
              role="radio"
              label={t('commitment.mode_' + mode)}
              hint={t('commitment.mode_' + mode + 'Hint')}
              selected={commitment.mode === mode}
              onPress={() => chooseMode(mode)}
            />
          ))}
        </Section>

        <Section title={t('summary.title')}>
          <Row icon="paper-plane-outline" label={t('summary.send')} hint={t('summary.sendHint')} onPress={sendSummary} />
        </Section>
      </ScrollView>

      {/* Schedule editor */}
      <Modal visible={editing != null} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <View style={[styles.overlay, { backgroundColor: colors.scrim }]}>
          {editing && (
            <View style={[styles.sheet, { backgroundColor: colors.surface, borderRadius: borderRadius.md }]}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{t(editing.id ? 'schedules.edit' : 'schedules.add')}</Text>
              {['start', 'end'].map((field) => (
                <View key={field}>
                  <View style={styles.timeHeader}>
                    <Text style={[styles.sheetText, { color: colors.textSecondary }]}>{t('schedules.' + field)}</Text>
                    <Text style={[styles.timeValue, { color: colors.text }]} accessibilityLiveRegion="polite">
                      {formatMinutes(editing[field])}
                    </Text>
                  </View>
                  <View style={styles.timeRow}>
                    {[[-60, '−1', 'h'], [-5, '−5', 'm'], [5, '+5', 'm'], [60, '+1', 'h']].map(([minutes, sign, unit]) => (
                      <Chip
                        key={minutes}
                        flex
                        label={sign + t('units.' + unit)}
                        accessibilityLabel={`${t('schedules.' + field)} ${sign}${t('units.' + unit)}`}
                        onPress={() => shiftTime(field, minutes)}
                      />
                    ))}
                  </View>
                </View>
              ))}
              <View style={styles.dayRow}>
                {ALL_DAYS.map((day) => (
                  <Chip key={day} role="checkbox" label={dayNames[day]} selected={editing.days.includes(day)} onPress={() => toggleDay(day)} />
                ))}
              </View>
              <View style={styles.sheetButtons}>
                {editing.id && <Chip danger label={t('schedules.delete')} onPress={deleteEditing} />}
                <View style={{ flex: 1 }} />
                <Chip label={t('common.cancel')} onPress={() => setEditing(null)} />
                <Chip selected label={t('schedules.save')} onPress={saveEditing} />
              </View>
            </View>
          )}
        </View>
      </Modal>

      {/* Set PIN */}
      <Modal visible={pinSetup != null} transparent animationType="fade" onRequestClose={() => setPinSetup(null)}>
        <View style={[styles.overlay, { backgroundColor: colors.scrim }]}>
          {pinSetup && (
            <View style={[styles.sheet, { backgroundColor: colors.surface, borderRadius: borderRadius.md }]}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('commitment.setPinTitle')}</Text>
              <Text style={[styles.sheetText, { color: colors.textSecondary }]}>{t('commitment.setPinMessage')}</Text>
              {['pin', 'confirm'].map((field) => (
                <TextInput
                  key={field}
                  value={pinSetup[field]}
                  onChangeText={(text) => setPinSetup({ ...pinSetup, [field]: text.replace(/\D/g, '').slice(0, 8), error: null })}
                  placeholder={field === 'pin' ? '••••' : t('commitment.confirmPin')}
                  placeholderTextColor={colors.textTertiary}
                  keyboardType="number-pad"
                  secureTextEntry
                  maxLength={8}
                  style={[styles.pinInput, { color: colors.text, borderColor: colors.border, borderRadius: borderRadius.sm }]}
                />
              ))}
              {pinSetup.error && <Text style={[styles.sheetText, { color: colors.danger }]}>{pinSetup.error}</Text>}
              <View style={styles.sheetButtons}>
                <View style={{ flex: 1 }} />
                <Chip label={t('common.cancel')} onPress={() => setPinSetup(null)} />
                <Chip selected label={t('schedules.save')} onPress={savePin} />
              </View>
            </View>
          )}
        </View>
      </Modal>

      {protectionGate}
    </View>
  );
};

const styles = StyleSheet.create({
  remove: { width: 48, height: 48, marginRight: -12, marginVertical: -10, alignItems: 'center', justifyContent: 'center' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  addInput: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 14, fontSize: 16 },
  overlay: { flex: 1, justifyContent: 'center', paddingHorizontal: 16 },
  sheet: { padding: 20, gap: 16 },
  sheetTitle: { fontSize: 20, fontWeight: '600' },
  sheetText: { fontSize: 15, lineHeight: 21 },
  timeHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 },
  timeRow: { flexDirection: 'row', gap: 6 },
  timeValue: { fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  dayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sheetButtons: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  pinInput: { minHeight: 52, paddingHorizontal: 14, borderWidth: 1, fontSize: 20, textAlign: 'center', letterSpacing: 4 },
});

export default AccountabilityScreen;
