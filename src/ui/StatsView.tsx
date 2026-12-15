// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useEffect, useMemo, useState } from 'react';
import { rotationIndexFromSetterPosition, setterPositionOfRotation, type CourtPos, type RotationIndex } from '../core/rotation/types';
import type { MatchupRotationsData, ExchangeIssue } from '../core/stats/exchange';
import { estimateStarts, hasStats, referenceCpOf, teamStatsFromData, type Reliability, type StartRow, type TeamStats } from '../core/stats/profile';
import { setWinUncertainty, type UncertaintyResult } from '../core/stats/uncertainty';
import { encodeShareString, readPasted } from '../exchange/share';
import { compareRosters, readZrv, readZrvPlayers, ZrvError, type ArchivePlayer, type ZrvSide } from '../exchange/zrv';
import type { TeamSide } from '../import/datavolley/common';
import { DvwError, readDvw } from '../import/datavolley/rotations';
import { fromDvw, type SideFile } from '../import/side-file';
import { REFERTO_VOLLEY_URL } from '../config';
import type { TiebreakGameInfo } from '../import/tiebreak/rotations';
import { isIsoDate, isSameMatch, normName, playedOnOf, recordsOfTeam, type MatchRecord, type MatchSource } from '../core/stats/archive';
import { deleteMatch, listMatches, loadAliases, makeRecord, matchName, saveMatch, teamOfName, unmatchName, type Aliases } from '../storage/matches';
import { loadPeriod, PERIOD_CHOICES, savePeriod, statsFromRecords, type StatsPeriod } from '../storage/stats';
import { StatsArchive } from './StatsArchive';
import { useApp } from './app-state';
import { TeamPicker } from './TeamPicker';
import { useRoster } from './roster-state';

type Tab = 'data' | 'estimate' | 'archive';
const POSITIONS: CourtPos[] = [1, 2, 3, 4, 5, 6];
const pct = (v: number | null): string => (v === null ? '-' : `${Math.round(v * 100)}%`);

type Field = 'bpR' | 'bpW' | 'cpR' | 'cpW';
const FIELDS: Field[] = ['bpR', 'bpW', 'cpR', 'cpW'];
type Draft = Record<CourtPos, Record<Field, string>>;
const emptyDraft = (): Draft => Object.fromEntries(POSITIONS.map((p) => [p, { bpR: '', bpW: '', cpR: '', cpW: '' }])) as Draft;

/** The typed counts as a contract file, or null when one is missing, not a whole number, or won is over played. */
export function draftToData(d: Draft, name: string): MatchupRotationsData | null {
  const n = (s: string): number | null => (/^\d{1,6}$/.test(s.trim()) ? Number(s) : null);
  const rotations: MatchupRotationsData['rotations'] = [];
  let total = 0;
  for (const p of POSITIONS) {
    const x = d[p];
    const vals = [n(x.bpR), n(x.bpW), n(x.cpR), n(x.cpW)];
    if (vals.some((v) => v === null)) return null;
    const [bpR, bpW, cpR, cpW] = vals as [number, number, number, number];
    if (bpW > bpR || cpW > cpR) return null;
    total += bpR + cpR;
    rotations.push({ setterPosition: p, bp: { rallies: bpR, won: bpW }, cp: { rallies: cpR, won: cpW } });
  }
  return { format: 'matchup-rotations', version: 1, source: { app: 'MatchUp (manual)', version: '1', exportedAt: new Date().toISOString() }, team: { name }, sample: { matches: 0, sets: 0, rallies: total }, rotations };
}

export function StatsView() {
  const { t } = useApp();
  const roster = useRoster();
  const [tab, setTab] = useState<Tab>('data');
  const [records, setRecords] = useState<MatchRecord[]>([]);
  const [aliases, setAliases] = useState<Aliases>({});
  const [period, setPeriod] = useState<StatsPeriod>(null);
  const [loaded, setLoaded] = useState(false);
  /** The date typed by the user; null while untouched, and then the date carried by the counts is used. */
  const [playedOnEdit, setPlayedOnEdit] = useState<string | null>(null);
  const [source, setSource] = useState<MatchSource>('json');
  const [other, setOther] = useState<{ name: string; data: MatchupRotationsData } | null>(null);
  const [saveOther, setSaveOther] = useState(true);
  const [dup, setDup] = useState<MatchRecord[] | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [side, setSide] = useState<'own' | 'opp'>('own');
  const [pasted, setPasted] = useState('');
  const [preview, setPreview] = useState<MatchupRotationsData | null>(null);
  const [issues, setIssues] = useState<ExchangeIssue[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [manualBad, setManualBad] = useState(false);
  const [share, setShare] = useState('');
  const [zrvSide, setZrvSide] = useState<ZrvSide>('own');
  const [fileError, setFileError] = useState('');
  const [zrvBytes, setZrvBytes] = useState<Uint8Array | null>(null);
  const [dvw, setDvw] = useState<SideFile | null>(null);
  const [setter, setSetter] = useState('');
  const [reading, setReading] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [dvwSide, setDvwSide] = useState<TeamSide>('home');
  const [tb, setTb] = useState<{ bytes: Uint8Array; games: TiebreakGameInfo[]; gameId: number } | null>(null);
  const [archivePlayers, setArchivePlayers] = useState<ArchivePlayer[] | null>(null);
  const [oppStart, setOppStart] = useState<'' | CourtPos>('');
  const [first, setFirst] = useState<'both' | 'own' | 'opp'>('both');
  const [chosen, setChosen] = useState<string | null>(null);
  const [spread, setSpread] = useState<{ key: string; vs: string | null; result: UncertaintyResult } | null>(null);
  const [computing, setComputing] = useState(false);

  useEffect(() => {
    let c = false;
    void Promise.all([listMatches(), loadAliases(), loadPeriod()]).then(([r, a, p]) => {
      if (c) return;
      // what was saved while loading stays (the screen updates before the store answers)
      setRecords((cur) => [...r.filter((x) => !cur.some((y) => y.id === x.id)), ...cur]);
      setAliases((cur) => ({ ...a, ...cur })); setPeriod(p); setLoaded(true);
    });
    return () => { c = true; };
  }, []);
  const stats = useMemo(() => statsFromRecords(records, period), [records, period]);
  // a new reading starts clean; the confirmation of a save stays after the preview is closed
  useEffect(() => { setPlayedOnEdit(null); if (preview) { setJustSaved(false); setDup(null); } }, [preview]);
  const playedOn = playedOnEdit ?? (preview ? (playedOnOf(preview) ?? (dvw?.date ?? '')) : '');

  const teamId = side === 'own' ? roster.pick.ownTeamId : roster.pick.oppTeamId;
  const team = roster.teams.find((x) => x.id === teamId) ?? null;
  /** Puts matches in the archive. The screen is updated at once and the store follows. A match that is already there (same day,
   *  name and counts) is not added twice: with 'ask' the user is asked, with 'replace' it takes the place of the other. */
  const commit = (recs: MatchRecord[], onDup: 'ask' | 'replace'): boolean => {
    const dups: MatchRecord[] = [];
    let next = records;
    for (const r of recs) {
      const same = next.find((m) => m.id !== r.id && isSameMatch(m, r));
      if (same && onDup === 'ask') { dups.push(r); continue; }
      if (same) { next = next.filter((m) => m.id !== same.id); void deleteMatch(same.id); }
      next = [...next.filter((m) => m.id !== r.id), r];
      void saveMatch(r);
    }
    setRecords(next);
    setDup(dups.length ? dups : null);
    return dups.length === 0;
  };
  /** The user decides that a name written in a file is a team of MatchUp. */
  const match = (name: string, teamId: string) => {
    const key = normName(name);
    setAliases((cur) => ({ ...cur, [key]: teamId }));
    setRecords((cur) => cur.map((m) => (m.teamId === null && normName(m.teamName) === key ? { ...m, teamId } : m)));
    void matchName(name, teamId);
  };
  const unmatch = (name: string) => {
    const key = normName(name);
    const teamId = aliases[key];
    setAliases((cur) => { const { [key]: _gone, ...rest } = cur; return rest; });
    setRecords((cur) => cur.map((m) => (teamId && m.teamId === teamId && normName(m.teamName) === key && m.source !== 'manual' ? { ...m, teamId: null } : m)));
    void unmatchName(name);
  };
  const removeMatch = (id: string) => { setRecords((cur) => cur.filter((m) => m.id !== id)); void deleteMatch(id); };
  const useData = () => {
    if (!preview || !team) return;
    const date = isIsoDate(playedOn) ? playedOn : null;
    const opponentName = dvw ? dvw.names[dvwSide === 'home' ? 'away' : 'home'] : null;
    const mine = makeRecord(team.id, preview, source, { playedOn: date, opponentName });
    const recs = [mine];
    if (other && saveOther) recs.push(makeRecord(teamOfName(aliases, other.name), other.data, source, { playedOn: date, opponentName: preview.team.name }));
    match(preview.team.name, team.id);
    if (commit(recs, 'ask')) { setPreview(null); setPasted(''); setOther(null); setJustSaved(true); }
  };
  const readArchive = async (bytes: Uint8Array, from: ZrvSide) => {
    try { setPreview(await readZrv(bytes, from)); setIssues([]); setFileError(''); setArchivePlayers(await readZrvPlayers(bytes, from)); }
    catch (e) { setPreview(null); setArchivePlayers(null); setFileError(t(`st.zrvErr.${e instanceof ZrvError ? e.code : 'damaged'}`)); }
  };
  /** Data Volley file: the file holds two teams, the user says which one is read. */
  const readDvwSide = (file: SideFile, from: TeamSide, chosenSetter?: string) => {
    const otherSide: TeamSide = from === 'home' ? 'away' : 'home';
    try {
      setPreview(file.read(from, chosenSetter)); setIssues([]); setFileError(''); setArchivePlayers(file.players(from));
      // the other team of the file, when it can be read without asking anything more (a scoresheet needs its setter)
      try { setOther({ name: file.names[otherSide], data: file.read(otherSide) }); } catch { setOther(null); }
    }
    catch (e) {
      setPreview(null); setOther(null);
      // A scoresheet does not say who the setter is: asking for it is not an error.
      if (e instanceof DvwError && e.code === 'noSetter') { setFileError(''); setArchivePlayers(file.players(from)); return; }
      setArchivePlayers(null); setFileError(t(`st.dvwErr.${e instanceof DvwError ? e.code : 'damaged'}`));
    }
  };
  /** The side that looks like the chosen team is proposed; the user can change it. */
  const proposeSide = (file: SideFile): TeamSide => {
    const same = (n: string) => !!team && n.trim().toLowerCase() === team.name.trim().toLowerCase();
    return same(file.names.away) && !same(file.names.home) ? 'away' : 'home';
  };
  /** Tiebreak Tech database: the file can hold several games, the user picks one (the module loads only now). */
  const readTiebreakGame = async (bytes: Uint8Array, gameId: number) => {
    try {
      const { readTiebreak } = await import('../import/tiebreak/rotations');
      const file = fromDvw(await readTiebreak(bytes, gameId));
      const from = proposeSide(file);
      setDvw(file); setDvwSide(from); readDvwSide(file, from);
    } catch (err) { setDvw(null); setPreview(null); setArchivePlayers(null); setFileError(t(`st.dvwErr.${err instanceof DvwError ? err.code : 'damaged'}`)); }
  };
  const openTiebreak = async (bytes: Uint8Array) => {
    try {
      const { tiebreakGames } = await import('../import/tiebreak/rotations');
      const games = await tiebreakGames(bytes);
      const gameId = games[0]!.id;
      setSource('tiebreak');
      setTb({ bytes, games, gameId });
      await readTiebreakGame(bytes, gameId);
    } catch (err) { setTb(null); setPreview(null); setArchivePlayers(null); setFileError(t(`st.dvwErr.${err instanceof DvwError ? err.code : 'damaged'}`)); }
  };
  const read = async (text: string) => {
    const r = await readPasted(text);
    setSource('json'); setOther(null);
    if (r.ok) { setPreview(r.data); setIssues([]); } else { setPreview(null); setIssues(r.issues); }
  };
  const statsOf = (id: string): TeamStats | null => (stats[id] ? teamStatsFromData(stats[id]!.data) : null);
  const A = useMemo(() => statsOf(roster.pick.ownTeamId), [stats, roster.pick.ownTeamId]); // eslint-disable-line react-hooks/exhaustive-deps
  const B = useMemo(() => statsOf(roster.pick.oppTeamId), [stats, roster.pick.oppTeamId]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => {
    if (!hasStats(A) || !hasStats(B)) return null;
    const opp = oppStart === '' ? null : (rotationIndexFromSetterPosition(oppStart) as RotationIndex);
    return estimateStarts(A, B, opp, first === 'both' ? 'both' : first === 'own').sort((x, y) => y.setWin - x.setWin);
  }, [A, B, oppStart, first]);
  const rowKey = (r: StartRow): string => `${r.ra0}-${r.aServesFirst}`;
  const selectedRow: StartRow | null = rows ? (rows.find((r) => rowKey(r) === chosen) ?? rows[0] ?? null) : null;
  const startLabel = (r: StartRow): string => t('startText', { n: setterPositionOfRotation(r.ra0), who: r.aServesFirst ? t('firstOwn') : t('firstOpp') });
  const runSpread = () => {
    if (!rows || !selectedRow || !hasStats(A) || !hasStats(B)) return;
    const top = rows[0]!;
    const vs = rowKey(top) !== rowKey(selectedRow) ? top : null;
    setComputing(true);
    // let the screen show "computing" before the work starts
    setTimeout(() => {
      const opp = oppStart === '' ? null : (rotationIndexFromSetterPosition(oppStart) as RotationIndex);
      const result = setWinUncertainty(A, B, vs ? [selectedRow, vs] : [selectedRow], opp, referenceCpOf(A, B), opp === null ? 100 : 150);
      setSpread({ key: rowKey(selectedRow), vs: vs ? rowKey(vs) : null, result });
      setComputing(false);
    }, 20);
  };
  const relText = (r: Reliability): string => t(`st.rel.${r}`);

  const saved = teamId ? stats[teamId] : undefined;
  const savedStats = saved ? teamStatsFromData(saved.data) : null;
  const table = (s: TeamStats) => (
    <div className="table-wrap">
      <table className="starts">
        <caption>{t('st.tableCaption')}</caption>
        <thead><tr>
          <th scope="col">{t('st.rotation')}</th><th scope="col">{t('st.bp')}</th><th scope="col">{t('st.cp')}</th><th scope="col">{t('st.reliability')}</th>
        </tr></thead>
        <tbody>
          {s.rotations.map((r) => (
            <tr key={r.rotation}>
              <th scope="row">{t('rotation', { n: setterPositionOfRotation(r.rotation) })}</th>
              <td>{r.bp.won}/{r.bp.rallies} ({pct(r.rawBp)})</td>
              <td>{r.cp.won}/{r.cp.rallies} ({pct(r.rawCp)})</td>
              <td>{relText(r.reliabilityBp)} / {relText(r.reliabilityCp)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const nameDiffers = preview && team && preview.team.name.trim().toLowerCase() !== team.name.trim().toLowerCase();

  return (
    <div className="stats-view" data-ready={loaded ? '1' : undefined}>
      <div role="tablist" aria-label={t('st.tabs')} className="subtabs">
        {(['data', 'estimate', 'archive'] as Tab[]).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t(`st.tab.${k}`)}</button>
        ))}
      </div>
      <section className="card">
        <h2>{t('st.title')}</h2>
        <p>{t('st.intro')}</p>
        <p className="muted">{t('st.semantics')}</p>
        <TeamPicker />
      </section>

      {tab === 'data' && (
        <>
          {team ? (
            <section className="card import-card" data-view="stats-import">
              <h2>{t('st.importTitle')}</h2>
              <p className="muted">{t('st.importHelp')}</p>
              <label>{t('st.pasteLabel')}
                <textarea rows={4} className="notes" value={pasted} onChange={(e) => setPasted(e.target.value)} />
              </label>
              <div className="buttons">
                <button type="button" className="primary" disabled={!pasted.trim()} onClick={() => void read(pasted)}>{t('st.read')}</button>
                <label className="file">{t('st.chooseFile')}
                  <input type="file" accept=".json,application/json,.txt,.zrv,.dvw,.db,.sqlite,.pdf" onChange={async (e) => {
                    const f = e.target.files?.[0];
                    setFileError(''); setZrvBytes(null); setDvw(null); setTb(null); setSetter(''); setFallback(false);
                    if (!f) return;
                    if (/\.(db|sqlite)$/i.test(f.name)) {
                      if (f.size > 120 * 1024 * 1024) { setFileError(t('st.zrvErr.tooLarge')); return; }
                      await openTiebreak(new Uint8Array(await f.arrayBuffer()));
                      return;
                    }
                    if (/\.pdf$/i.test(f.name)) {
                      if (f.size > 20 * 1024 * 1024) { setFileError(t('st.zrvErr.tooLarge')); return; }
                      setReading(true);
                      try {
                        setSource('referto');
                        const { readRefertoPdf, refertoFile } = await import('../import/referto/rotations');
                        const file = refertoFile(await readRefertoPdf(f));
                        const from = proposeSide(file);
                        setDvw(file); setDvwSide(from); readDvwSide(file, from);
                      } catch (err) { setPreview(null); setArchivePlayers(null); setFallback(true); setFileError(t(`st.dvwErr.${err instanceof DvwError ? err.code : 'refertoFailed'}`)); }
                      finally { setReading(false); }
                      return;
                    }
                    if (/\.dvw$/i.test(f.name)) {
                      if (f.size > 20 * 1024 * 1024) { setFileError(t('st.zrvErr.tooLarge')); return; }
                      try {
                        setSource('dvw');
                        const file = fromDvw(readDvw(new Uint8Array(await f.arrayBuffer())));
                        const from = proposeSide(file);
                        setDvw(file); setDvwSide(from); readDvwSide(file, from);
                      } catch (err) { setPreview(null); setArchivePlayers(null); setFileError(t(`st.dvwErr.${err instanceof DvwError ? err.code : 'damaged'}`)); }
                      return;
                    }
                    if (/\.zrv$/i.test(f.name)) {
                      if (f.size > 120 * 1024 * 1024) { setFileError(t('st.zrvErr.tooLarge')); return; }
                      const bytes = new Uint8Array(await f.arrayBuffer());
                      setZrvBytes(bytes); setSource('zrv'); setOther(null);
                      await readArchive(bytes, zrvSide);
                    } else if (f.size <= 70000) { const text = await f.text(); setPasted(text); await read(text); }
                    else setFileError(t('st.zrvErr.tooLarge'));
                  }} />
                </label>
              </div>
              {zrvBytes && (
                <label>{t('st.zrvSide')}
                  <select value={zrvSide} onChange={(e) => { const v = e.target.value as ZrvSide; setZrvSide(v); void readArchive(zrvBytes, v); }}>
                    <option value="own">{t('st.zrvOwn')}</option>
                    <option value="other">{t('st.zrvOther')}</option>
                  </select>
                </label>
              )}
              {tb && tb.games.length > 1 && (
                <label>{t('st.tbGame')}
                  <select value={tb.gameId} onChange={(e) => { const id = Number(e.target.value); setTb({ ...tb, gameId: id }); void readTiebreakGame(tb.bytes, id); }}>
                    {tb.games.map((g) => <option key={g.id} value={g.id}>{t('st.tbGameOption', { home: g.homeTeamName, away: g.awayTeamName, score: g.score, date: g.date ? `, ${g.date}` : '' })}</option>)}
                  </select>
                </label>
              )}
              {dvw && (
                <label>{t('st.dvwSide')}
                  <select value={dvwSide} onChange={(e) => { const v = e.target.value as TeamSide; setDvwSide(v); setSetter(''); readDvwSide(dvw, v); }}>
                    <option value="home">{dvw.names.home}</option>
                    <option value="away">{dvw.names.away}</option>
                  </select>
                </label>
              )}
              {dvw?.setterChoices && (
                <div>
                  <label>{t('st.setterPick')}
                    <select value={setter} onChange={(e) => { setSetter(e.target.value); readDvwSide(dvw, dvwSide, e.target.value); }}>
                      <option value="">{t('st.setterChoose')}</option>
                      {dvw.setterChoices(dvwSide).map((p) => <option key={p.number} value={p.number}>{`#${p.number}${p.name ? ` ${p.name}` : ''}`}</option>)}
                    </select>
                  </label>
                  <p className="muted">{t('st.setterHelp')}</p>
                </div>
              )}
              {reading && <p role="status">{t('st.refertoReading')}</p>}
              {fileError && (
                <p role="alert">{fileError}{fallback && <> <a href={REFERTO_VOLLEY_URL} target="_blank" rel="noreferrer">{t('st.refertoFallback')}</a></>}</p>
              )}
              <p className="muted">{t('st.refertoNote')}</p>
              {issues.length > 0 && (
                <div role="alert">
                  <p><strong>{t('st.cannotRead')}</strong></p>
                  <ul>{issues.slice(0, 8).map((i, n) => <li key={n}>{t(`st.issue.${i.code}`)}{i.path ? ` (${i.path})` : ''}</li>)}</ul>
                </div>
              )}
              {justSaved && !preview && <p role="status">{t('st.savedOk')}</p>}
              {preview && (
                <div data-view="import-preview">
                  <h3>{t('st.verify')}</h3>
                  <p>{t('st.verifyTeam', { name: preview.team.name, ours: team.name })}{nameDiffers ? ` ${t('st.nameDiffers')}` : ''}</p>
                  <p>{t('st.originImport', { src: `${preview.source.app} ${preview.source.version}` })} - {t('st.sample', { rallies: preview.sample.rallies, sets: preview.sample.sets, matches: preview.sample.matches })}</p>
                  {preview.sample.reconstructed && <p className="muted">{t('st.reconstructed')}</p>}
                  {(preview.sample.excludedRallies ?? 0) > 0 && <p className="muted">{t('st.excluded', { n: preview.sample.excludedRallies ?? 0 })}</p>}
                  {table(teamStatsFromData(preview))}
                  {(zrvBytes || dvw) && archivePlayers && archivePlayers.length > 0 && (() => {
                    const check = compareRosters(archivePlayers, team.players.map((p) => String(p.jersey)));
                    return (
                      <div data-view="roster-check">
                        <h4>{t('st.rosterTitle')}</h4>
                        <p className="muted">{t('st.rosterHelp')}</p>
                        <ul>
                          <li>{t('st.rosterBoth', { n: check.both.length })}</li>
                          {check.onlyArchive.length > 0 && <li>{t('st.rosterOnlyArchive', { list: check.onlyArchive.map((p) => `#${p.number}${p.name ? ` ${p.name}` : ''}`).join(', ') })}</li>}
                          {check.onlyTeam.length > 0 && <li>{t('st.rosterOnlyTeam', { list: check.onlyTeam.map((j) => `#${j}`).join(', ') })}</li>}
                        </ul>
                      </div>
                    );
                  })()}
                  <label>{t('st.playedOn')}
                    <input type="date" value={playedOn} onChange={(e) => setPlayedOnEdit(e.target.value)} />
                  </label>
                  {other && (
                    <label>
                      <input type="checkbox" checked={saveOther} onChange={(e) => setSaveOther(e.target.checked)} /> {t('st.saveOther', { name: other.name })}
                    </label>
                  )}
                  {dup && (
                    <div role="alert" data-view="duplicate">
                      <p><strong>{t('st.dupTitle', { what: dup.map((r) => `${r.playedOn ?? t('st.arch.unknownDate')}, ${r.teamName}`).join('; ') })}</strong></p>
                      <div className="buttons">
                        <button type="button" onClick={() => { if (commit(dup, 'replace')) { setPreview(null); setPasted(''); setOther(null); setJustSaved(true); } }}>{t('st.dupReplace')}</button>
                        <button type="button" onClick={() => { setDup(null); setPreview(null); setPasted(''); setOther(null); }}>{t('st.dupSkip')}</button>
                      </div>
                    </div>
                  )}
                  <div className="buttons">
                    <button type="button" className="primary" onClick={useData}>{t('st.use', { name: team.name })}</button>
                    <button type="button" onClick={() => setPreview(null)}>{t('st.discard')}</button>
                  </div>
                </div>
              )}
            </section>
          ) : (
            <section className="card import-card" data-view="stats-import">
              <h2>{t('st.importTitle')}</h2>
              <p>{t('st.importPick')}</p>
            </section>
          )}

          <section className="card">
            <h2>{t('st.dataFor')}</h2>
            <div role="group" aria-label={t('st.side')} className="buttons">
              <button type="button" aria-pressed={side === 'own'} onClick={() => { setSide('own'); setPreview(null); setIssues([]); }}>{t('lineupOwn')}</button>
              <button type="button" aria-pressed={side === 'opp'} onClick={() => { setSide('opp'); setPreview(null); setIssues([]); }}>{t('lineupOpponent')}</button>
            </div>
            {!team ? <p className="muted">{t('st.pickTeam')}</p> : (
              <>
                <h3>{team.name}</h3>
                {saved && savedStats ? (
                  <>
                    <p>{saved.origin === 'manual' ? t('st.originManual') : t('st.originImport', { src: saved.data.source.app })} - {t('st.sample', { rallies: saved.data.sample.rallies, sets: saved.data.sample.sets, matches: saved.data.sample.matches })}</p>
                    {table(savedStats)}
                    {recordsOfTeam(records, team.id).length > 1 && (
                      <div>
                        <p>{t('st.archiveCount', { total: recordsOfTeam(records, team.id).length, used: saved.matches })}</p>
                        <label>{t('st.period')}
                          <select value={period ?? ''} onChange={(e) => { const v = e.target.value === '' ? null : Number(e.target.value); setPeriod(v); void savePeriod(v); }}>
                            {PERIOD_CHOICES.map((c) => <option key={c ?? 'all'} value={c ?? ''}>{c === null ? t('st.periodAll') : t('st.periodLast', { n: c })}</option>)}
                          </select>
                        </label>
                        <p className="muted">{t('st.periodHelp')}</p>
                      </div>
                    )}
                    <div className="buttons">
                      <button type="button" onClick={async () => setShare(await encodeShareString(saved.data))}>{t('st.makeShare')}</button>
                      <button type="button" onClick={() => { for (const r of recordsOfTeam(records, team.id)) removeMatch(r.id); setShare(''); }}>{t('st.remove')}</button>
                    </div>
                    {share && <textarea readOnly rows={3} aria-label={t('st.shareString')} value={share} className="notes" />}
                  </>
                ) : <p className="muted">{t('st.noData')}</p>}
              </>
            )}
          </section>


          {team && (
            <section className="card">
              <h2>{t('st.manualTitle')}</h2>
              <p className="muted">{t('st.manualHelp')}</p>
              <div className="table-wrap">
                <table className="starts">
                  <thead><tr><th scope="col">{t('st.rotation')}</th>{FIELDS.map((f) => <th key={f} scope="col">{t(`st.f.${f}`)}</th>)}</tr></thead>
                  <tbody>
                    {POSITIONS.map((p) => (
                      <tr key={p}>
                        <th scope="row">{t('rotation', { n: p })}</th>
                        {FIELDS.map((f) => (
                          <td key={f}><input inputMode="numeric" size={4} aria-label={`${t('rotation', { n: p })} ${t(`st.f.${f}`)}`} value={draft[p][f]} onChange={(e) => setDraft({ ...draft, [p]: { ...draft[p], [f]: e.target.value } })} /></td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {manualBad && <p role="alert">{t('st.manualBad')}</p>}
              <div className="buttons">
                <button type="button" className="primary" onClick={() => { const d = draftToData(draft, team.name); if (!d) { setManualBad(true); return; } setManualBad(false); commit([makeRecord(team.id, d, 'manual')], 'replace'); setDraft(emptyDraft()); }}>{t('st.manualSave')}</button>
              </div>
            </section>
          )}
        </>
      )}

      {tab === 'archive' && (
        <StatsArchive records={records} aliases={aliases} teams={roster.teams} focus={[roster.pick.ownTeamId, roster.pick.oppTeamId]} onDelete={removeMatch} onMatch={match} onUnmatch={unmatch} />
      )}

      {tab === 'estimate' && (
        <section className="card" data-view="estimate">
          <h2>{t('st.estimateTitle')}</h2>
          {!rows ? <p>{t('st.notEnough')}</p> : (
            <>
              <div className="controls">
                <label>{t('st.oppStart')}
                  <select value={oppStart} onChange={(e) => setOppStart(e.target.value === '' ? '' : (Number(e.target.value) as CourtPos))}>
                    <option value="">{t('st.oppUnknown')}</option>
                    {POSITIONS.map((p) => <option key={p} value={p}>{t('rotation', { n: p })}</option>)}
                  </select>
                </label>
                <label>{t('st.firstServe')}
                  <select value={first} onChange={(e) => setFirst(e.target.value as typeof first)}>
                    <option value="both">{t('bothServes')}</option>
                    <option value="own">{t('firstOwn')}</option>
                    <option value="opp">{t('firstOpp')}</option>
                  </select>
                </label>
              </div>
              <p className="muted">{t('st.estimateHelp')}</p>
              <div className="table-wrap">
                <table className="starts">
                  <thead><tr>
                    <th scope="col">{t('st.start')}</th><th scope="col">{t('st.setWin')}</th><th scope="col">{t('st.worst')}</th><th scope="col">{t('st.best')}</th><th scope="col">{t('st.reliability')}</th><th scope="col">{t('st.minRallies')}</th>
                  </tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={rowKey(r)} className={selectedRow && rowKey(r) === rowKey(selectedRow) ? 'is-selected' : ''}>
                        <th scope="row"><button type="button" aria-pressed={selectedRow ? rowKey(r) === rowKey(selectedRow) : false} onClick={() => { setChosen(rowKey(r)); setSpread(null); }}>{startLabel(r)}</button></th>
                        <td>{pct(r.setWin)}</td><td>{pct(r.worst)}</td><td>{pct(r.best)}</td><td>{relText(r.reliability)}</td><td>{r.minRallies}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted">{t('st.note')}</p>
              {selectedRow && (
                <div data-view="uncertainty">
                  <h3>{t('st.unc.title', { start: startLabel(selectedRow) })}</h3>
                  <p className="muted">{t('st.unc.help')}</p>
                  <div className="buttons"><button type="button" disabled={computing} onClick={runSpread}>{computing ? t('st.unc.computing') : t('st.unc.run')}</button></div>
                  {spread && spread.key === rowKey(selectedRow) && (() => {
                    const s0 = spread.result.spreads[0]!;
                    return (
                      <div role="status">
                        <p>{t('st.unc.range', { mean: pct(s0.mean), lo: pct(s0.p10), hi: pct(s0.p90), n: spread.result.draws })}</p>
                        {spread.vs && spread.result.firstBetter !== null && (
                          <p>{t('st.unc.versus', { share: pct(spread.result.firstBetter), top: startLabel(rows!.find((r) => rowKey(r) === spread.vs)!) })}</p>
                        )}
                        <p className="muted">{t('st.unc.limits')}</p>
                      </div>
                    );
                  })()}
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
