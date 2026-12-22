// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { PRUDENCE_K } from '../core/stats/profile';
import { defaultWeightSettings, loadWeights, saveWeights, type WeightSettings } from '../storage/weights';

/** The weights set in Informazioni, shared by every view that ranks starts or reads the data. */
interface WeightsShared extends WeightSettings {
  /** The shrinkage k of the chosen prudence. */
  k: number;
  change: (next: WeightSettings) => void;
}

const Context = createContext<WeightsShared | null>(null);

export function WeightsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<WeightSettings>(defaultWeightSettings());
  const touched = useRef(false);
  useEffect(() => {
    let cancelled = false;
    void loadWeights().then((w) => { if (!cancelled && !touched.current) setState(w); });
    return () => { cancelled = true; };
  }, []);
  const change = useCallback((next: WeightSettings) => { touched.current = true; setState(next); void saveWeights(next).catch(() => {}); }, []);
  const value = useMemo(() => ({ ...state, k: PRUDENCE_K[state.prudence], change }), [state, change]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

const fallback: WeightsShared = { ...defaultWeightSettings(), k: PRUDENCE_K.medium, change: () => {} };

/** Outside the provider (isolated tests) the defaults apply. */
export const useWeights = (): WeightsShared => useContext(Context) ?? fallback;
