import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemeMode =
  | 'yellowish'
  | 'pure-white'
  | 'bluish'
  | 'pinkish'
  | 'redish'
  | 'dark-greenish'
  | 'light-greenish'
  | 'blakish'
  | 'orangish';

export interface ThemeOption {
  id: ThemeMode;
  label: string;
  bgSwatch: string;
  accentSwatch: string;
  borderSwatch: string;
  isDark: boolean;
}

export const THEME_OPTIONS: ThemeOption[] = [
  { id: 'yellowish', label: 'Yellowish', bgSwatch: '#FCF6C4', accentSwatch: '#7D6600', borderSwatch: '#D1C56E', isDark: false },
  { id: 'pure-white', label: 'Pure White', bgSwatch: '#FFFFFF', accentSwatch: '#1A1A1A', borderSwatch: '#CFCFCF', isDark: false },
  { id: 'bluish', label: 'Bluish', bgSwatch: '#EAF2FC', accentSwatch: '#1D4ED8', borderSwatch: '#92B5DF', isDark: false },
  { id: 'pinkish', label: 'Pinkish', bgSwatch: '#FCEBF2', accentSwatch: '#BE185D', borderSwatch: '#D98FAF', isDark: false },
  { id: 'redish', label: 'Redish', bgSwatch: '#FCECEB', accentSwatch: '#B91C1C', borderSwatch: '#D78B85', isDark: false },
  { id: 'dark-greenish', label: 'Dark Greenish', bgSwatch: '#0B1A14', accentSwatch: '#34D399', borderSwatch: '#356653', isDark: true },
  { id: 'light-greenish', label: 'Light Greenish', bgSwatch: '#EAF7EE', accentSwatch: '#15803D', borderSwatch: '#81BE93', isDark: false },
  { id: 'blakish', label: 'Blakish', bgSwatch: '#0B0B0C', accentSwatch: '#F5F5F7', borderSwatch: '#3F3F48', isDark: true },
  { id: 'orangish', label: 'Orangish', bgSwatch: '#FFF0E0', accentSwatch: '#C2410C', borderSwatch: '#DF9C5B', isDark: false },
];

const DARK_THEMES = new Set<ThemeMode>(THEME_OPTIONS.filter((t) => t.isDark).map((t) => t.id));
const VALID_THEMES = new Set<ThemeMode>(THEME_OPTIONS.map((t) => t.id));

interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function normalizeSavedTheme(raw: string | null): ThemeMode {
  if (raw === 'dark') return 'blakish';
  if (raw === 'light') return 'yellowish';
  if (raw && VALID_THEMES.has(raw as ThemeMode)) return raw as ThemeMode;
  return 'yellowish';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      return normalizeSavedTheme(localStorage.getItem('inkpress_theme'));
    } catch {
      return 'yellowish';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    if (DARK_THEMES.has(theme)) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('inkpress_theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const setTheme = (mode: ThemeMode) => {
    if (VALID_THEMES.has(mode)) setThemeState(mode);
  };

  const toggleTheme = () => {
    setThemeState((prev) => (DARK_THEMES.has(prev) ? 'yellowish' : 'blakish'));
  };

  return (
    <ThemeContext.Provider value={{ theme, isDark: DARK_THEMES.has(theme), setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
