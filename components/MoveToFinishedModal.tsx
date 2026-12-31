import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLibrary } from '@/context/LibraryContext';
import { useAppTheme } from '@/context/ThemeContext';

export function MoveToFinishedModal() {
  const { theme } = useAppTheme();
  const { finishPromptItem, dismissFinishPrompt, confirmMoveToFinished } =
    useLibrary();

  const handleConfirm = async () => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {}
      );
    }
    await confirmMoveToFinished();
  };

  return (
    <Modal
      visible={Boolean(finishPromptItem)}
      transparent
      animationType="fade"
      onRequestClose={dismissFinishPrompt}
    >
      <View
        style={[styles.overlay, { backgroundColor: theme.colors.overlay }]}
      >
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.borderStrong,
            },
          ]}
        >
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: theme.colors.primarySoft },
            ]}
          >
            <Ionicons
              name="checkmark-done-circle"
              size={34}
              color={theme.colors.primary}
            />
          </View>

          <Text
            style={[
              styles.title,
              {
                color: theme.colors.text,
                fontFamily: theme.fonts.headingBold,
              },
            ]}
          >
            All Episodes Watched!
          </Text>

          <Text
            style={[
              styles.body,
              {
                color: theme.colors.textSecondary,
                fontFamily: theme.fonts.body,
              },
            ]}
          >
            You&apos;ve ticked off the final episode of{' '}
            <Text
              style={{
                color: theme.colors.text,
                fontFamily: theme.fonts.headingSemiBold,
              }}
            >
              {finishPromptItem?.title}
            </Text>
            . Move it to your Finished list?
          </Text>

          <View style={styles.btnRow}>
            <Pressable
              onPress={dismissFinishPrompt}
              style={[
                styles.secondaryBtn,
                {
                  backgroundColor: theme.colors.surfaceElevated,
                  borderColor: theme.colors.borderStrong,
                },
              ]}
            >
              <Text
                style={[
                  styles.secondaryText,
                  {
                    color: theme.colors.textSecondary,
                    fontFamily: theme.fonts.headingSemiBold,
                  },
                ]}
              >
                Keep Watching
              </Text>
            </Pressable>

            <Pressable
              onPress={handleConfirm}
              style={[
                styles.primaryBtn,
                { backgroundColor: theme.colors.primary },
              ]}
            >
              <Text
                style={[
                  styles.primaryText,
                  {
                    color: theme.colors.onPrimary,
                    fontFamily: theme.fonts.headingBold,
                  },
                ]}
              >
                Move to Finished
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 22,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  title: {
    fontSize: 19,
    textAlign: 'center',
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 6,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  secondaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: {
    fontSize: 13,
  },
  primaryBtn: {
    flex: 1.15,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    fontSize: 13,
  },
});
