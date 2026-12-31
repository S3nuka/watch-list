import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusPillBar } from '@/components/StatusPillBar';
import { useLibrary } from '@/context/LibraryContext';
import { useAppTheme } from '@/context/ThemeContext';
import { testGeminiKey } from '@/services/gemini';
import { testTmdbKey } from '@/services/tmdb';

function formatSyncTime(ts: number | null): string {
  if (!ts) return 'Not synced yet';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export default function SettingsScreen() {
  const { theme, isDark, toggleTheme } = useAppTheme();
  const {
    tmdbApiKey,
    geminiApiKey,
    cloudUser,
    syncStatus,
    lastSyncedAt,
    syncError,
    signInCloud,
    signUpCloud,
    signOutCloud,
    syncNow,
    setApiKeys,
    exportBackupJson,
    importBackupJson,
  } = useLibrary();

  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [emailDraft, setEmailDraft] = useState('');
  const [passwordDraft, setPasswordDraft] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState<{
    type: 'error' | 'info';
    text: string;
  } | null>(null);

  const [tmdbDraft, setTmdbDraft] = useState(tmdbApiKey);
  const [geminiDraft, setGeminiDraft] = useState(geminiApiKey);
  const [testingTmdb, setTestingTmdb] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [tmdbStatus, setTmdbStatus] = useState<string | null>(null);
  const [geminiStatus, setGeminiStatus] = useState<string | null>(null);

  const [restoreModalOpen, setRestoreModalOpen] = useState(false);
  const [restoreJson, setRestoreJson] = useState('');
  const [restoring, setRestoring] = useState(false);

  const handleCloudAuth = async () => {
    const email = emailDraft.trim();
    if (!email || !passwordDraft) {
      setAuthMessage({
        type: 'error',
        text: 'Enter both your email and password.',
      });
      return;
    }
    if (passwordDraft.length < 6) {
      setAuthMessage({
        type: 'error',
        text: 'Password must be at least 6 characters.',
      });
      return;
    }
    setAuthLoading(true);
    setAuthMessage(null);
    try {
      if (authMode === 'signin') {
        await signInCloud(email, passwordDraft);
        setPasswordDraft('');
      } else {
        const res = await signUpCloud(email, passwordDraft);
        setPasswordDraft('');
        if (res.needsEmailConfirmation) {
          setAuthMessage({
            type: 'info',
            text: 'Account created! Check your inbox to confirm your email, then tap Sign In.',
          });
          setAuthMode('signin');
        }
      }
    } catch (err) {
      setAuthMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Could not connect to cloud account.',
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutCloud();
      setAuthMessage(null);
    } catch (err) {
      Alert.alert(
        'Sign Out Failed',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  };

  const handleSaveKeys = async () => {
    await setApiKeys({ tmdbApiKey: tmdbDraft, geminiApiKey: geminiDraft });
    setTmdbStatus('Saved');
    setGeminiStatus('Saved');
  };

  const handleTestTmdb = async () => {
    setTestingTmdb(true);
    setTmdbStatus(null);
    try {
      await setApiKeys({ tmdbApiKey: tmdbDraft });
      await testTmdbKey(tmdbDraft);
      setTmdbStatus('Connected ✓');
    } catch (err) {
      setTmdbStatus(err instanceof Error ? err.message : 'Connection failed');
    } finally {
      setTestingTmdb(false);
    }
  };

  const handleTestGemini = async () => {
    setTestingGemini(true);
    setGeminiStatus(null);
    try {
      await setApiKeys({ geminiApiKey: geminiDraft });
      const model = await testGeminiKey(geminiDraft);
      setGeminiStatus(`Connected (${model}) ✓`);
    } catch (err) {
      setGeminiStatus(err instanceof Error ? err.message : 'Connection failed');
    } finally {
      setTestingGemini(false);
    }
  };

  const handleExport = async () => {
    const json = exportBackupJson();
    try {
      await Share.share({
        title: 'Watch List Backup',
        message: json,
      });
    } catch {
      Alert.alert('Export Failed', 'Could not open the share sheet.');
    }
  };

  const handleImport = async () => {
    if (!restoreJson.trim()) return;
    setRestoring(true);
    try {
      const count = await importBackupJson(restoreJson.trim());
      setRestoreModalOpen(false);
      setRestoreJson('');
      Alert.alert('Backup Restored', `Restored ${count} titles cleanly.`);
    } catch (err) {
      Alert.alert(
        'Invalid Backup',
        err instanceof Error ? err.message : 'Could not parse JSON backup.'
      );
    } finally {
      setRestoring(false);
    }
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.colors.canvas }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.pad}>
          <Text
            style={[
              styles.pageTitle,
              { color: theme.colors.text, fontFamily: theme.fonts.headingBold },
            ]}
          >
            Settings
          </Text>
          <Text
            style={[
              styles.pageSubtitle,
              { color: theme.colors.textMuted, fontFamily: theme.fonts.body },
            ]}
          >
            Cloud sync, appearance, API keys, and backups
          </Text>

          {/* Cloud Sync Card */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.colors.surface,
                borderColor: cloudUser
                  ? theme.colors.borderStrong
                  : theme.colors.border,
              },
            ]}
          >
            <View style={styles.cloudHeaderRow}>
              <View style={styles.cloudTitleLeft}>
                <Ionicons
                  name={cloudUser ? 'cloud-done' : 'cloud-outline'}
                  size={21}
                  color={
                    cloudUser ? theme.colors.success : theme.colors.primary
                  }
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.cardTitle,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.headingBold,
                      },
                    ]}
                  >
                    Cloud Sync
                  </Text>
                  <Text
                    style={[
                      styles.rowSub,
                      {
                        color: theme.colors.textMuted,
                        fontFamily: theme.fonts.body,
                      },
                    ]}
                  >
                    {cloudUser
                      ? 'Auto-backing up to Supabase'
                      : 'Keep your library safe across phones'}
                  </Text>
                </View>
              </View>

              {cloudUser ? (
                <View
                  style={[
                    styles.syncBadge,
                    {
                      backgroundColor:
                        syncStatus === 'error' || syncStatus === 'offline'
                          ? theme.colors.primarySoft
                          : theme.colors.surfaceElevated,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  {syncStatus === 'syncing' ? (
                    <ActivityIndicator
                      size="small"
                      color={theme.colors.primary}
                    />
                  ) : (
                    <View
                      style={[
                        styles.syncDot,
                        {
                          backgroundColor:
                            syncStatus === 'synced'
                              ? theme.colors.success
                              : syncStatus === 'error' ||
                                  syncStatus === 'offline'
                                ? theme.colors.primary
                                : theme.colors.textMuted,
                        },
                      ]}
                    />
                  )}
                  <Text
                    style={[
                      styles.syncBadgeText,
                      {
                        color: theme.colors.textSecondary,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    {syncStatus === 'syncing'
                      ? 'Syncing'
                      : syncStatus === 'synced'
                        ? 'Synced'
                        : syncStatus === 'offline'
                          ? 'Offline'
                          : syncStatus === 'error'
                            ? 'Retry'
                            : 'Ready'}
                  </Text>
                </View>
              ) : null}
            </View>

            {cloudUser ? (
              <>
                <View
                  style={[
                    styles.accountInfoBox,
                    {
                      backgroundColor: theme.colors.canvas,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.accountEmail,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    {cloudUser.email || 'Signed-in account'}
                  </Text>
                  <Text
                    style={[
                      styles.rowSub,
                      {
                        color: theme.colors.textMuted,
                        fontFamily: theme.fonts.body,
                      },
                    ]}
                  >
                    Last synced: {formatSyncTime(lastSyncedAt)}
                  </Text>
                </View>

                {syncError ? (
                  <Text
                    style={[
                      styles.authMsgText,
                      {
                        color: theme.colors.danger,
                        fontFamily: theme.fonts.body,
                      },
                    ]}
                  >
                    {syncError}
                  </Text>
                ) : null}

                <View style={styles.btnRow}>
                  <Pressable
                    onPress={syncNow}
                    disabled={syncStatus === 'syncing'}
                    style={[
                      styles.backupBtn,
                      { backgroundColor: theme.colors.primary },
                    ]}
                  >
                    {syncStatus === 'syncing' ? (
                      <ActivityIndicator
                        size="small"
                        color={theme.colors.onPrimary}
                      />
                    ) : (
                      <>
                        <Ionicons
                          name="sync"
                          size={16}
                          color={theme.colors.onPrimary}
                        />
                        <Text
                          style={[
                            styles.savePrimaryText,
                            {
                              color: theme.colors.onPrimary,
                              fontFamily: theme.fonts.headingBold,
                            },
                          ]}
                        >
                          Sync Now
                        </Text>
                      </>
                    )}
                  </Pressable>

                  <Pressable
                    onPress={handleSignOut}
                    style={[
                      styles.backupBtn,
                      {
                        backgroundColor: theme.colors.surfaceElevated,
                        borderColor: theme.colors.borderStrong,
                        borderWidth: 1,
                      },
                    ]}
                  >
                    <Ionicons
                      name="log-out-outline"
                      size={16}
                      color={theme.colors.text}
                    />
                    <Text
                      style={[
                        styles.testBtnText,
                        {
                          color: theme.colors.text,
                          fontFamily: theme.fonts.headingSemiBold,
                        },
                      ]}
                    >
                      Sign Out
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <StatusPillBar
                  value={authMode}
                  onChange={(next) => {
                    setAuthMode(next);
                    setAuthMessage(null);
                  }}
                  options={[
                    { key: 'signin', label: 'Sign In' },
                    { key: 'signup', label: 'Create Account' },
                  ]}
                />

                <View style={styles.keyField}>
                  <TextInput
                    value={emailDraft}
                    onChangeText={setEmailDraft}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    placeholder="Email address"
                    placeholderTextColor={theme.colors.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.colors.canvas,
                        borderColor: theme.colors.border,
                        color: theme.colors.text,
                        fontFamily: theme.fonts.body,
                      },
                    ]}
                  />
                  <TextInput
                    value={passwordDraft}
                    onChangeText={setPasswordDraft}
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry
                    placeholder="Password (min 6 characters)"
                    placeholderTextColor={theme.colors.textMuted}
                    onSubmitEditing={handleCloudAuth}
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.colors.canvas,
                        borderColor: theme.colors.border,
                        color: theme.colors.text,
                        fontFamily: theme.fonts.body,
                      },
                    ]}
                  />
                </View>

                {authMessage ? (
                  <Text
                    style={[
                      styles.authMsgText,
                      {
                        color:
                          authMessage.type === 'error'
                            ? theme.colors.danger
                            : theme.colors.success,
                        fontFamily: theme.fonts.bodyMedium,
                      },
                    ]}
                  >
                    {authMessage.text}
                  </Text>
                ) : null}

                <Pressable
                  onPress={handleCloudAuth}
                  disabled={authLoading}
                  style={[
                    styles.cloudSubmitBtn,
                    {
                      backgroundColor: theme.colors.primary,
                      opacity: authLoading ? 0.8 : 1,
                    },
                  ]}
                >
                  {authLoading ? (
                    <ActivityIndicator
                      size="small"
                      color={theme.colors.onPrimary}
                    />
                  ) : (
                    <>
                      <Ionicons
                        name="cloud-upload-outline"
                        size={17}
                        color={theme.colors.onPrimary}
                      />
                      <Text
                        style={[
                          styles.savePrimaryText,
                          {
                            color: theme.colors.onPrimary,
                            fontFamily: theme.fonts.headingBold,
                          },
                        ]}
                      >
                        {authMode === 'signin'
                          ? 'Sign In & Sync'
                          : 'Create Account & Sync'}
                      </Text>
                    </>
                  )}
                </Pressable>
              </>
            )}
          </View>

          {/* Appearance Card */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <View style={styles.switchRow}>
              <View style={styles.switchLeft}>
                <Ionicons
                  name={isDark ? 'moon' : 'sunny'}
                  size={20}
                  color={theme.colors.primary}
                />
                <View>
                  <Text
                    style={[
                      styles.rowTitle,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    Cinema Dark Mode
                  </Text>
                  <Text
                    style={[
                      styles.rowSub,
                      {
                        color: theme.colors.textMuted,
                        fontFamily: theme.fonts.body,
                      },
                    ]}
                  >
                    Toggle between Dark and Crisp Light themes
                  </Text>
                </View>
              </View>
              <Switch
                value={isDark}
                onValueChange={toggleTheme}
                trackColor={{
                  false: theme.colors.surfaceElevated,
                  true: theme.colors.primarySoft,
                }}
                thumbColor={isDark ? theme.colors.primary : '#94A3B8'}
              />
            </View>
          </View>

          {/* API Keys Card */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.cardTitle,
                {
                  color: theme.colors.text,
                  fontFamily: theme.fonts.headingBold,
                },
              ]}
            >
              Online API Keys
            </Text>

            <View style={styles.keyField}>
              <View style={styles.keyLabelRow}>
                <Text
                  style={[
                    styles.keyLabel,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.headingMedium,
                    },
                  ]}
                >
                  TMDB API Key
                </Text>
                {tmdbStatus ? (
                  <Text
                    style={[
                      styles.statusText,
                      {
                        color: tmdbStatus.includes('✓')
                          ? theme.colors.success
                          : theme.colors.primary,
                        fontFamily: theme.fonts.bodyMedium,
                      },
                    ]}
                  >
                    {tmdbStatus}
                  </Text>
                ) : null}
              </View>
              <TextInput
                value={tmdbDraft}
                onChangeText={setTmdbDraft}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="Paste TMDB v3 API key..."
                placeholderTextColor={theme.colors.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.colors.canvas,
                    borderColor: theme.colors.border,
                    color: theme.colors.text,
                    fontFamily: theme.fonts.body,
                  },
                ]}
              />
              <Pressable
                onPress={handleTestTmdb}
                disabled={testingTmdb}
                style={[
                  styles.testBtn,
                  {
                    backgroundColor: theme.colors.surfaceElevated,
                    borderColor: theme.colors.borderStrong,
                  },
                ]}
              >
                {testingTmdb ? (
                  <ActivityIndicator size="small" color={theme.colors.primary} />
                ) : (
                  <Text
                    style={[
                      styles.testBtnText,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    Save & Test TMDB
                  </Text>
                )}
              </Pressable>
            </View>

            <View style={styles.keyField}>
              <View style={styles.keyLabelRow}>
                <Text
                  style={[
                    styles.keyLabel,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.headingMedium,
                    },
                  ]}
                >
                  Gemini API Key (AI Recommender)
                </Text>
                {geminiStatus ? (
                  <Text
                    style={[
                      styles.statusText,
                      {
                        color: geminiStatus.includes('✓')
                          ? theme.colors.success
                          : theme.colors.primary,
                        fontFamily: theme.fonts.bodyMedium,
                      },
                    ]}
                  >
                    {geminiStatus}
                  </Text>
                ) : null}
              </View>
              <TextInput
                value={geminiDraft}
                onChangeText={setGeminiDraft}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="Paste Google Gemini API key..."
                placeholderTextColor={theme.colors.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.colors.canvas,
                    borderColor: theme.colors.border,
                    color: theme.colors.text,
                    fontFamily: theme.fonts.body,
                  },
                ]}
              />
              <View style={styles.btnRow}>
                <Pressable
                  onPress={handleTestGemini}
                  disabled={testingGemini}
                  style={[
                    styles.testBtn,
                    {
                      flex: 1,
                      backgroundColor: theme.colors.surfaceElevated,
                      borderColor: theme.colors.borderStrong,
                    },
                  ]}
                >
                  {testingGemini ? (
                    <ActivityIndicator
                      size="small"
                      color={theme.colors.primary}
                    />
                  ) : (
                    <Text
                      style={[
                        styles.testBtnText,
                        {
                          color: theme.colors.text,
                          fontFamily: theme.fonts.headingSemiBold,
                        },
                      ]}
                    >
                      Save & Test Gemini
                    </Text>
                  )}
                </Pressable>

                <Pressable
                  onPress={handleSaveKeys}
                  style={[
                    styles.savePrimaryBtn,
                    { backgroundColor: theme.colors.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.savePrimaryText,
                      {
                        color: theme.colors.onPrimary,
                        fontFamily: theme.fonts.headingBold,
                      },
                    ]}
                  >
                    Save All
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>

          {/* Backup & Restore Card */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.cardTitle,
                {
                  color: theme.colors.text,
                  fontFamily: theme.fonts.headingBold,
                },
              ]}
            >
              Backup & Restore
            </Text>
            <Text
              style={[
                styles.rowSub,
                {
                  color: theme.colors.textMuted,
                  fontFamily: theme.fonts.body,
                },
              ]}
            >
              Export your movies, TV shows, ratings, and watched episodes as
              JSON to keep a backup or transfer to a new phone.
            </Text>
            <View style={styles.btnRow}>
              <Pressable
                onPress={handleExport}
                style={[
                  styles.backupBtn,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Ionicons
                  name="share-outline"
                  size={17}
                  color={theme.colors.onPrimary}
                />
                <Text
                  style={[
                    styles.savePrimaryText,
                    {
                      color: theme.colors.onPrimary,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  Export JSON
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setRestoreModalOpen(true)}
                style={[
                  styles.backupBtn,
                  {
                    backgroundColor: theme.colors.surfaceElevated,
                    borderColor: theme.colors.borderStrong,
                    borderWidth: 1,
                  },
                ]}
              >
                <Ionicons
                  name="download-outline"
                  size={17}
                  color={theme.colors.text}
                />
                <Text
                  style={[
                    styles.testBtnText,
                    {
                      color: theme.colors.text,
                      fontFamily: theme.fonts.headingSemiBold,
                    },
                  ]}
                >
                  Restore JSON
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Restore Backup Modal */}
      <Modal
        visible={restoreModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setRestoreModalOpen(false)}
      >
        <View
          style={[
            styles.modalOverlay,
            { backgroundColor: theme.colors.overlay },
          ]}
        >
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.borderStrong,
              },
            ]}
          >
            <Text
              style={[
                styles.cardTitle,
                {
                  color: theme.colors.text,
                  fontFamily: theme.fonts.headingBold,
                },
              ]}
            >
              Restore Watch List Backup
            </Text>
            <TextInput
              value={restoreJson}
              onChangeText={setRestoreJson}
              multiline
              placeholder="Paste exported JSON backup here..."
              placeholderTextColor={theme.colors.textMuted}
              style={[
                styles.restoreInput,
                {
                  backgroundColor: theme.colors.canvas,
                  borderColor: theme.colors.border,
                  color: theme.colors.text,
                  fontFamily: theme.fonts.body,
                },
              ]}
            />
            <View style={styles.btnRow}>
              <Pressable
                onPress={() => setRestoreModalOpen(false)}
                style={[
                  styles.backupBtn,
                  {
                    backgroundColor: theme.colors.surfaceElevated,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.testBtnText,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.headingSemiBold,
                    },
                  ]}
                >
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleImport}
                disabled={restoring}
                style={[
                  styles.backupBtn,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                {restoring ? (
                  <ActivityIndicator
                    size="small"
                    color={theme.colors.onPrimary}
                  />
                ) : (
                  <Text
                    style={[
                      styles.savePrimaryText,
                      {
                        color: theme.colors.onPrimary,
                        fontFamily: theme.fonts.headingBold,
                      },
                    ]}
                  >
                    Restore Now
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: Platform.OS === 'android' ? 40 : 12,
    paddingBottom: 118,
  },
  pad: {
    paddingHorizontal: 16,
    gap: 16,
  },
  pageTitle: {
    fontSize: 28,
    letterSpacing: -0.4,
  },
  pageSubtitle: {
    fontSize: 14,
    marginTop: -10,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  cardTitle: {
    fontSize: 16,
  },
  cloudHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cloudTitleLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  syncBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
  },
  syncDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  syncBadgeText: {
    fontSize: 11,
  },
  accountInfoBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 3,
  },
  accountEmail: {
    fontSize: 14,
  },
  authMsgText: {
    fontSize: 12,
    lineHeight: 18,
  },
  cloudSubmitBtn: {
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowTitle: {
    fontSize: 15,
  },
  rowSub: {
    fontSize: 12,
    lineHeight: 18,
  },
  keyField: {
    gap: 8,
  },
  keyLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  keyLabel: {
    fontSize: 13,
  },
  statusText: {
    fontSize: 12,
  },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  testBtn: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  testBtnText: {
    fontSize: 13,
  },
  savePrimaryBtn: {
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  savePrimaryText: {
    fontSize: 13,
  },
  backupBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  restoreInput: {
    height: 160,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    fontSize: 12,
    textAlignVertical: 'top',
  },
});
