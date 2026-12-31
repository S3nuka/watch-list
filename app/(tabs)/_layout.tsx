import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/context/ThemeContext';

type TabBarProps = Parameters<
  NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>
>[0];

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

function TabBarIcon({
  routeName,
  focused,
  color,
}: {
  routeName: string;
  focused: boolean;
  color: string;
}) {
  // Matches the exact Stitch stacked play-box Library icon
  if (routeName === 'index') {
    return (
      <MaterialCommunityIcons
        name={focused ? 'play-box-multiple' : 'play-box-multiple-outline'}
        size={21}
        color={color}
      />
    );
  }
  const map: Record<string, { active: IoniconName; inactive: IoniconName }> = {
    rankings: { active: 'trophy', inactive: 'trophy-outline' },
    stats: { active: 'stats-chart', inactive: 'stats-chart-outline' },
    discover: { active: 'compass', inactive: 'compass-outline' },
    settings: { active: 'settings', inactive: 'settings-outline' },
  };
  const icon = map[routeName];
  if (!icon) return null;
  return (
    <Ionicons
      name={focused ? icon.active : icon.inactive}
      size={20}
      color={color}
    />
  );
}

const TAB_LABELS: Record<string, string> = {
  index: 'Library',
  rankings: 'Rankings',
  stats: 'Stats',
  discover: 'Discover',
  settings: 'Settings',
};

function FloatingTabBar({
  state,
  descriptors,
  navigateToTab,
  insets,
}: TabBarProps) {
  const { theme, isDark } = useAppTheme();
  const bottomOffset = Math.max(insets.bottom, 14);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.floatingHost, { bottom: bottomOffset }]}
    >
      <View
        style={[
          styles.capsule,
          {
            backgroundColor: isDark ? '#1A161F' : '#FFFFFF',
            borderColor: theme.colors.borderStrong,
            shadowColor: '#000',
          },
        ]}
      >
        {state.routes.map((route, index) => {
          const label = TAB_LABELS[route.name];
          if (!label) return null;

          const isFocused = state.index === index;
          const descriptor = descriptors[route.key];
          const color = isFocused
            ? theme.colors.onPrimary
            : theme.colors.textMuted;

          const onPress = () => {
            if (Platform.OS !== 'web') {
              Haptics.selectionAsync().catch(() => {});
            }
            if (!isFocused) {
              navigateToTab(route.key);
            }
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={descriptor?.options?.tabBarAccessibilityLabel}
              onPress={onPress}
              style={[
                styles.tabItem,
                isFocused && [
                  styles.tabItemActive,
                  { backgroundColor: theme.colors.primary },
                ],
              ]}
            >
              <TabBarIcon
                routeName={route.name}
                focused={isFocused}
                color={color}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.tabLabel,
                  {
                    color,
                    fontFamily: isFocused
                      ? theme.fonts.headingBold
                      : theme.fonts.headingMedium,
                  },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabLayout() {
  const { theme } = useAppTheme();

  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: theme.colors.canvas },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Library' }} />
      <Tabs.Screen name="rankings" options={{ title: 'Rankings' }} />
      <Tabs.Screen name="stats" options={{ title: 'Stats' }} />
      <Tabs.Screen name="discover" options={{ title: 'Discover' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  floatingHost: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  capsule: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 440,
    padding: 5,
    borderRadius: 28,
    borderWidth: 1,
    gap: 2,
    elevation: 12,
    shadowOpacity: 0.34,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  tabItem: {
    flex: 1,
    height: 54,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabItemActive: {
    elevation: 4,
  },
  tabLabel: {
    fontSize: 10,
  },
});
