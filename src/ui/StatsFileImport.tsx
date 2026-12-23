// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useRef, useState } from 'react';
import { normName, playedOnOf, similarMatch, SOURCE_RANK, type MatchRecord, type MatchSource } from '../core/stats/archive';
import type { MatchupRotationsData } from '../core/stats/exchange';
import type { MatchSequence } from '../core/stats/sequence';
import { rememberSetters, setterQuestion } from '../core/stats/setters';
import { newTeam } from '../core/team/team';
import { REFERTO_VOLLEY_URL } from '../config';
import { readZrvMatchesAsync, ZrvError, type ZrvErrorCode, type ZrvMatch } from '../exchange/zrv';
import type { TeamSide } from '../import/datavolley/common';
import { DvwError, readDvw, type DvwErrorCode } from '../import/datavolley/rotations';
import type { SetterGuess } from '../import/referto/infer-setters';
import { fromDvw, type SideFile } from '../import/side-file';
import { loadKnownSetters, saveKnownSetters } from '../storage/setters';
import { addMatch, deleteMatch, filledFrom, listMatches, loadAliases, makeRecord, matchName, saveMatch, teamOfName } from '../storage/matches';
import type { Translate } from '../i18n/messages';
import { useApp } from './app-state';
import { HowToRead } from './HowToRead';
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
  /** Matches of the archive that look like this one read from another file: the coach says whether it is the same match. */
  similar?: Similar[];
  /** The answer: the same match (the better reading is kept, dvw, then zrv, then PDF) or different matches (both are kept). */
  same?: 'same' | 'different';
}
interface Similar { team: string; date: string; opp: string | null; source: MatchSource; mineIsBetter: boolean }
interface Line { id: number; ok: boolean; text: string }

interface Props {
  /** Called when the archive has changed, so the analysis can read it again. */
  onImported: () => void;
  /** Called when the import put a team of the file in an empty place (my team, the opponent): the coach did not choose it. */
  onPicked?: () => void;
}

const numbers = (xs: readonly string[]): string => xs.map((n) => `#${n}`).join(', ');

/** What the scoresheet lets deduce about the setters: a proposal to check, never a fact. */
function GuessNote({ t, guess }: { t: Translate; guess: SetterGuess | null }) {
  if (!guess) return null;
  if (guess.how === 'marked') return <p role="note" data-setter-guess="marked">{t('advisorSettersMarked', { list: numbers(guess.setters) })}</p>;
  if (guess.setters.length === 0 && guess.pair) return <p role="note" data-setter-guess="pair">{t('advisorSettersPair', { a: `#${guess.pair[0]}`, b: `#${guess.pair[1]}` })}{guess.assumed && <> {t('advisorSettersAssumedPsc')}</>}</p>;
  const [first, ...seconds] = guess.setters;
  return (
    <p role="note" data-setter-guess="deduced">
      {t('advisorSettersGuess', { setter: `#${first}` })}
      {seconds.length > 0 && <> {t('advisorSettersGuessSecond', { list: numbers(seconds) })}</>}
      {guess.assumed && <> {t('advisorSettersAssumedPsc')}</>}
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

/** One match of a Referto Volley archive (.zrv) as a two-team file: the counts of both teams are already read. */
function zrvMatchFile(m: ZrvMatch): SideFile {
  const data: Record<TeamSide, MatchupRotationsData | ZrvErrorCode> = { home: m.own, away: m.other };
  return {
    names: { home: m.names.own, away: typeof m.other === 'string' ? '' : m.names.other },
    date: m.date,
    championship: m.championship,
    read: (side) => { const d = data[side]; if (typeof d === 'string') throw new ZrvError(d); return d; },
    sequence: (side) => m.sequence[side === 'home' ? 'own' : 'other'],
    players: (side) => m.players?.[side === 'home' ? 'own' : 'other'] ?? [],
    roleFacts: (side) => m.roleFacts?.[side === 'home' ? 'own' : 'other'] ?? { lineups: [], liberoFor: [] },
  };
}

/**
 * One button that reads any number of match files (Italian scoresheet in PDF, Data Volley .dvw, Tiebreak Tech .db, archive .zrv of
 * Referto Volley), takes both teams from each by the names written in the file (a team not in MatchUp yet is made) and puts their
 * rally counts in the archive. Nothing leaves the device. Only a scoresheet asks something: who the setters are, per file and per
 * team, because it does not say.
 */
export function StatsFileImport({ onImported, onPicked }: Props) {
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

  /** Teams made by this import, not yet in the roster state: their names are matched to them already. */
  const created = useRef(new Set<string>());
  const findTeamId = async (name: string): Promise<string | undefined> => teamOfName(await loadAliases(), name, new Set([...roster.teams.map((x) => x.id), ...created.current])) ?? roster.teams.find((x) => normName(x.name) === normName(name))?.id;
  const teamIdOf = async (name: string): Promise<string> => {
    const known = await findTeamId(name);
    if (known) return known;
    const made = newTeam(name.trim() || '-');
    roster.putTeam(made);
    created.current.add(made.id);
    return made.id;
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
          const g = job.file.setterGuess?.(side, roster.teams.find((x) => x.id === id)?.sequence) ?? null;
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
    // The same match from another file (a scoresheet and the scout of the same day)? Asked before anything is saved.
    const recordOf = async (r: (typeof reads)[number], teamId: string | null) => makeRecord(teamId, r.data, job.source, { playedOn: playedOnOf(r.data) ?? job.file.date ?? null, opponentName: job.file.names[r.side === 'home' ? 'away' : 'home'] || null, sequence: r.sequence, championship: job.file.championship ?? null, players: job.file.players(r.side), ...(job.file.roleFacts ? { roleFacts: job.file.roleFacts(r.side, r.setters) } : {}) });
    const archived = await listMatches();
    const twins = new Map<TeamSide, MatchRecord>();
    for (const r of reads) {
      const twin = similarMatch(archived, await recordOf(r, (await findTeamId(r.data.team.name)) ?? null));
      if (twin) twins.set(r.side, twin);
    }
    if (twins.size > 0 && job.same === undefined) {
      const similar = [...twins.values()].map((x): Similar => ({ team: x.teamName, date: x.playedOn ?? '', opp: x.opponentName, source: x.source, mineIsBetter: SOURCE_RANK[job.source] < SOURCE_RANK[x.source] }));
      return { ...job, need: [], similar };
    }
    await stepTo('save');
    const ids: string[] = [];
    let saved = 0;
    let kept = 0;
    for (const r of reads) {
      const { data, numbers, setters } = r;
      const id = await teamIdOf(data.team.name);
      if (numbers.length > 0) await saveKnownSetters(id, rememberSetters((await loadKnownSetters())[id], numbers, setters));
      ids.push(id);
      await matchName(data.team.name, id);
      const twin = twins.get(r.side);
      if (twin && job.same === 'same') {
        // the same match: only the better reading stays (dvw and Tiebreak, then the .zrv archive, then the scoresheet PDF)
        // and it keeps what the other reading adds (sequence, players, role facts)
        const record = await recordOf(r, id);
        if (SOURCE_RANK[job.source] >= SOURCE_RANK[twin.source]) {
          const enriched = filledFrom(twin, record);
          if (JSON.stringify(enriched) !== JSON.stringify(twin)) await saveMatch(enriched);
          kept += 1;
          continue;
        }
        await deleteMatch(twin.id);
        if (await saveMatch(filledFrom(record, twin))) saved += 1;
        continue;
      }
      const outcome = await addMatch(await recordOf(r, id), 'skip');
      if (outcome === 'saved' || outcome === 'replaced') saved += 1;
    }
    // the teams of the first file fill the empty places of the match
    // with the championship of the file: a club in more championships is never summed by default
    const champ = job.file.championship?.trim() ?? '';
    const patch: { ownTeamId?: string; oppTeamId?: string; ownChampionships?: string[]; oppChampionships?: string[] } = {};
    if (!places.own && ids[0]) { patch.ownTeamId = ids[0]; patch.ownChampionships = [champ]; places.own = ids[0]; }
    if (!places.opp && ids[1] && ids[1] !== places.own) { patch.oppTeamId = ids[1]; patch.oppChampionships = [champ]; places.opp = ids[1]; }
    if (patch.ownTeamId || patch.oppTeamId) { roster.setPick(patch); onPicked?.(); }
    // what was read, so the coach can check it is the match meant: the day and the rallies counted
    const detail = `; ${[playedOnOf(reads[0]!.data) ?? job.file.date ?? '', t('advisorImportRallies', { n: reads[0]!.data.sample.rallies })].filter(Boolean).join(', ')}`;
    setLines((cur) => [...cur, { id: job.id, ok: true, text: saved > 0 ? t('advisorImportDone', { name: job.label, names: reads.map((r) => r.data.team.name).join(', '), detail }) : kept > 0 ? t('advisorImportKeptOther', { name: job.label }) : t('advisorImportAlready', { name: job.label }) }]);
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
    if (/\.zrv$/i.test(f.name)) {
      // an archive holds many matches: one job each, with its date, so each can be compared and deleted on its own
      const matches = (await readZrvMatchesAsync(bytes)).filter((m) => typeof m.own !== 'string' || typeof m.other !== 'string');
      if (matches.length === 0) throw new ZrvError('noRallies');
      return matches.map((m, n) => mk(zrvMatchFile(m), 'zrv', matches.length > 1 ? `${f.name} (${m.date ?? '?'} ${m.names.own} - ${m.names.other})` : f.name, n));
    }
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

  /** The coach says whether a match that looks like one of the archive is the same match. */
  const answerSimilar = async (job: Job, same: 'same' | 'different'): Promise<void> => {
    setBusy(true);
    const places = { own: roster.pick.ownTeamId, opp: roster.pick.oppTeamId };
    let left: Job | null = null;
    try { left = await run({ ...job, same, answered: true }, places); }
    catch (err) { setLines((cur) => [...cur, { id: job.id, ok: false, text: `${job.label}: ${errorText(t, err, 'damaged')}` }]); }
    setPending((cur) => cur.flatMap((j) => (j.id !== job.id ? [j] : left ? [left] : [])));
    setBusy(false);
    if (!left) onImported();
  };

  /** The same answer for every match that looks like one of the archive (a large archive can ask many times). */
  const answerAll = async (same: 'same' | 'different'): Promise<void> => { for (const job of pending.filter((j) => j.similar && j.same === undefined)) await answerSimilar(job, same); };

  const toggle = (jobId: number, side: TeamSide, number: string): void => setPending((cur) => cur.map((j) => {
    if (j.id !== jobId) return j;
    const now = j.setters[side] ?? [];
    return { ...j, setters: { ...j.setters, [side]: now.includes(number) ? now.filter((x) => x !== number) : [...now, number] } };
  }));
  const asking = pending.filter((j) => j.similar && j.same === undefined);
  const ready = pending.every((j) => j.need.every((s) => (j.setters[s]?.length ?? 0) + (j.known[s]?.length ?? 0) > 0));

  return (
    <div className="stats-import" data-advisor-stats-load="true">
      <div className="import-row">
        <label className={`file${busy ? ' is-busy' : ''}`}>
          <span>{t('advisorImportButton')}</span>
          <input type="file" multiple accept={ACCEPT} disabled={busy} onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) void open(fs); }} data-advisor-stats-import="true" />
        </label>
        <HowToRead label={t('advisorImportWhat')}>
          <p>{t('advisorStatsLoad')}</p>
          <p data-advisor-referto-note="true">{t('advisorRefertoNote')} <a href={REFERTO_VOLLEY_URL} target="_blank" rel="noopener noreferrer">refertogara.volleyserve.it</a></p>
        </HowToRead>
      </div>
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
      {asking.length > 0 && (
        <div className="similar-asks" data-import-similar="true">
          {asking.length > 1 && (
            <div className="buttons" data-similar-all="true">
              <span>{t('advisorSimilarMany', { n: asking.length })}</span>
              <button type="button" disabled={busy} onClick={() => void answerAll('same')}>{t('advisorSimilarAllSame')}</button>
              <button type="button" disabled={busy} onClick={() => void answerAll('different')}>{t('advisorSimilarAllDifferent')}</button>
            </div>
          )}
          {asking.map((job) => (
            <fieldset key={job.id} className="setter-ask" data-similar-ask={job.id}>
              <legend>{job.label}</legend>
              {(job.similar ?? []).slice(0, 1).map((x) => (
                <p key={x.team} role="alert">{t('advisorSimilar', { team: x.team, date: x.date, opp: x.opp ?? '-', src: t(`st.src.${x.source}`) })}</p>
              ))}
              <p className="muted">{t((job.similar ?? [])[0]?.mineIsBetter ? 'advisorSimilarKeepNew' : 'advisorSimilarKeepOld', { src: t(`st.src.${job.source}`), old: t(`st.src.${(job.similar ?? [])[0]?.source ?? 'json'}`) })}</p>
              <div className="buttons">
                <button type="button" className="primary" disabled={busy} onClick={() => void answerSimilar(job, 'same')} data-similar-same={job.id}>{t('advisorSimilarSame')}</button>
                <button type="button" disabled={busy} onClick={() => void answerSimilar(job, 'different')} data-similar-different={job.id}>{t('advisorSimilarDifferent')}</button>
              </div>
            </fieldset>
          ))}
        </div>
      )}
      {pending.some((j) => j.need.length > 0) && (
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
        <div className="import-log-box" data-import-log="true">
          <div className="import-log-head">
            <p className="import-log-summary">{t('advisorImportSummary', { ok: lines.filter((l) => l.ok).length, ko: lines.filter((l) => !l.ok).length })}</p>
            {/* once read, the coach can put the result away: the matches stay in the archive */}
            {!busy && <button type="button" onClick={() => setLines([])} aria-label={t('advisorImportLogClose')} title={t('advisorImportLogClose')} data-import-log-close="true">{'✕'}</button>}
          </div>
          {/* a window of fixed height, newest first: a large archive gives one line per match and must not stretch the page */}
          <ul className="import-log" aria-live="polite" tabIndex={0} aria-label={t('advisorImportLog')}>
            {[...lines].reverse().map((l) => <li key={l.id} role={l.ok ? undefined : 'alert'} className={l.ok ? undefined : 'is-error'} data-advisor-import-done={l.ok ? 'true' : undefined}>{l.ok ? '✓ ' : '✗ '}{l.text}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
