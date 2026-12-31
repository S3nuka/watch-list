export type ThemeMode = 'dark' | 'light';

export interface AppTheme {
  mode: ThemeMode;
  colors: {
    canvas: string;
    surface: string;
    surfaceElevated: string;
    surfaceSubtle: string;
    primary: string;
    primarySoft: string;
    onPrimary: string;
    text: string;
    textSecondary: string;
    textMuted: string;
    border: string;
    borderStrong: string;
    badgeMovieBg: string;
    badgeMovieText: string;
    badgeTvBg: string;
    badgeTvText: string;
    success: string;
    danger: string;
    tabBarBg: string;
    overlay: string;
  };
  fonts: {
    headingBold: string;
    headingSemiBold: string;
    headingMedium: string;
    body: string;
    bodyMedium: string;
    bodySemiBold: string;
  };
  radii: {
    sm: number;
    md: number;
    lg: number;
    xl: number;
    pill: number;
  };
}

const sharedFonts = {
  headingBold: 'PlusJakartaSans_700Bold',
  headingSemiBold: 'PlusJakartaSans_600SemiBold',
  headingMedium: 'PlusJakartaSans_500Medium',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemiBold: 'Inter_600SemiBold',
};

const sharedRadii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
};

export const DARK_THEME: AppTheme = {
  mode: 'dark',
  colors: {
    canvas: '#0E0D10',
    surface: '#18151B',
    surfaceElevated: '#231E27',
    surfaceSubtle: '#141217',
    primary: '#F2545B',
    primarySoft: 'rgba(242, 84, 91, 0.16)',
    onPrimary: '#FFFFFF',
    text: '#FAF8F9',
    textSecondary: '#D4CCD0',
    textMuted: '#998E94',
    border: 'rgba(255, 235, 238, 0.08)',
    borderStrong: 'rgba(255, 235, 238, 0.16)',
    badgeMovieBg: 'rgba(14, 13, 16, 0.84)',
    badgeMovieText: '#FAF8F9',
    badgeTvBg: '#F2545B',
    badgeTvText: '#FFFFFF',
    success: '#22C55E',
    danger: '#FF6B72',
    tabBarBg: '#121015',
    overlay: 'rgba(8, 7, 10, 0.78)',
  },
  fonts: sharedFonts,
  radii: sharedRadii,
};

export const LIGHT_THEME: AppTheme = {
  mode: 'light',
  colors: {
    canvas: '#FAF7F7',
    surface: '#FFFFFF',
    surfaceElevated: '#F4ECEC',
    surfaceSubtle: '#F5EFEF',
    primary: '#DF3B44',
    primarySoft: 'rgba(223, 59, 68, 0.13)',
    onPrimary: '#FFFFFF',
    text: '#161215',
    textSecondary: '#443A3F',
    textMuted: '#786B71',
    border: 'rgba(22, 18, 21, 0.08)',
    borderStrong: 'rgba(22, 18, 21, 0.16)',
    badgeMovieBg: 'rgba(22, 18, 21, 0.84)',
    badgeMovieText: '#FFFFFF',
    badgeTvBg: '#DF3B44',
    badgeTvText: '#FFFFFF',
    success: '#16A34A',
    danger: '#DC2626',
    tabBarBg: '#FFFFFF',
    overlay: 'rgba(22, 18, 21, 0.52)',
  },
  fonts: sharedFonts,
  radii: sharedRadii,
};
