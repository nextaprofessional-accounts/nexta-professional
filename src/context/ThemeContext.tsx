import { createContext, ReactNode, useContext } from 'react';
import { useAppTheme } from '../hooks/useAppTheme';
import { AppThemeId, AppThemePreset, getThemeById, DEFAULT_THEME_ID } from '../utils/theme';

interface ThemeContextValue {
  themeId: AppThemeId;
  theme: AppThemePreset;
  isDark: boolean;
  setThemeId: (next: AppThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeId: DEFAULT_THEME_ID,
  theme: getThemeById(DEFAULT_THEME_ID),
  isDark: false,
  setThemeId: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const value = useAppTheme();
  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
