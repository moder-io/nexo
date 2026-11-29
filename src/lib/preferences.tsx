import * as SecureStore from 'expo-secure-store';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, PlatformColor, useColorScheme, type ColorValue } from 'react-native';

export const accents = {
  lime: { label: 'Lima', light: '#405900', dark: '#D9FC76' },
  ocean: { label: 'Azul', light: '#005686', dark: '#99CCFA' },
  violet: { label: 'Violeta', light: '#633C9A', dark: '#D6BCFF' },
  coral: { label: 'Coral', light: '#922E23', dark: '#FFB4A8' },
};

type Preferences = {
  theme: 'light' | 'dark' | 'system';
  accent: keyof typeof accents | 'material';
  compact: boolean;
  tabLabels: boolean;
  dashboardSummary: boolean;
  terminalFontSize: 13 | 16 | 19;
  terminalAutoScroll: boolean;
  foldersFirst: boolean;
};

export const defaults: Preferences = {
  theme: 'dark', accent: 'lime', compact: false, tabLabels: true, dashboardSummary: true,
  terminalFontSize: 13, terminalAutoScroll: true, foldersFirst: true,
};

export const supportsMaterial = Platform.OS === 'android' && Number(Platform.Version) >= 31;
const storageKey = 'nexo.preferences.v1';

function sanitize(value: Partial<Preferences> | null): Preferences {
  const { theme, accent, compact, tabLabels, dashboardSummary, terminalFontSize, terminalAutoScroll, foldersFirst } = value ?? {};
  return {
    theme: theme === 'light' || theme === 'system' ? theme : defaults.theme,
    accent: accent === 'material' || accent === 'ocean' || accent === 'violet' || accent === 'coral' ? accent : defaults.accent,
    compact: typeof compact === 'boolean' ? compact : defaults.compact,
    tabLabels: typeof tabLabels === 'boolean' ? tabLabels : defaults.tabLabels,
    terminalFontSize: terminalFontSize === 16 || terminalFontSize === 19 ? terminalFontSize : defaults.terminalFontSize,
    terminalAutoScroll: typeof terminalAutoScroll === 'boolean' ? terminalAutoScroll : defaults.terminalAutoScroll,
    foldersFirst: typeof foldersFirst === 'boolean' ? foldersFirst : defaults.foldersFirst,
    dashboardSummary: typeof dashboardSummary === 'boolean' ? dashboardSummary : defaults.dashboardSummary,
  };
}

export type Palette = Record<'bg' | 'panel' | 'line' | 'white' | 'dim' | 'lime' | 'dark' | 'bad' | 'tile', ColorValue>;

function palette(dark: boolean, accent: Preferences['accent']): Palette {
  const fallback = accents[accent === 'material' ? 'lime' : accent];
  const colors: Palette = dark ? {
    bg: '#101310', panel: '#1B201B', line: '#354036', white: '#F4F7F0',
    dim: '#A8B0A0', lime: fallback.dark, dark: '#101310', bad: '#FFAA98', tile: '#2C3228',
  } : {
    bg: '#F5F7F1', panel: '#FFFFFF', line: '#C7CEC1', white: '#192018',
    dim: '#4B5649', lime: fallback.light, dark: '#FFFFFF', bad: '#A53526', tile: '#E6ECE1',
  };
  if (accent !== 'material' || !supportsMaterial) return colors;

  const androidColor = (family: string, tone: number) => PlatformColor('@android:color/system_' + family + '_' + tone);
  return {
    ...colors,
    bg: androidColor('neutral1', dark ? 1000 : 10),
    panel: androidColor('neutral1', dark ? 900 : 0),
    line: androidColor('neutral2', dark ? 700 : 200),
    white: androidColor('neutral1', dark ? 50 : 900),
    dim: androidColor('neutral2', dark ? 200 : 700),
    lime: androidColor('accent1', dark ? 200 : 700),
    dark: androidColor('accent1', dark ? 900 : 0),
    tile: androidColor('neutral2', dark ? 800 : 100),
  };
}

type Settings = {
  prefs: Preferences;
  ready: boolean;
  error: string;
  update: (patch: Partial<Preferences>) => void;
  colors: Palette;
  dark: boolean;
};

const Context = createContext<Settings | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState(defaults);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const current = useRef(defaults);
  const queue = useRef(Promise.resolve());
  const scheme = useColorScheme();
  const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && scheme !== 'light');
  const colors = useMemo(() => palette(dark, prefs.accent), [dark, prefs.accent]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const stored = Platform.OS === 'web'
          ? globalThis.localStorage.getItem(storageKey)
          : await SecureStore.getItemAsync(storageKey);
        if (stored && active) {
          current.current = sanitize(JSON.parse(stored));
          setPrefs(current.current);
        }
      } catch {
        if (active) setError('No se pudieron cargar las preferencias.');
      } finally {
        if (active) setReady(true);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  function update(patch: Partial<Preferences>) {
    if (!ready) return;
    const next = { ...current.current, ...patch };
    current.current = next;
    setPrefs(next);
    queue.current = queue.current.then(async () => {
      try {
        const data = JSON.stringify(next);
        if (Platform.OS === 'web') globalThis.localStorage.setItem(storageKey, data);
        else await SecureStore.setItemAsync(storageKey, data);
        if (current.current === next) setError('');
      } catch {
        if (current.current === next) setError('No se pudieron guardar las preferencias. Vuelve a intentarlo.');
      }
    });
  }

  return <Context.Provider value={{ prefs, ready, error, update, colors, dark }}>{children}</Context.Provider>;
}

export function usePreferences() {
  const settings = useContext(Context);
  if (!settings) throw new Error('PreferencesProvider is required');
  return settings;
}
