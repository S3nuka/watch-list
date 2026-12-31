import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  LayoutChangeEvent,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLibrary } from '@/context/LibraryContext';
import { useAppTheme } from '@/context/ThemeContext';
import { getPosterUrl } from '@/services/tmdb';
import {
  formatRating,
  getPreviewRank,
  getRatingTierLabel,
  MAX_RATING,
  MIN_RATING,
  normalizeRating,
  parseRatingInput,
} from '@/utils/rating';

const TICK_COUNT = 51; // 0.0 to 10.0 in 0.2 steps (major tick every 5th = integer)
const TICKS = Array.from({ length: TICK_COUNT }, (_, i) => i);

export function RatingSheetModal() {
  const { theme, isDark } = useAppTheme();
  const {
    items,
    ratingPrompt,
    dismissRatingPrompt,
    updateItemRating,
  } = useLibrary();

  const item = ratingPrompt?.item ?? null;
  const reason = ratingPrompt?.reason ?? 'edit';
  const visible = Boolean(item);

  const [draft, setDraft] = useState<number>(8.0);
  const [typingMode, setTypingMode] = useState(false);
  const [inputText, setInputText] = useState('8.0');
  const [trackWidth, setTrackWidth] = useState(280);

  const trackWidthRef = useRef(280);
  const lastHapticValRef = useRef<number>(8.0);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (!item) return;
    const initial =
      typeof item.userRating === 'number'
        ? (normalizeRating(item.userRating) ?? 8.0)
        : 8.0;
    setDraft(initial);
    setInputText(formatRating(initial));
    lastHapticValRef.current = initial;
    setTypingMode(false);
  }, [item]);

  const applyDraft = (nextRaw: number, haptic = true) => {
    const next = normalizeRating(nextRaw);
    if (next === null) return;
    if (haptic && next !== lastHapticValRef.current) {
      lastHapticValRef.current = next;
      if (Platform.OS !== 'web') {
        Haptics.selectionAsync().catch(() => {});
      }
    }
    setDraft(next);
    setInputText(formatRating(next));
  };

  const updateFromLocationX = (x: number) => {
    const w = trackWidthRef.current;
    if (w <= 0) return;
    const ratio = Math.min(1, Math.max(0, x / w));
    const value = Math.round(ratio * 100) / 10; // 0.0 .. 10.0 in 0.1 steps
    applyDraft(value, true);
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          setTypingMode(false);
          updateFromLocationX(evt.nativeEvent.locationX);
        },
        onPanResponderMove: (evt) => {
          updateFromLocationX(evt.nativeEvent.locationX);
        },
      }),
    []
  );

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) {
      trackWidthRef.current = w;
      setTrackWidth(w);
    }
  };

  const handleOpenTyping = () => {
    setTypingMode(true);
    setInputText(formatRating(draft));
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  const handleTextChange = (raw: string) => {
    const cleaned = raw.replace(',', '.');
    if (cleaned === '') {
      setInputText('');
      return;
    }
    if (!/^\d{0,2}(\.\d?)?$/.test(cleaned)) return;
    const normStr = cleaned.startsWith('.') ? `0${cleaned}` : cleaned;
    const num = Number(normStr);
    if (Number.isNaN(num) || num > MAX_RATING) return;
    setInputText(normStr);
    const parsed = parseRatingInput(normStr);
    if (parsed !== null) {
      setDraft(parsed);
    }
  };

  const handleFinishTyping = () => {
    setTypingMode(false);
    const parsed = parseRatingInput(inputText);
    if (parsed !== null) {
      setDraft(parsed);
      setInputText(formatRating(parsed));
    } else {
      setInputText(formatRating(draft));
    }
  };

  const handleSave = async () => {
    if (!item) return;
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {}
      );
    }
    await updateItemRating(item.id, draft);
    dismissRatingPrompt();
  };

  const handleClearOrSkip = async () => {
    if (!item) return;
    if (reason === 'finished' && item.userRating === null) {
      dismissRatingPrompt();
      return;
    }
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    await updateItemRating(item.id, null);
    dismissRatingPrompt();
  };

  const previewRank = useMemo(() => {
    if (!item) return null;
    return getPreviewRank(items, item, draft, item.mediaType);
  }, [items, item, draft]);

  if (!item) return null;

  const posterUri = getPosterUrl(item.posterPath, 'w185');
  const isTv = item.mediaType === 'tv';
  const fillPct = Math.min(100, Math.max(0, (draft / MAX_RATING) * 100));
  const needleLeft = (fillPct / 100) * trackWidth;
  const tierLabel = getRatingTierLabel(draft);
  const rankSuffix = previewRank
    ? ` · #${previewRank.rank} ${isTv ? 'TV Show' : 'Movie'}`
    : '';
  const hasExistingRating = typeof item.userRating === 'number';
  const showSkipLabel = reason === 'finished' && !hasExistingRating;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={dismissRatingPrompt}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <Pressable
          onPress={dismissRatingPrompt}
          style={[styles.overlay, { backgroundColor: theme.colors.overlay }]}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.sheet,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.borderStrong,
              },
            ]}
          >
            {/* Drag Handle */}
            <View style={styles.handleWrap}>
              <View
                style={[
                  styles.handle,
                  { backgroundColor: theme.colors.borderStrong },
                ]}
              />
            </View>

            {/* Post-Finish Prompt Banner */}
            {reason === 'finished' ? (
              <View
                style={[
                  styles.finishBanner,
                  {
                    backgroundColor: theme.colors.primarySoft,
                    borderColor: theme.colors.borderStrong,
                  },
                ]}
              >
                <Ionicons
                  name="checkmark-circle"
                  size={15}
                  color={theme.colors.primary}
                />
                <Text
                  style={[
                    styles.finishBannerText,
                    {
                      color: theme.colors.text,
                      fontFamily: theme.fonts.headingSemiBold,
                    },
                  ]}
                >
                  Finished watching! What would you rate this{' '}
                  {isTv ? 'show' : 'movie'}?
                </Text>
              </View>
            ) : null}

            {/* Media Header Row */}
            <View style={styles.headerRow}>
              <View
                style={[
                  styles.posterWrap,
                  {
                    backgroundColor: theme.colors.surfaceElevated,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                {posterUri ? (
                  <Image
                    source={{ uri: posterUri }}
                    style={styles.posterImg}
                    contentFit="cover"
                  />
                ) : (
                  <Ionicons
                    name={isTv ? 'tv-outline' : 'film-outline'}
                    size={20}
                    color={theme.colors.textMuted}
                  />
                )}
              </View>

              <View style={styles.titleCol}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.titleText,
                    {
                      color: theme.colors.text,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  {item.title}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.metaText,
                    {
                      color: theme.colors.textMuted,
                      fontFamily: theme.fonts.body,
                    },
                  ]}
                >
                  {item.releaseYear ? `${item.releaseYear} · ` : ''}
                  {item.genres[0] || (isTv ? 'TV Series' : 'Movie')}
                </Text>
              </View>

              <Pressable
                onPress={dismissRatingPrompt}
                hitSlop={10}
                style={[
                  styles.closeCircle,
                  {
                    backgroundColor: theme.colors.surfaceElevated,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Ionicons
                  name="close"
                  size={17}
                  color={theme.colors.textSecondary}
                />
              </Pressable>
            </View>

            {/* Giant Hero Score Display */}
            <View style={styles.heroScoreSection}>
              <Pressable
                onPress={handleOpenTyping}
                style={styles.heroScoreRow}
                accessibilityLabel="Tap score to type exact decimal"
              >
                {typingMode ? (
                  <TextInput
                    ref={inputRef}
                    value={inputText}
                    onChangeText={handleTextChange}
                    onBlur={handleFinishTyping}
                    onSubmitEditing={handleFinishTyping}
                    keyboardType="decimal-pad"
                    returnKeyType="done"
                    maxLength={4}
                    selectTextOnFocus
                    style={[
                      styles.heroScoreInput,
                      {
                        color: theme.colors.text,
                        borderBottomColor: theme.colors.primary,
                        fontFamily: theme.fonts.headingBold,
                      },
                    ]}
                  />
                ) : (
                  <Text
                    style={[
                      styles.heroScoreText,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.headingBold,
                      },
                    ]}
                  >
                    {formatRating(draft)}
                  </Text>
                )}
                <Text
                  style={[
                    styles.heroScoreMax,
                    {
                      color: theme.colors.textMuted,
                      fontFamily: theme.fonts.headingSemiBold,
                    },
                  ]}
                >
                  /10
                </Text>
              </Pressable>

              {/* Tier + Live Rank Pill & Edit Pencil */}
              <View style={styles.tierRow}>
                <View
                  style={[
                    styles.tierPill,
                    {
                      backgroundColor: theme.colors.primarySoft,
                      borderColor: isDark
                        ? 'rgba(242, 84, 91, 0.34)'
                        : 'rgba(223, 59, 68, 0.28)',
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.tierDot,
                      { backgroundColor: theme.colors.primary },
                    ]}
                  />
                  <Text
                    style={[
                      styles.tierText,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    {tierLabel}
                    {rankSuffix}
                  </Text>
                </View>

                <Pressable
                  onPress={handleOpenTyping}
                  hitSlop={8}
                  accessibilityLabel="Type exact score"
                  style={[
                    styles.pencilBtn,
                    {
                      backgroundColor: theme.colors.surfaceElevated,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name="pencil"
                    size={13}
                    color={theme.colors.textSecondary}
                  />
                </Pressable>
              </View>
            </View>

            {/* Precision Horizontal Ruler Scrubber (0.0 -> 10.0) */}
            <View style={styles.scrubberSection}>
              <View
                style={styles.rulerHitArea}
                onLayout={handleTrackLayout}
                {...panResponder.panHandlers}
              >
                {/* Background rail */}
                <View
                  style={[
                    styles.railBase,
                    { backgroundColor: theme.colors.surfaceElevated },
                  ]}
                />

                {/* Active coral fill rail */}
                <View
                  style={[
                    styles.railFill,
                    {
                      width: `${fillPct}%`,
                      backgroundColor: isDark
                        ? 'rgba(242, 84, 91, 0.36)'
                        : 'rgba(223, 59, 68, 0.28)',
                    },
                  ]}
                />

                {/* Vertical Tick Marks */}
                <View style={styles.ticksRow} pointerEvents="none">
                  {TICKS.map((idx) => {
                    const isMajor = idx % 5 === 0;
                    const tickValue = idx * 0.2;
                    const active = tickValue <= draft + 0.001;
                    return (
                      <View
                        key={idx}
                        style={[
                          styles.tick,
                          isMajor ? styles.tickMajor : styles.tickMinor,
                          {
                            backgroundColor: active
                              ? isMajor
                                ? theme.colors.textSecondary
                                : theme.colors.primary
                              : theme.colors.borderStrong,
                            opacity: active ? (isMajor ? 0.9 : 0.65) : 0.45,
                          },
                        ]}
                      />
                    );
                  })}
                </View>

                {/* Glowing Coral Needle + Dot */}
                <View
                  pointerEvents="none"
                  style={[
                    styles.needleWrap,
                    {
                      left: Math.min(
                        Math.max(0, needleLeft),
                        trackWidth
                      ),
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.needleBar,
                      {
                        backgroundColor: theme.colors.primary,
                        shadowColor: theme.colors.primary,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.needleDot,
                      { backgroundColor: theme.colors.primary },
                    ]}
                  />
                </View>
              </View>

              <View style={styles.scaleLabelsRow}>
                <Text
                  style={[
                    styles.scaleLabel,
                    {
                      color: theme.colors.textMuted,
                      fontFamily: theme.fonts.bodyMedium,
                    },
                  ]}
                >
                  0.0
                </Text>
                <Text
                  style={[
                    styles.scaleLabel,
                    {
                      color: theme.colors.textMuted,
                      fontFamily: theme.fonts.bodyMedium,
                    },
                  ]}
                >
                  5.0
                </Text>
                <Text
                  style={[
                    styles.scaleLabel,
                    {
                      color: theme.colors.textMuted,
                      fontFamily: theme.fonts.bodyMedium,
                    },
                  ]}
                >
                  10.0
                </Text>
              </View>
            </View>

            {/* Fine-Tune Micro-Controls */}
            <View style={styles.fineTuneRow}>
              <Pressable
                onPress={() => applyDraft(draft - 0.1, true)}
                disabled={draft <= MIN_RATING}
                style={({ pressed }) => [
                  styles.nudgePill,
                  {
                    backgroundColor: theme.colors.surfaceElevated,
                    borderColor: theme.colors.border,
                    opacity: draft <= MIN_RATING ? 0.4 : pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.nudgeText,
                    {
                      color: theme.colors.text,
                      fontFamily: theme.fonts.headingSemiBold,
                    },
                  ]}
                >
                  −0.1
                </Text>
              </Pressable>

              <Pressable onPress={handleOpenTyping} hitSlop={8}>
                <Text
                  style={[
                    styles.tapHint,
                    {
                      color: theme.colors.textMuted,
                      fontFamily: theme.fonts.body,
                    },
                  ]}
                >
                  {typingMode ? 'Enter 0.0 – 10.0' : 'Tap score to type'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => applyDraft(draft + 0.1, true)}
                disabled={draft >= MAX_RATING}
                style={({ pressed }) => [
                  styles.nudgePill,
                  {
                    backgroundColor: theme.colors.surfaceElevated,
                    borderColor: theme.colors.border,
                    opacity: draft >= MAX_RATING ? 0.4 : pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.nudgeText,
                    {
                      color: theme.colors.text,
                      fontFamily: theme.fonts.headingSemiBold,
                    },
                  ]}
                >
                  +0.1
                </Text>
              </Pressable>
            </View>

            {/* Bottom Actions */}
            <View style={styles.footerRow}>
              <Pressable
                onPress={handleClearOrSkip}
                hitSlop={10}
                style={styles.ghostBtn}
              >
                <Text
                  style={[
                    styles.ghostBtnText,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.headingSemiBold,
                    },
                  ]}
                >
                  {showSkipLabel ? 'Not now' : 'Clear'}
                </Text>
              </Pressable>

              <Pressable
                onPress={handleSave}
                style={({ pressed }) => [
                  styles.saveBtn,
                  {
                    backgroundColor: theme.colors.primary,
                    opacity: pressed ? 0.88 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.saveBtnText,
                    {
                      color: theme.colors.onPrimary,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  Save Rating
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 34 : 24,
    gap: 18,
  },
  handleWrap: {
    alignItems: 'center',
    paddingBottom: 2,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 99,
  },
  finishBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  finishBannerText: {
    fontSize: 13,
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  posterWrap: {
    width: 42,
    height: 60,
    borderRadius: 9,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  posterImg: {
    width: '100%',
    height: '100%',
  },
  titleCol: {
    flex: 1,
    gap: 3,
  },
  titleText: {
    fontSize: 17,
  },
  metaText: {
    fontSize: 13,
  },
  closeCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroScoreSection: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  heroScoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  heroScoreText: {
    fontSize: 60,
    lineHeight: 66,
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
  },
  heroScoreInput: {
    fontSize: 56,
    lineHeight: 64,
    minWidth: 112,
    textAlign: 'center',
    borderBottomWidth: 2,
    paddingVertical: 0,
    fontVariant: ['tabular-nums'],
  },
  heroScoreMax: {
    fontSize: 20,
  },
  tierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tierPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
  },
  tierDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  tierText: {
    fontSize: 12,
  },
  pencilBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrubberSection: {
    gap: 8,
    paddingTop: 2,
  },
  rulerHitArea: {
    height: 54,
    justifyContent: 'center',
    position: 'relative',
  },
  railBase: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 6,
    borderRadius: 99,
  },
  railFill: {
    position: 'absolute',
    left: 0,
    height: 6,
    borderRadius: 99,
  },
  ticksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 36,
  },
  tick: {
    width: 1.5,
    borderRadius: 99,
  },
  tickMajor: {
    height: 26,
  },
  tickMinor: {
    height: 12,
  },
  needleWrap: {
    position: 'absolute',
    top: 4,
    alignItems: 'center',
    marginLeft: -6,
    width: 12,
  },
  needleBar: {
    width: 3.5,
    height: 34,
    borderRadius: 99,
    shadowOpacity: 0.7,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 4,
  },
  needleDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 3,
  },
  scaleLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  scaleLabel: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  fineTuneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  nudgePill: {
    minWidth: 66,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nudgeText: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  tapHint: {
    fontSize: 12,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 4,
  },
  ghostBtn: {
    paddingHorizontal: 14,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostBtnText: {
    fontSize: 14,
  },
  saveBtn: {
    flex: 1,
    height: 50,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 15,
  },
});
