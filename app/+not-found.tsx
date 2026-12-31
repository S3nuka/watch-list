import { Link, Stack } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/context/ThemeContext';

export default function NotFoundScreen() {
  const { theme } = useAppTheme();

  return (
    <>
      <Stack.Screen options={{ title: 'Oops!' }} />
      <View
        style={[styles.container, { backgroundColor: theme.colors.canvas }]}
      >
        <Text
          style={[
            styles.title,
            { color: theme.colors.text, fontFamily: theme.fonts.headingBold },
          ]}
        >
          This screen doesn&apos;t exist.
        </Text>

        <Link href="/" style={styles.link}>
          <Text
            style={[
              styles.linkText,
              {
                color: theme.colors.primary,
                fontFamily: theme.fonts.headingSemiBold,
              },
            ]}
          >
            Go back to Watch List
          </Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  title: {
    fontSize: 20,
  },
  link: {
    marginTop: 15,
    paddingVertical: 15,
  },
  linkText: {
    fontSize: 15,
  },
});
