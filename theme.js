/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * theme.js — Central design-token module for SquareBrowser.
 *
 * Single source of truth for colors, spacing, radii, typography, shadows,
 * animation durations and iOS sheet constants. Every screen/component should
 * derive its palette from `getTheme(isDarkMode)` instead of hardcoding hex
 * values, so light/dark never drift out of sync and future accent
 * customization is a one-file change.
 *
 * COLOR: the accent comes from the app icon: its navy in light mode, its teal in dark mode.
 * Neutrals follow the platform greys. Every text color is at least 4.5:1 on `surface` and
 * `groupedBackground` (npm run check:theme), so don't use translucent greys for text.
 *
 * Dependency-free: plain JS objects with RN-compatible values only. No new
 * dependencies, no reanimated, no gesture-handler, no expo-blur.
 */

const palettes = {
  light: {
    // Surfaces (lowest to highest elevation).
    groupedBackground: '#F2F2F7', // screen base
    background: '#F2F2F7',
    surface: '#FFFFFF',           // cards, sheets, bars
    surfaceAlt: '#EBEBF2',        // chips, search fields, wells
    surfaceRaised: '#FFFFFF',
    headerBackground: '#F2F2F7',
    tabBarBackground: '#F2F2F7',
    // Text.
    text: '#111114',
    textSecondary: '#55555C',
    textTertiary: '#66666E',      // times, placeholders, chevrons
    textOnPrimary: '#FFFFFF',     // on accent fills
    // Accent (icon navy).
    accent: '#0D47A1',
    accentSoft: '#DFE8F6',
    // Semantic, dark enough to be read as text.
    success: '#1B7A3A',
    warning: '#9A4B00',
    danger: '#C5221B',
    dangerSoft: '#FBE4E2',
    border: '#C9C9D0',
    separator: '#DCDCE2',
    borderStrong: '#A5A5AE',
    scrim: 'rgba(0,0,0,0.45)',
    overlay: 'rgba(0,0,0,0.45)',
    overlayLight: 'rgba(0,0,0,0.2)',
    bookmark: '#9A4B00',
  },
  dark: {
    groupedBackground: '#000000',
    background: '#000000',
    surface: '#1C1C1E',
    surfaceAlt: '#2C2C2E',
    surfaceRaised: '#2C2C2E',
    headerBackground: '#000000',
    tabBarBackground: '#000000',
    text: '#F5F5F7',
    textSecondary: '#B4B4BC',
    textTertiary: '#A0A0A9',
    textOnPrimary: '#00262B',
    // Accent (icon teal).
    accent: '#4DD0E1',
    accentSoft: '#12393F',
    success: '#4CD07D',
    warning: '#FFB04D',
    danger: '#FF8078',
    dangerSoft: '#4A1F1C',
    border: '#48484D',
    separator: '#38383C',
    borderStrong: '#66666E',
    scrim: 'rgba(0,0,0,0.6)',
    overlay: 'rgba(0,0,0,0.6)',
    overlayLight: 'rgba(0,0,0,0.25)',
    bookmark: '#FFB04D',
  },
};

const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

const borderRadius = {
  sm: 8,
  md: 12,   // grouped cards / dialogs
  lg: 16,
  xl: 20,
  pill: 999,
};

// SF-style typography scale (iOS HIG).
const typography = {
  fontSizes: {
    caption: 12,     // Caption
    footnote: 15,    // Footnote
    body: 17,        // Body
    headline: 17,    // Headline (semibold)
    title3: 20,      // Title 3
    title2: 22,      // Title 2
    title1: 28,      // Title 1
    largeTitle: 34,  // Large Title
  },
  fontWeights: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },
  letterSpacing: {
    largeTitle: -0.4, // -0.4 on large titles per HIG
    title: -0.2,
  },
};

const shadows = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
  },
};

// iOS-like animation durations. Keep under 300ms, subtle, transform-only.
const animation = {
  fast: 120,
  normal: 200,
  slow: 300,
  // Spring config for sheets / press feedback (friction/tension ~ 8/100).
  spring: {
    friction: 8,
    tension: 100,
    useNativeDriver: true,
  },
  pressScale: 0.97,   // pressed scale for Pressable style functions
  pressOpacity: 0.6,  // pressed opacity for Pressable style functions
};

// iOS sheet constants (grab handle 36x5, radius 10).
const iosSheet = {
  grabHandleWidth: 36,
  grabHandleHeight: 5,
  grabHandleRadius: 2.5,
  sheetRadius: 16,
  maxHeightRatio: 0.85, // cap sheet height at 85% of screen
};

// Minimum touch target: 48dp per Material (Apple asks for 44pt).
const touchTarget = {
  min: 48,
  minIcon: 48,
  minRow: 48,
};

// Popups and warnings use the website's palette (landing/assets/site.css): cream and forest,
// green for the safe choice, red for the risky one.
const dialogs = {
  light: {
    page: '#F0E8DA', card: '#FAF6EE', line: '#CDC3B1', text: '#181F16', textSoft: '#4A5746',
    go: '#2D5A3D', onGo: '#FAF6EE', goSoft: '#DCE8DA', onGoSoft: '#1F4A2E',
    danger: '#B3261E', onDanger: '#FFFFFF', dangerSoft: '#F7DDD6', onDangerSoft: '#8F1D16',
  },
  dark: {
    page: '#0E1B12', card: '#1B2D20', line: '#31463A', text: '#E8EFE3', textSoft: '#A9B9A8',
    go: '#8FD0A0', onGo: '#0E1B12', goSoft: '#2A4532', onGoSoft: '#C9E8CF',
    danger: '#FF9A8C', onDanger: '#3A0B07', dangerSoft: '#4A2420', onDangerSoft: '#FFB9AE',
  },
};

// The serif of quotes and dialog headings (Android's built-in one).
export const DISPLAY_FONT = 'serif';

export const getTheme = (isDarkMode) => {
  const mode = isDarkMode ? 'dark' : 'light';
  return {
    mode,
    isDarkMode,
    colors: palettes[mode],
    dialog: dialogs[mode],
    spacing,
    borderRadius,
    typography,
    shadows,
    animation,
    iosSheet,
    touchTarget,
  };
};

export default getTheme;