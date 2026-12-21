// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useState } from 'react';
import { normName, playedOnOf, type MatchSource } from '../core/stats/archive';
import type { MatchupRotationsData } from '../core/stats/exchange';
import type { MatchSequence } from '../core/stats/sequence';
import { rememberSetters, setterQuestion } from '../core/stats/setters';
import { newTeam } from '../core/team/team';
import { REFERTO_VOLLEY_URL } from '../config';
import { readZrvSidesAsync, ZrvError } from '../exchange/zrv';
import type { TeamSide } from '../import/datavolley/common';
import { DvwError, readDvw, type DvwErrorCode } from '../import/datavolley/rotations';
import type { SetterGuess } from '../import/referto/infer-setters';
import { fromDvw, type SideFile } from '../import/side-file';
import { loadKnownSetters, saveKnownSetters } from '../storage/setters';
import { addMatch, loadAliases, makeRecord, matchName, teamOfName } from '../storage/matches';
import type { Translate } from '../i18n/messages';
import { useApp } from './app-state';
import { useRoster } from './roster-state';

const MAX_BYTES = 120 * 1024 * 1024;
const SIDES: readonly TeamSide[] = ['home', 'away'];
const ACCEPT = '.pdf,.dvw,.zrv,.db,.sqlite';

/** A match to count: a file with two teams. A scoresheet needs its setters (one or more per team) before it can be counted. */
interface Job {
  id: number; label: string; file: SideFile; source: MatchSource;
  /** Teams whose setters are still to be said. */
  need: TeamSide[];
  /** What to ask per team: the players to flag, and the setters already known (not asked again). */
  ask: Partial<Record<TeamSide, string[]>>;
  known: Partial<Record<TeamSide, string[]>>;
  /** The setters flagged by the coach (at first, the ones the file lets deduce). */
  setters: Partial<Record<TeamSide, string[]>>;
  /** What the file lets deduce about the setters, shown as a proposal to check. */
  guess: Partial<Record<TeamSide, SetterGuess | null>>;
  /** The coach has answered: what is flagged is used. */
  answered: boolean;
}
interface Line { id: number; ok: boolean; text: string }

interface Props {
  /** Called when the archive has changed, so the analysis can read it again. */
  onImported: () => void;
}

const numbers = (xs: readonly string[]): string => xs.map((n) => `#${n}`).join(', ');

/** What the scoresheet lets deduce about the setters: a proposal to check, never a fact. */
function GuessNote({ t, guess }: { t: Translate; guess: SetterGuess | null }) {
  if (!guess) return null;
  if (guess.how === 'marked') return <p role="note" data-setter-guess="marked">{t('advisorSettersMarked', { list: numbers(guess.setters) })}</p>;
  if (guess.setters.length === 0 && guess.pair) return <p role="note" data-setter-guess="pair">{t('advisorSettersPair', { a: `#${guess.pair[0]}`, b: `#${guess.pair[1]}` })}</p>;
  const [first, ...seconds] = guess.setters;
  return (
    <p role="note" data-setter-guess="deduced">
      {t('advisorSettersGuess', { setter: `#${first}` })}
      {seconds.length > 0 && <> {t('advisorSettersGuessSecond', { list: numbers(seconds) })}</>}
    </p>
  );
}

/** Lets the browser draw the progress before a long step that holds the page (reading a large file). */
const paint = (): Promise<void> => new Promise((resolve) => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(resolve, 0));
  else setTimeout(resolve, 0);
});

/** Size of a file for people: 16,2 MB, 340 kB. */
const sizeText = (bytes: number, lang: string): string => {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toLocaleString(lang, { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(bytes / 1024))} kB`;
};

/** Above this size the coach is told that the reading takes a while. */
const BIG_FILE = 5 * 1024 * 1024;

type Step = 'open' | 'read' | 'save';
interface Progress { name: string; size: number; index: number; total: number; step: Step; detail?: string }

const errorText = (t: Translate, err: unknown, fallback: DvwErrorCode): string =>
  err instanceof ZrvError ? t(`st.zrvErr.${err.code}`) : t(`st.dvwErr.${err instanceof DvwError ? err.code : fallback}`);

/** The archive of Referto Volley (.zrv) as a two-team file: the counts of both teams are read at once. */
async function zrvFile(bytes: Uint8Array): Promise<SideFile> {
  const both = await readZrvSidesAsync(bytes);
  if (both.own instanceof Error) throw both.own;
  const own = both.own;
  const other: MatchupRotationsData | null = both.other instanceof Error ? null : both.other;
  const data: Record<TeamSide, MatchupRotationsData | null> = { home: own, away: other };
  return {
    names: { home: own.team.name, away: other?.team.name ?? '' },
    read: (side) => { const d = data[side]; if (!d) throw new DvwError('noRallies'); return d; },
    players: () => [],
  };
}

/**
 * One button that reads any number of match files (Italian scoresheet in PDF, Data Volley .dvw, Tiebreak Tech .db, archive .zrv of
 * Referto Volley), takes both teams from each by the names written in the file (a team not in MatchUp yet is made) and puts their
 * rally counts in the archive. Nothing leaves the device. Only a scoresheet asks something: who the setters are, per file and per
 * team, because it does not say.
 */
export function StatsFileImport({ onImported }: Props) {
  const { t, settings } = useApp();
  const roster = useRoster();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  /** Shows where the reading is and lets the page draw it. */
  const stepTo = async (step: Step, detail?: string): Promise<void> => { setProgress((p) => (p ? { ...p, step, ...(detail ? { detail } : {}) } : p)); await paint(); };
  const [lines, setLines] = useState<Line[]>([]);
  const [pending, setPending] = useState<Job[]>([]);
  const [sawPdf, setSawPdf] = useState(false);
  const [nextId, setNextId] = useState(1);

  const findTeamId = async (name: string): Promise<string | undefined> => teamOfName(await loadAliases(), name) ?? roster.teams.find((x) => normName(x.name) === normName(name))?.id;
  const teamIdOf = async (name: string): Promise<string> => {
    const known = await findTeamId(name);
    if (known) return known;
    const created = newTeam(name.trim() || '-');
    roster.putTeam(created);
    return created.id;
  };

  /** Counts the job when every team can be read. Returns the job back when a setter is still missing. */
  const run = async (job: Job, places: { own: string; opp: string }): Promise<Job | null> => {
    const reads: { side: TeamSide; data: MatchupRotationsData; numbers: string[]; setters: string[]; sequence: MatchSequence | null }[] = [];
    const need: TeamSide[] = [];
    const ask: Job['ask'] = {};
    const known: Job['known'] = {};
    const proposed: Job['setters'] = { ...job.setters };
    const guess: Job['guess'] = {};
    const remembered = await loadKnownSetters();
    let firstError: unknown = null;
    for (const side of SIDES) {
      const name = job.file.names[side];
      if (!name) continue;
      // A scoresheet needs the setters. A team already known, with the same players, needs no question: only a new number is asked.
      const choices = job.file.setterChoices?.(side);
      const numbers = (choices ?? []).map((p) => p.number);
      let setters: string[] = [];
      if (choices) {
        const id = await findTeamId(name);
        const q = setterQuestion(id ? remembered[id] : undefined, numbers);
        setters = [...new Set([...q.setters, ...(job.setters[side] ?? [])])];
        if (!job.answered && (q.ask.length > 0 || q.setters.length === 0)) {
          need.push(side); ask[side] = q.ask; known[side] = q.setters;
          // The setters the sheet lets deduce are flagged at first: the coach checks them and can change them.
          const g = job.file.setterGuess?.(side) ?? null;
          guess[side] = g;
          if (proposed[side] === undefined && g) proposed[side] = g.setters.filter((n) => q.ask.includes(n));
          continue;
        }
      }
      const setter = setters.length ? setters.join(',') : undefined;
      try {
        const data = job.file.read(side, setter);
        let sequence: MatchSequence | null = null;
        try { sequence = job.file.sequence?.(side, setter) ?? null; } catch { sequence = null; }
        reads.push({ side, data, numbers, setters, sequence });
      }
      catch (e) {
        if (e instanceof DvwError && e.code === 'noSetter') need.push(side);
        else if (reads.length === 0 && firstError === null) firstError = e;
      }
    }
    if (need.length > 0) return { ...job, need, ask, known, setters: proposed, guess };
    if (reads.length === 0) throw firstError ?? new DvwError('noRallies');
    await stepTo('save');
    const ids: string[] = [];
    let saved = 0;
    for (const { side, data, numbers, setters, sequence } of reads) {
      const id = await teamIdOf(data.team.name);
      if (numbers.length > 0) await saveKnownSetters(id, rememberSetters((await loadKnownSetters())[id], numbers, setters));
      ids.push(id);
      await matchName(data.team.name, id);
      const rec = makeRecord(id, data, job.source, { playedOn: playedOnOf(data) ?? job.file.date ?? null, opponentName: job.file.names[side === 'home' ? 'away' : 'home'] || null, sequence });
      const outcome = await addMatch(rec, 'skip');
      if (outcome === 'saved' || outcome === 'replaced') saved += 1;
    }
    // the teams of the first file fill the empty places of the match
    const patch: { ownTeamId?: string; oppTeamId?: string } = {};
    if (!places.own && ids[0]) { patch.ownTeamId = ids[0]; places.own = ids[0]; }
    if (!places.opp && ids[1] && ids[1] !== places.own) { patch.oppTeamId = ids[1]; places.opp = ids[1]; }
    if (patch.ownTeamId || patch.oppTeamId) roster.setPick(patch);
    setLines((cur) => [...cur, { id: job.id, ok: true, text: saved > 0 ? t('advisorImportDone', { name: job.label, names: reads.map((r) => r.data.team.name).join(', ') }) : t('advisorImportAlready', { name: job.label }) }]);
    return null;
  };

  const jobsOf = async (f: File, firstId: number): Promise<Job[]> => {
    const mk = (file: SideFile, source: MatchSource, label: string, n: number): Job => ({ id: firstId + n, label, file, source, need: [], ask: {}, known: {}, setters: {}, guess: {}, answered: false });
    if (/\.pdf$/i.test(f.name)) {
      const { readRefertoPdf, refertoFile } = await import('../import/referto/rotations');
      await stepTo('read');
      return [mk(refertoFile(await readRefertoPdf(f, (message) => setProgress((p) => (p ? { ...p, detail: message } : p)))), 'referto', f.name, 0)];
    }
    const bytes = new Uint8Array(await f.arrayBuffer());
    await stepTo('read');
    if (/\.dvw$/i.test(f.name)) return [mk(fromDvw(readDvw(bytes)), 'dvw', f.name, 0)];
    if (/\.zrv$/i.test(f.name)) return [mk(await zrvFile(bytes), 'zrv', f.name, 0)];
    const { tiebreakGames, readTiebreak } = await import('../import/tiebreak/rotations');
    const games = await tiebreakGames(bytes);
    const out: Job[] = [];
    for (const [n, g] of games.entries()) out.push(mk(fromDvw(await readTiebreak(bytes, g.id)), 'tiebreak', games.length > 1 ? `${f.name} (${g.homeTeamName} - ${g.awayTeamName})` : f.name, n));
    return out;
  };

  const open = async (files: File[]): Promise<void> => {
    setBusy(true);
    const places = { own: roster.pick.ownTeamId, opp: roster.pick.oppTeamId };
    let id = nextId;
    const waiting: Job[] = [];
    const log: Line[] = [];
    let changed = false;
    for (const [index, f] of files.entries()) {
      const pdf = /\.pdf$/i.test(f.name);
      setProgress({ name: f.name, size: f.size, index: index + 1, total: files.length, step: 'open' });
      await paint();
      if (!/\.(pdf|dvw|zrv|db|sqlite)$/i.test(f.name)) { log.push({ id: id++, ok: false, text: `${f.name}: ${t('advisorImportFormat')}` }); continue; }
      if (f.size > MAX_BYTES || (pdf && f.size > 20 * 1024 * 1024)) { log.push({ id: id++, ok: false, text: `${f.name}: ${t('st.zrvErr.tooLarge')}` }); continue; }
      if (pdf) setSawPdf(true);
      try {
        const jobs = await jobsOf(f, id);
        id += jobs.length;
        for (const job of jobs) {
          try {
            const left = await run(job, places);
            if (left) waiting.push(left); else changed = true;
          } catch (err) { log.push({ id: job.id, ok: false, text: `${job.label}: ${errorText(t, err, pdf ? 'refertoFailed' : 'damaged')}` }); }
        }
      } catch (err) { log.push({ id: id++, ok: false, text: `${f.name}: ${errorText(t, err, pdf ? 'refertoFailed' : 'damaged')}` }); }
    }
    setNextId(id);
    setLines((cur) => [...cur, ...log]);
    setPending((cur) => [...cur, ...waiting]);
    setProgress(null);
    setBusy(false);
    if (changed) onImported();
  };

  const confirmSetters = async (): Promise<void> => {
    setBusy(true);
    const places = { own: roster.pick.ownTeamId, opp: roster.pick.oppTeamId };
    const waiting: Job[] = [];
    let changed = false;
    for (const job of pending) {
      try { const left = await run({ ...job, answered: true }, places); if (left) waiting.push(left); else changed = true; }
      catch (err) { setLines((cur) => [...cur, { id: job.id, ok: false, text: `${job.label}: ${errorText(t, err, 'refertoFailed')}` }]); }
    }
    setPending(waiting);
    setBusy(false);
    if (changed) onImported();
  };

  const toggle = (jobId: number, side: TeamSide, number: string): void => setPending((cur) => cur.map((j) => {
    if (j.id !== jobId) return j;
    const now = j.setters[side] ?? [];
    return { ...j, setters: { ...j.setters, [side]: now.includes(number) ? now.filter((x) => x !== number) : [...now, number] } };
  }));
  const ready = pending.every((j) => j.need.every((s) => (j.setters[s]?.length ?? 0) + (j.known[s]?.length ?? 0) > 0));

  return (
    <div className="stats-import" data-advisor-stats-load="true">
      <p className="muted">{t('advisorStatsLoad')}</p>
      <p className="muted" data-advisor-referto-note="true">{t('advisorRefertoNote')} <a href={REFERTO_VOLLEY_URL} target="_blank" rel="noopener noreferrer">refertogara.volleyserve.it</a></p>
      <label className={`file${busy ? ' is-busy' : ''}`}>
        <span>{t('advisorImportButton')}</span>
        <input type="file" multiple accept={ACCEPT} disabled={busy} onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) void open(fs); }} data-advisor-stats-import="true" />
      </label>
      {busy && (
        <div className="import-progress" role="status" aria-live="polite" data-import-progress={progress?.step ?? 'busy'}>
          <span className="spinner" aria-hidden="true" />
          {progress ? (
            <div>
              <p><strong>{t('advisorImportFile', { i: progress.index, n: progress.total, name: progress.name, size: sizeText(progress.size, settings.language) })}</strong></p>
              <p>{t(`advisorImportStep.${progress.step}`)}{progress.detail ? `: ${progress.detail}` : ''}</p>
              {progress.size > BIG_FILE && progress.step !== 'save' && <p className="muted" data-import-big="true">{t('advisorImportBig')}</p>}
            </div>
          ) : <p>{t('advisorImportReading')}</p>}
        </div>
      )}
      {sawPdf && <p role="note" data-advisor-referto-better="true">{t('advisorRefertoBetter')}</p>}
      {pending.length > 0 && (
        <div className="setter-asks" data-advisor-import-setters="true">
          <p className="muted">{t('advisorSettersHelp')}</p>
          {pending.map((job) => job.need.map((side) => (
            <fieldset key={`${job.id}-${side}`} className="setter-ask" data-setter-ask={`${job.id}-${side}`}>
              <legend>{job.file.names[side]} <span className="muted">({job.label})</span></legend>
              <p className="muted">{(job.known[side]?.length ?? 0) > 0 ? t('advisorSettersNew') : t('advisorSettersWho')}</p>
              <GuessNote t={t} guess={job.guess[side] ?? null} />
              <div className="setter-list">
                {(job.file.setterChoices?.(side) ?? []).filter((p) => (job.ask[side] ?? []).includes(p.number)).map((p) => (
                  <label key={p.number} className="setter-item">
                    <input type="checkbox" checked={(job.setters[side] ?? []).includes(p.number)} onChange={() => toggle(job.id, side, p.number)} />
                    <span>{`#${p.number}${p.name ? ` ${p.name}` : ''}`}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )))}
          <button type="button" className="primary" disabled={busy || !ready} onClick={() => void confirmSetters()}>{t('advisorImportGo')}</button>
        </div>
      )}
      {lines.length > 0 && (
        <ul className="import-log" aria-live="polite">
          {lines.map((l) => <li key={l.id} role={l.ok ? 'status' : 'alert'} data-advisor-import-done={l.ok ? 'true' : undefined}>{l.text}</li>)}
        </ul>
      )}
    </div>
  );
}
