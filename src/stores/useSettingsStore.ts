import { create } from 'zustand';
import { getPreference, setPreference } from '../services/storage/indexedDbStorage';
import { DEFAULT_SETTINGS, type EditorSettings } from '../types/settings';

const SETTINGS_PREF_KEY = 'editor_settings';

interface SettingsState {
  settings: EditorSettings;
  hydrated: boolean;
  hydrateSettings: () => Promise<void>;
  updateSettings: (patch: Partial<EditorSettings>) => void;
  resetSettings: () => void;
}

function applyThemeClass(theme: EditorSettings['theme']): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'light') {
    root.classList.remove('dark');
    root.classList.add('light');
  } else {
    root.classList.remove('light');
    root.classList.add('dark');
  }
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  hydrated: false,

  hydrateSettings: async () => {
    const saved = await getPreference<Partial<EditorSettings>>(SETTINGS_PREF_KEY);
    const merged: EditorSettings = {
      ...DEFAULT_SETTINGS,
      ...(saved ?? {}),
      fontSize: clampNumber(saved?.fontSize ?? DEFAULT_SETTINGS.fontSize, 10, 26),
      panelSplitPercent: clampNumber(
        saved?.panelSplitPercent ?? DEFAULT_SETTINGS.panelSplitPercent,
        20,
        80,
      ),
      explorerWidth: clampNumber(
        saved?.explorerWidth ?? DEFAULT_SETTINGS.explorerWidth,
        160,
        420,
      ),
    };
    applyThemeClass(merged.theme);
    set({ settings: merged, hydrated: true });
  },

  updateSettings: (patch) => {
    const next: EditorSettings = {
      ...get().settings,
      ...patch,
    };
    if (patch.fontSize !== undefined) {
      next.fontSize = clampNumber(patch.fontSize, 10, 26);
    }
    if (patch.panelSplitPercent !== undefined) {
      next.panelSplitPercent = clampNumber(patch.panelSplitPercent, 20, 80);
    }
    if (patch.explorerWidth !== undefined) {
      next.explorerWidth = clampNumber(patch.explorerWidth, 160, 420);
    }
    applyThemeClass(next.theme);
    set({ settings: next });
    void setPreference(SETTINGS_PREF_KEY, next);
  },

  resetSettings: () => {
    applyThemeClass(DEFAULT_SETTINGS.theme);
    set({ settings: DEFAULT_SETTINGS });
    void setPreference(SETTINGS_PREF_KEY, DEFAULT_SETTINGS);
  },
}));

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}
