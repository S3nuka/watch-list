import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useAppTheme } from '@/context/ThemeContext';

interface AnimatedEpisodeCheckProps {
  checked: boolean;
}

export function AnimatedEpisodeCheck({ checked }: AnimatedEpisodeCheckProps) {
  const { theme } = useAppTheme();
  const prevCheckedRef = useRef(checked);

  const circleScale = useRef(new Animated.Value(1)).current;
  const iconScale = useRef(new Animated.Value(checked ? 1 : 0)).current;
  const iconRotate = useRef(new Animated.Value(checked ? 1 : 0)).current;
  const ringScale = useRef(new Animated.Value(0.8)).current;
  const ringOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const wasChecked = prevCheckedRef.current;
    prevCheckedRef.current = checked;

    if (checked && !wasChecked) {
      // Crisp celebratory pop + expanding coral-red ring burst
      circleScale.setValue(0.68);
      iconScale.setValue(0.25);
      iconRotate.setValue(0);
      ringScale.setValue(0.85);
      ringOpacity.setValue(0.75);

      Animated.parallel([
        Animated.spring(circleScale, {
          toValue: 1,
          friction: 4.5,
          tension: 210,
          useNativeDriver: true,
        }),
        Animated.spring(iconScale, {
          toValue: 1,
          friction: 4.2,
          tension: 220,
          useNativeDriver: true,
        }),
        Animated.timing(iconRotate, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.back(1.8)),
          useNativeDriver: true,
        }),
        Animated.timing(ringScale, {
          toValue: 1.95,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(ringOpacity, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();
    } else if (!checked && wasChecked) {
      // Tactile untick bounce
      circleScale.setValue(0.84);
      Animated.parallel([
        Animated.spring(circleScale, {
          toValue: 1,
          friction: 6,
          tension: 180,
          useNativeDriver: true,
        }),
        Animated.timing(iconScale, {
          toValue: 0,
          duration: 130,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      iconScale.setValue(checked ? 1 : 0);
      iconRotate.setValue(checked ? 1 : 0);
    }
  }, [checked, circleScale, iconScale, iconRotate, ringScale, ringOpacity]);

  const spin = iconRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['-28deg', '0deg'],
  });

  return (
    <View style={styles.wrapper}>
      {/* Expanding glow ring burst */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.pulseRing,
          {
            borderColor: theme.colors.primary,
            opacity: ringOpacity,
            transform: [{ scale: ringScale }],
          },
        ]}
      />

      {/* Main check circle */}
      <Animated.View
        style={[
          styles.circle,
          {
            backgroundColor: checked ? theme.colors.primary : 'transparent',
            borderColor: checked
              ? theme.colors.primary
              : theme.colors.borderStrong,
            transform: [{ scale: circleScale }],
          },
        ]}
      >
        <Animated.View
          style={{
            opacity: iconScale,
            transform: [{ scale: iconScale }, { rotate: spin }],
          }}
        >
          <Ionicons
            name="checkmark"
            size={16}
            color={theme.colors.onPrimary}
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
  },
  circle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
