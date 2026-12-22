// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { infer, newProfile, personalWeights, type CoachProfile, type DecisionRecord, type InferredPrefs, type PersonalWeights } from '../core/coach/coach';
import { loadCoach, saveActive, saveHistory, saveProfiles } from '../storage/coach';
import { useApp } from './app-state';

interface CoachState {
  loaded: boolean;
  profiles: CoachProfile[];
  profile: CoachProfile;
  history: DecisionRecord[];
  /** Decisions of the active profile, newest first. */
  mine: DecisionRecord[];
  inferred: InferredPrefs;
  personal: PersonalWeights | null;
  setActive: (id: string) => void;
  addProfile: (name: string) => void;
  patchProfile: (patch: Partial<CoachProfile>) => void;
  removeProfile: () => void;
  addDecision: (d: DecisionRecord) => void;
  /** Several choices at once (the sets of today's match), in one write. */
  addDecisions: (ds: DecisionRecord[]) => void;
  patchDecision: (id: string, patch: Partial<DecisionRecord>) => void;
  removeDecision: (id: string) => void;
  clearHistory: () => void;
  resetLearning: () => void;
}

const Context = createContext<CoachState | null>(null);
const newId = (): string => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
export const makeId = newId;

/** Memory first, then the device (same approach as the roster): the screen never waits for the database. */
export function CoachProvider({ children }: { children: ReactNode }) {
  const { t } = useApp();
  const [profiles, setProfiles] = useState<CoachProfile[]>([]);
  const [history, setHistory] = useState<DecisionRecord[]>([]);
  const [active, setActiveId] = useState('');
  const [loaded, setLoaded] = useState(false);
  const touched = useRef(false);
  const defaultName = useRef(t('coach.defaultName'));
  defaultName.current = t('coach.defaultName');

  useEffect(() => {
    let cancelled = false;
    void loadCoach().then((d) => {
      if (cancelled) return;
      if (!touched.current) { setProfiles(d.profiles); setHistory(d.history); setActiveId(d.active); }
      setLoaded(true);
    });
    return () => { cancelled = true; };
  }, []);

  // At least one profile always exists, created on the first use.
  const profileList = profiles.length ? profiles : [newProfile('default', defaultName.current)];
  const profile = profileList.find((p) => p.id === active) ?? profileList[0]!;

  const commitProfiles = useCallback((next: CoachProfile[]) => { touched.current = true; setProfiles(next); void saveProfiles(next); }, []);
  const commitHistory = useCallback((next: DecisionRecord[]) => { touched.current = true; setHistory(next); void saveHistory(next); }, []);
  const withDefault = useCallback((list: CoachProfile[]): CoachProfile[] => (list.length ? list : [newProfile('default', defaultName.current)]), []);

  const setActive = useCallback((id: string) => { touched.current = true; setActiveId(id); void saveActive(id); }, []);
  const addProfile = useCallback((name: string) => {
    const p = newProfile(newId(), name.trim() || defaultName.current);
    commitProfiles([...withDefault(profiles), p]); setActive(p.id);
  }, [profiles, commitProfiles, setActive, withDefault]);
  const patchProfile = useCallback((patch: Partial<CoachProfile>) => {
    commitProfiles(withDefault(profiles).map((p) => (p.id === profile.id ? { ...p, ...patch, id: p.id } : p)));
  }, [profiles, profile.id, commitProfiles, withDefault]);
  const removeProfile = useCallback(() => {
    const rest = withDefault(profiles).filter((p) => p.id !== profile.id);
    commitProfiles(rest); commitHistory(history.filter((h) => h.profileId !== profile.id));
    setActive(rest[0]?.id ?? '');
  }, [profiles, profile.id, history, commitProfiles, commitHistory, setActive, withDefault]);

  const addDecisions = useCallback((ds: DecisionRecord[]) => {
    // The default profile is written the first time something is attached to it.
    if (ds.some((d) => !profiles.some((p) => p.id === d.profileId))) commitProfiles([...profiles, profile]);
    commitHistory([...history, ...ds]);
  }, [profiles, profile, history, commitProfiles, commitHistory]);
  const addDecision = useCallback((d: DecisionRecord) => addDecisions([d]), [addDecisions]);
  const patchDecision = useCallback((id: string, patch: Partial<DecisionRecord>) => commitHistory(history.map((h) => (h.id === id ? { ...h, ...patch, id: h.id } : h))), [history, commitHistory]);
  const removeDecision = useCallback((id: string) => commitHistory(history.filter((h) => h.id !== id)), [history, commitHistory]);
  const clearHistory = useCallback(() => commitHistory(history.filter((h) => h.profileId !== profile.id)), [history, profile.id, commitHistory]);
  const resetLearning = useCallback(() => patchProfile({ learningFrom: new Date().toISOString(), overrides: {} }), [patchProfile]);

  const mine = useMemo(() => history.filter((h) => h.profileId === profile.id).sort((a, b) => (a.date < b.date ? 1 : -1)), [history, profile.id]);
  const inferred = useMemo(() => infer(history, profile), [history, profile]);
  const personal = useMemo(() => personalWeights(profile, inferred), [profile, inferred]);

  const value: CoachState = { loaded, profiles: profileList, profile, history, mine, inferred, personal, setActive, addProfile, patchProfile, removeProfile, addDecision, addDecisions, patchDecision, removeDecision, clearHistory, resetLearning };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useCoach(): CoachState {
  const c = useContext(Context);
  if (!c) throw new Error('useCoach outside CoachProvider');
  return c;
}
