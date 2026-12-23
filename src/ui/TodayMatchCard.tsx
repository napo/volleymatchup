// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useMemo, useState } from 'react';
import { type MatchupStart, phaseSequence } from '../core/clash/phases';
import { decisionsOf, firstPhaseOf, isFinishedScore, isOver, isTieBreak, newTodayMatch, nextFirstServe, nextSetNumber, setsWon, sufferedRotations, targetOf, type SetPlan, type TodayMatch, withPlan, withSet, withoutLastSet } from '../core/match/today';
import { ROTATION_INDEXES, setterPositionOfRotation, type RotationIndex } from '../core/rotation/types';
import { estimateStarts } from '../core/stats/profile';
import { loadToday, saveToday } from '../storage/today';
import { useApp } from './app-state';
import { makeId, useCoach } from './coach-state';
import { useRoster } from './roster-state';
import { Switch } from './Switch';
import type { DataEdges } from './use-data-edges';
import { UncertaintyNote } from './UncertaintyNote';

interface Props {
  /** The start on the wheel now: the set just played is read from it. */
  start: MatchupStart;
  onStart: (start: MatchupStart) => void;
  data: DataEdges;
  /** The match and how to store it (`useTodayMatch`): the button that opens the card, next to the wheel, shares it. */
  today: TodayState;
}

const todayIso = (): string => new Date().toISOString().slice(0, 10);
const newId = (): string => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `m${Date.now()}`);
const pctOf = (x: number): string => (x > 0.99 ? '>99' : x < 0.01 ? '<1' : String(Math.round(x * 100)));

/** A score with two big buttons: no typing on the bench. */
function Score({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const { t } = useApp();
  return (
    <div className="today-score" role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" onClick={() => onChange(Math.max(0, value - 1))} aria-label={t('today.minus', { team: label })}>{'−'}</button>
      <output aria-live="polite">{value}</output>
      <button type="button" onClick={() => onChange(value + 1)} aria-label={t('today.plus', { team: label })}>+</button>
    </div>
  );
}

export interface TodayState {
  match: TodayMatch | null;
  loaded: boolean;
  store: (m: TodayMatch | null) => void;
  /** Starts today's match with the two teams picked now, unless there is one already. */
  begin: () => void;
}

/** Today's match as it is stored on the device. Until a set is saved it follows the teams picked: started with no team, it takes their names when they are chosen. */
export function useTodayMatch(): TodayState {
  const { t } = useApp();
  const roster = useRoster();
  const [match, setMatch] = useState<TodayMatch | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { void loadToday().then((m) => { setMatch(m); setLoaded(true); }); }, []);
  const store = (m: TodayMatch | null) => { setMatch(m); void saveToday(m); };
  const ownTeam = roster.teams.find((x) => x.id === roster.pick.ownTeamId);
  const oppTeam = roster.teams.find((x) => x.id === roster.pick.oppTeamId);
  const sides = { ownTeamId: ownTeam?.id ?? '', ownName: ownTeam?.name ?? t('courtOwnName'), oppTeamId: oppTeam?.id ?? '', oppName: oppTeam?.name ?? t('courtOppName') };
  const stale = roster.loaded && !!match && match.sets.length === 0 && !match.closed && (match.ownTeamId !== sides.ownTeamId || match.oppTeamId !== sides.oppTeamId || match.ownName !== sides.ownName || match.oppName !== sides.oppName);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the names are written again only when they differ from the teams picked
  useEffect(() => { if (stale && match) { const next = { ...match, ...sides }; setMatch(next); void saveToday(next); } }, [stale, sides.ownTeamId, sides.oppTeamId, sides.ownName, sides.oppName]);
  const create = () => store(newTodayMatch(newId(), todayIso(), { id: sides.ownTeamId, name: sides.ownName }, { id: sides.oppTeamId, name: sides.oppName }));
  // Asked before the stored match was read: it starts as soon as it is known that there is none.
  const [asked, setAsked] = useState(false);
  const begin = () => { if (!loaded) setAsked(true); else if (!match) create(); };
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once, when the stored match has been read
  useEffect(() => { if (loaded && asked) { setAsked(false); if (!match) create(); } }, [loaded, asked]);
  return { match, loaded, store, begin };
}

/**
 * Today's match, for the minutes between sets: close the set just played in a few taps, then prepare the next one. What the coach
 * writes here is a sensation of this match, shown apart from the imported data and never turned into a statistic.
 */
export function TodayMatchCard({ start, onStart, data, today }: Props) {
  const { t } = useApp();
  const coach = useCoach();
  const { match, loaded, store } = today;
  const [open, setOpen] = useState(true);

  const n = match ? nextSetNumber(match) : 1;
  const target = targetOf(n);
  const [own, setOwn] = useState(0);
  const [opp, setOpp] = useState(0);
  const [suffered, setSuffered] = useState<number[]>([]);

  // The next set: their start (the last one they used, unless the coach changes it) and who serves first.
  const last = match?.sets[match.sets.length - 1] ?? null;
  const [oppNext, setOppNext] = useState<RotationIndex | null>(null);
  const [serveNext, setServeNext] = useState<boolean | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the defaults change with every set recorded
  useEffect(() => { setOppNext(null); setServeNext(null); }, [match?.sets.length]);
  const rb0: RotationIndex = oppNext ?? last?.start.rb0 ?? start.rb0;
  const serve: boolean | null = serveNext ?? (match ? nextFirstServe(match) : null);

  const { A, B, ready } = data;
  const rows = useMemo(() => (ready && A && B && serve !== null ? [...estimateStarts(A, B, rb0, serve, target)].sort((a, b) => b.setWin - a.setWin) : []), [ready, A, B, rb0, serve, target]);
  const best = rows[0] ?? null;
  const feel = useMemo(() => (match ? sufferedRotations(match) : { rows: [], setsPlayed: 0 }), [match]);

  if (!loaded) return null;
  const pos = (r: RotationIndex): string => t('rotation', { n: setterPositionOfRotation(r) });

  if (!match) {
    return (
      <section className="today" data-today="none">
        <button type="button" onClick={today.begin} data-today-start="true">{t('today.start')}</button>
        <span className="muted"> {t('today.startHint')}</span>
      </section>
    );
  }

  const won = setsWon(match);
  const over = isOver(match);
  const seq = phaseSequence(start.ra0, start.rb0, start.aServesFirst);
  const code = (i: number): string => {
    const p = seq[i]!;
    return `${t(p.aServes ? 'kindServe' : 'kindReceive')}${setterPositionOfRotation(p.ra)}`;
  };
  const finished = isFinishedScore(own, opp, n);
  const toggle = (i: number) => setSuffered((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]));
  const close = () => { store(withSet(match, { own, opp, start, suffered })); setOwn(0); setOpp(0); setSuffered([]); };
  const prepared = serve === null ? null : { ra0: start.ra0, rb0, aServesFirst: serve };
  // What the coach prepares is remembered with the set: later it becomes a choice of the history (recommended, chosen, used, outcome).
  const planFor = (chosen: MatchupStart): SetPlan => ({
    recommended: best ? { ra0: best.ra0, aServesFirst: best.aServesFirst } : null,
    chosen: { ra0: chosen.ra0, aServesFirst: chosen.aServesFirst },
    proposals: rows.map((r) => ({ ra0: r.ra0, aServesFirst: r.aServesFirst, statWin: r.setWin })),
  });
  const prepare = (next: MatchupStart) => { store(withPlan(match, planFor(next))); onStart(next); };
  const toHistory = () => {
    coach.addDecisions(decisionsOf(match, coach.profile.id, makeId, (s) => t('today.historyReason', { n: s.n, own: s.own, opp: s.opp, list: s.suffered.length ? t('today.setSuffered', { list: s.suffered.map((i) => i + 1).join(', ') }) : '' }).trim()));
    store({ ...match, inHistory: true });
  };

  return (
    <details className="today" data-today="on" aria-labelledby="today-title" open={open} onToggle={(e) => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}>
      {/* the title and the score close the card: between sets the wheel below is one tap away */}
      <summary><h3 id="today-title">{t('today.title', { own: match.ownName, opp: match.oppName })} <span data-today-sets={`${won.own}-${won.opp}`}>{won.own}-{won.opp}</span></h3></summary>
      {match.sets.length > 0 && (
        <ol className="today-sets">
          {match.sets.map((s) => (
            <li key={s.n} data-today-set={s.n}>
              {t('today.setLine', { n: s.n, own: s.own, opp: s.opp, a: setterPositionOfRotation(s.start.ra0), b: setterPositionOfRotation(s.start.rb0), who: t(s.start.aServesFirst ? 'firstOwn' : 'firstOpp') })}
              {s.suffered.length > 0 && <> {t('today.setSuffered', { list: s.suffered.map((i) => i + 1).join(', ') })}</>}
            </li>
          ))}
        </ol>
      )}

      {!over && (
        <details className="today-close" open={match.sets.length === 0 ? undefined : true}>
          <summary>{t('today.closeSet', { n })}{isTieBreak(n) ? ` - ${t('today.tieBreak')}` : ''}</summary>
          <p className="muted">{t('today.closeFromWheel', { a: setterPositionOfRotation(start.ra0), b: setterPositionOfRotation(start.rb0), who: t(start.aServesFirst ? 'firstOwn' : 'firstOpp') })}</p>
          <div className="today-scores">
            <Score label={match.ownName} value={own} onChange={setOwn} />
            <Score label={match.oppName} value={opp} onChange={setOpp} />
            <button type="button" onClick={() => { setOwn(target); setOpp(Math.max(0, target - 2)); }}>{t('today.weWon', { target })}</button>
            <button type="button" onClick={() => { setOpp(target); setOwn(Math.max(0, target - 2)); }}>{t('today.theyWon', { target })}</button>
          </div>
          <p id="today-suffered-label">{t('today.sufferedAsk')}</p>
          <div className="today-phases" role="group" aria-labelledby="today-suffered-label">
            {seq.map((_, i) => <button key={i} type="button" aria-pressed={suffered.includes(i)} onClick={() => toggle(i)} data-today-phase={i + 1}>{i + 1} <small>{code(i)}</small></button>)}
          </div>
          <p className="muted">{t('today.sensationNote')}</p>
          {!finished && (own > 0 || opp > 0) && <p role="note" data-today-unfinished="true">{t('today.notFinished', { target })}</p>}
          <button type="button" className="primary" disabled={!finished} onClick={close} data-today-close="true">{t('today.save', { n })}</button>
        </details>
      )}

      {!over && match.sets.length > 0 && (
        <div className="today-next" data-today-next={n}>
          <h4>{t('today.nextTitle', { n, target })}</h4>
          <p id="today-opp-label">{t('today.oppNext', { opp: match.oppName })}</p>
          <div className="segmented wrap" role="group" aria-labelledby="today-opp-label">
            {ROTATION_INDEXES.map((r) => <button key={r} type="button" aria-pressed={rb0 === r} onClick={() => setOppNext(r)} data-today-opp={setterPositionOfRotation(r)}>{pos(r)}</button>)}
          </div>
          {last && rb0 !== last.start.rb0 && <p className="muted">{t('today.oppChanged', { from: pos(last.start.rb0), to: pos(rb0) })}</p>}
          {serve === null
            ? (
              <div className="segmented" role="group" aria-label={t('today.tossAsk')}>
                <span>{t('today.tossAsk')}</span>
                <button type="button" onClick={() => setServeNext(true)} data-today-serve="own">{t('firstServeOwn')}</button>
                <button type="button" onClick={() => setServeNext(false)} data-today-serve="opp">{t('firstServeOpponent')}</button>
              </div>
            )
            : <Switch checked={serve} onChange={(v) => setServeNext(v)} label={t('today.serveLabel', { own: match.ownName })} yes={t('firstServeOwn')} no={t('firstServeOpponent')} />}

          <div className="today-two">
            <section data-today-direction="block">
              <h5>{t('today.blockTitle', { opp: match.oppName })}</h5>
              <p className="tag">{t('today.dataTag')}</p>
              {serve === null ? <p className="muted">{t('today.needServe')}</p>
                : !best ? <p className="muted" data-today-nodata="true">{t('today.noData')}</p>
                : (
                  <>
                    <p data-today-best={setterPositionOfRotation(best.ra0)}>{t('today.best', { rot: pos(best.ra0), pct: pctOf(best.setWin), target })}</p>
                    <ol className="today-ladder">{rows.slice(0, 3).map((r) => <li key={r.ra0}>{pos(r.ra0)} {pctOf(r.setWin)}%</li>)}</ol>
                    {best.reliability === 'low' && <p className="muted">{t('synthLowData', { n: best.minRallies })}</p>}
                    {A && B && <UncertaintyNote A={A} B={B} first={best.ra0} second={rows[1]?.ra0 ?? null} rb0={rb0} aServesFirst={serve} target={target} />}
                    <button type="button" onClick={() => prepare({ ra0: best.ra0, rb0, aServesFirst: serve })} data-today-apply="best">{t('today.applyBest', { rot: pos(best.ra0) })}</button>
                  </>
                )}
            </section>
            <section data-today-direction="present">
              <h5>{t('today.presentTitle', { own: match.ownName })}</h5>
              <p className="tag">{t('today.sensationTag', { n: feel.setsPlayed })}</p>
              {feel.rows.length === 0 ? <p className="muted">{t('today.noSensation')}</p> : (
                <ul>
                  {feel.rows.map((r) => (
                    <li key={r.rotation} data-today-feel={setterPositionOfRotation(r.rotation)}>
                      {t('today.feelLine', { rot: pos(r.rotation), sets: r.sets, total: feel.setsPlayed })}
                      {prepared && <> {t('today.feelWhen', { phase: firstPhaseOf(prepared, r.rotation) + 1 })}</>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          {prepared && <button type="button" className="primary" onClick={() => prepare(prepared)} data-today-prepare="true">{t('today.prepare', { rot: pos(prepared.ra0), opp: pos(rb0) })}</button>}
        </div>
      )}

      {over && <p role="status" data-today-over="true">{t('today.over', { own: won.own, opp: won.opp })}</p>}
      {over && match.sets.length > 0 && (match.inHistory
        ? <p className="muted" data-today-in-history="true">{t('today.inHistory')}</p>
        : <p><button type="button" className="primary" onClick={toHistory} data-today-history="true">{t('today.toHistory', { n: match.sets.length })}</button> <span className="muted">{t('today.toHistoryHint')}</span></p>)}
      <div className="buttons">
        {match.sets.length > 0 && <button type="button" onClick={() => store(withoutLastSet(match))} data-today-undo="true">{t('today.undo')}</button>}
        {!over && <button type="button" onClick={() => store({ ...match, closed: true })} data-today-end="true">{t('today.end')}</button>}
        <button type="button" onClick={() => { if (window.confirm(t('today.clearConfirm'))) store(null); }} data-today-clear="true">{t('today.clear')}</button>
      </div>
    </details>
  );
}
