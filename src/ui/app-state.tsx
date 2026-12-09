// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { translator } from '../i18n/messages';
import type { Translate } from '../i18n/messages';
import { defaultSettings, loadSettings, saveSettings } from '../storage/settings';
import type { Settings } from '../storage/settings';

interface AppState {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  t: Translate;
  ready: boolean;
}

const Context = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [ready, setReady] = useState(false);
  // Choices made before the stored settings have been read: they win over the stored ones.
  const pending = useRef<Partial<Settings>>({});
  const loaded = useRef(false);

  // The app is shown at once with the defaults: reading the local database never blocks the screen.
  useEffect(() => {
    let cancelled = false;
    void loadSettings().then((stored) => {
      if (cancelled) return;
      const merged = { ...stored, ...pending.current };
      loaded.current = true;
      setSettings(merged);
      setReady(true);
      if (Object.keys(pending.current).length > 0) void saveSettings(merged);
    });
    return () => { cancelled = true; };
  }, []);

  // Accessibility choices are written as data attributes of the root, as the CSS reads them.
  useEffect(() => {
    const root = document.documentElement;
    root.lang = settings.language;
    root.dataset.theme = settings.theme;
    root.dataset.text = settings.textSize;
    root.dataset.still = settings.still ? 'true' : 'false';
  }, [settings.language, settings.theme, settings.textSize, settings.still]);

  // True once the stored settings have been read (tests and assistive tools can wait for it).
  useEffect(() => { document.documentElement.dataset.ready = ready ? 'true' : 'false'; }, [ready]);

  const update = useCallback((patch: Partial<Settings>) => {
    if (!loaded.current) pending.current = { ...pending.current, ...patch };
    setSettings((current) => {
      const next = { ...current, ...patch };
      if (loaded.current) void saveSettings(next);
      return next;
    });
  }, []);

  const t = useMemo(() => translator(settings.language), [settings.language]);
  const value = useMemo(() => ({ settings, update, t, ready }), [settings, update, t, ready]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useApp(): AppState {
  const value = useContext(Context);
  if (!value) throw new Error('useApp must be used inside AppStateProvider');
  return value;
}
