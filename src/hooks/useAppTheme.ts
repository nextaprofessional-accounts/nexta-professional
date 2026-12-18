import { useCallback, useEffect, useState } from 'react';
import {
  AppThemeId,
  AppThemePreset,
  applyThemeToDocument,
  getThemeById,
  persistThemeId,
  readStoredThemeId,
} from '../utils/theme';

export function useAppTheme() {
  const [themeId, setThemeIdState] = useState<AppThemeId>(() =>
    readStoredThemeId(typeof window !== 'undefined' ? window.localStorage : null)
  );

  useEffect(() => {
    applyThemeToDocument(themeId);
  }, [themeId]);

  const setThemeId = useCallback((next: AppThemeId) => {
    const resolved = getThemeById(next).id;
    setThemeIdState(resolved);
    persistThemeId(
      resolved,
      typeof window !== 'undefined' ? window.localStorage : null
    );
    applyThemeToDocument(resolved);
  }, []);

  const theme: AppThemePreset = getThemeById(themeId);

  return {
    themeId,
    theme,
    isDark: theme.mode === 'dark',
    setThemeId,
  };
}
