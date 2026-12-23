// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useCallback, useEffect, useState } from 'react';
import { setterPositionOfRotation, type CourtPos } from '../core/rotation/types';
import type { MatchupRotationsData, ExchangeIssue } from '../core/stats/exchange';
import { teamStatsFromData, type Reliability, type TeamStats } from '../core/stats/profile';
import { readPasted } from '../exchange/share';
import { isIsoDate, isSameMatch, normName, playedOnOf, type MatchRecord } from '../core/stats/archive';
import { deleteMatch, listMatches, loadAliases, makeRecord, matchName, saveAliases, saveMatch, unmatchName, type Aliases } from '../storage/matches';
import { loadPeriod, PERIOD_CHOICES, savePeriod, type StatsPeriod } from '../storage/stats';
import { StatsArchive } from './StatsArchive';
import { useApp } from './app-state';
import { StatsFileImport } from './StatsFileImport';
import { SyncCard } from './SyncCard';
import { TeamDataTable } from './TeamDataTable';
import { useArchive } from './use-archive';
import { useRoster } from './roster-state';
import { useNav } from './nav';
import { useWeights } from './weights-state';

type Tab = 'data' | 'archive';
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
  const { k } = useWeights();
  const roster = useRoster();
  const [tab, setTab] = useState<Tab>('data');
  const [records, setRecords] = useState<MatchRecord[]>([]);
  const [aliases, setAliases] = useState<Aliases>({});
  const [period, setPeriod] = useState<StatsPeriod>(null);
  const [loaded, setLoaded] = useState(false);
  /** The date typed by the user; null while untouched, and then the date carried by the counts is used. */
  const [playedOnEdit, setPlayedOnEdit] = useState<string | null>(null);
  const [dup, setDup] = useState<MatchRecord[] | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [side, setSide] = useState<'own' | 'opp'>('own');
  const [pasted, setPasted] = useState('');
  const [preview, setPreview] = useState<MatchupRotationsData | null>(null);
  const [issues, setIssues] = useState<ExchangeIssue[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [manualBad, setManualBad] = useState(false);
  /** The team whose typed counts were just archived: said under the button, until the coach types again. */
  const [manualSaved, setManualSaved] = useState<string | null>(null);
  /** The import filled the empty places of my team and the opponent: said next to the names, until the coach picks. */
  const [pickedByFile, setPickedByFile] = useState(false);
  const go = useNav();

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
  const archive = useArchive();
  /** After an import from the files: the archive of this screen and the one of the table read the store again. */
  const reload = useCallback(() => {
    void Promise.all([listMatches(), loadAliases()]).then(([r, a]) => { setRecords(r); setAliases(a); });
    archive.reload();
  }, [archive]);
  // a new reading starts clean; the confirmation of a save stays after the preview is closed
  useEffect(() => { setPlayedOnEdit(null); if (preview) { setJustSaved(false); setDup(null); } }, [preview]);
  const playedOn = playedOnEdit ?? (preview ? (playedOnOf(preview) ?? '') : '');
  /** The table of the teams reads the store, not this screen: it reads again once the writes have landed (not before). */
  const reloadAfter = (writes: readonly Promise<unknown>[]): void => { void Promise.all(writes).then(() => archive.reload(), () => archive.reload()); };

  const teamId = side === 'own' ? roster.pick.ownTeamId : roster.pick.oppTeamId;
  const team = roster.teams.find((x) => x.id === teamId) ?? null;
  /** Puts matches in the archive. The screen is updated at once and the store follows. A match that is already there (same day,
   *  name and counts) is not added twice: with 'ask' the user is asked, with 'replace' it takes the place of the other. */
  const commit = (recs: MatchRecord[], onDup: 'ask' | 'replace'): boolean => {
    const dups: MatchRecord[] = [];
    const writes: Promise<unknown>[] = [];
    let next = records;
    for (const r of recs) {
      const same = next.find((m) => m.id !== r.id && isSameMatch(m, r));
      if (same && onDup === 'ask') { dups.push(r); continue; }
      if (same) { next = next.filter((m) => m.id !== same.id); writes.push(deleteMatch(same.id)); }
      next = [...next.filter((m) => m.id !== r.id), r];
      writes.push(saveMatch(r));
    }
    reloadAfter(writes);
    setRecords(next);
    setDup(dups.length ? dups : null);
    return dups.length === 0;
  };
  /** The user decides that a name written in a file is a team of MatchUp. */
  const match = (name: string, teamId: string) => {
    const key = normName(name);
    setAliases((cur) => ({ ...cur, [key]: teamId }));
    setRecords((cur) => cur.map((m) => (m.teamId === null && normName(m.teamName) === key ? { ...m, teamId } : m)));
    reloadAfter([matchName(name, teamId)]);
  };
  const unmatch = (name: string) => {
    const key = normName(name);
    const teamId = aliases[key];
    setAliases((cur) => { const { [key]: _gone, ...rest } = cur; return rest; });
    setRecords((cur) => cur.map((m) => (teamId && m.teamId === teamId && normName(m.teamName) === key && m.source !== 'manual' ? { ...m, teamId: null } : m)));
    reloadAfter([unmatchName(name)]);
  };
  /** Deletes matches. A name of a file that no match carries any more loses its match with a team too: it would only be noise in the
   *  list of names, and a new import proposes the team again from the name. */
  const removeMatches = (ids: readonly string[]) => {
    const gone = new Set(ids);
    const left = records.filter((m) => !gone.has(m.id));
    const names = new Set(left.map((m) => normName(m.teamName)));
    const removedNames = new Set(records.filter((m) => gone.has(m.id)).map((m) => normName(m.teamName)));
    const orphan = (key: string) => removedNames.has(key) && !names.has(key);
    setRecords((cur) => cur.filter((m) => !gone.has(m.id)));
    reloadAfter(ids.map((id) => deleteMatch(id)));
    setAliases((cur) => Object.fromEntries(Object.entries(cur).filter(([key]) => !orphan(key))));
    // the stored names too, also the ones this screen has not read yet
    void loadAliases().then((stored) => { if (Object.keys(stored).some(orphan)) void saveAliases(Object.fromEntries(Object.entries(stored).filter(([key]) => !orphan(key)))); });
  };
  const removeMatch = (id: string) => removeMatches([id]);
  const useData = () => {
    if (!preview || !team) return;
    const date = isIsoDate(playedOn) ? playedOn : null;
    match(preview.team.name, team.id);
    if (commit([makeRecord(team.id, preview, 'json', { playedOn: date })], 'ask')) { setPreview(null); setPasted(''); setJustSaved(true); }
  };
  const read = async (text: string) => {
    const r = await readPasted(text);
    if (r.ok) { setPreview(r.data); setIssues([]); } else { setPreview(null); setIssues(r.issues); }
  };
  const relText = (r: Reliability): string => t(`st.rel.${r}`);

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
        {(['data', 'archive'] as Tab[]).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} aria-pressed={tab === k} onClick={() => setTab(k)}>{t(`st.tab.${k}`)}</button>
        ))}
      </div>
      {tab === 'data' && (
        <>
          <section className="card">
            <h2>{t('st.title')}</h2>
            <p>{t('st.intro')}</p>
            <p className="muted">{t('st.semantics')}</p>
          </section>
          <section className="card import-card" data-view="stats-import">
            <h2>{t('st.importTitle')}</h2>
            <StatsFileImport onImported={reload} onPicked={() => setPickedByFile(true)} />
            <TeamDataTable teams={roster.teams} championships={archive.championships} recordsFor={archive.recordsFor} statsFor={archive.statsFor}
              ownId={roster.pick.ownTeamId} oppId={roster.pick.oppTeamId} {...(roster.pick.ownChampionships ? { ownChampionships: roster.pick.ownChampionships } : {})} {...(roster.pick.oppChampionships ? { oppChampionships: roster.pick.oppChampionships } : {})}
              onPick={(p) => { setPickedByFile(false); roster.setPick(p); }} {...(pickedByFile ? { pickedNote: t('teamDataPickedByFile') } : {})} />
            {loaded && records.length === 0 && <p role="note">{t('st.noArchive')}</p>}
            {records.length > 1 && (
              <div>
                <label>{t('st.period')}
                  <select value={period ?? ''} onChange={(e) => { const v = e.target.value === '' ? null : Number(e.target.value); setPeriod(v); void savePeriod(v).then(reload); }}>
                    {PERIOD_CHOICES.map((c) => <option key={c ?? 'all'} value={c ?? ''}>{c === null ? t('st.periodAll') : t('st.periodLast', { n: c })}</option>)}
                  </select>
                </label>
                <p className="muted">{t('st.periodHelp')}</p>
              </div>
            )}
          </section>

          <details className="card" data-view="stats-other-ways">
            <summary>{t('st.otherWays')}</summary>
            <p className="muted">{t('st.otherWaysHelp')}</p>
            <div role="group" aria-label={t('st.side')} className="buttons">
              <button type="button" aria-pressed={side === 'own'} onClick={() => { setSide('own'); setPreview(null); setIssues([]); }}>{t('lineupOwn')}</button>
              <button type="button" aria-pressed={side === 'opp'} onClick={() => { setSide('opp'); setPreview(null); setIssues([]); }}>{t('lineupOpponent')}</button>
            </div>
            {!team ? <p className="muted" data-stats-pick-team="true">{t(roster.teams.length === 0 ? 'st.pickTeamNone' : 'st.pickTeam')} <button type="button" className="text-link" onClick={() => go('teams')}>{t('goTeams')}</button></p> : (
              <>
                <h3>{team.name}</h3>
                <label>{t('st.pasteLabel')}
                  <textarea rows={4} className="notes" value={pasted} onChange={(e) => setPasted(e.target.value)} />
                </label>
                <div className="buttons">
                  <button type="button" className="primary" disabled={!pasted.trim()} onClick={() => void read(pasted)}>{t('st.read')}</button>
                </div>
                {issues.length > 0 && (
                  <div role="alert">
                    <p><strong>{t('st.cannotRead')}</strong></p>
                    <ul>{issues.slice(0, 8).map((i, n) => <li key={n}>{t(`st.issue.${i.code}`)}{i.path ? ` (${i.path})` : ''}</li>)}</ul>
                  </div>
                )}
                {justSaved && !preview && <p role="status">{t('st.savedOk')}</p>}
                {preview && (
                  <div data-view="import-preview">
                    <h4>{t('st.verify')}</h4>
                    <p>{t('st.verifyTeam', { name: preview.team.name, ours: team.name })}{nameDiffers ? ` ${t('st.nameDiffers')}` : ''}</p>
                    <p>{t('st.originImport', { src: `${preview.source.app} ${preview.source.version}` })} - {t('st.sample', { rallies: preview.sample.rallies, sets: preview.sample.sets, matches: preview.sample.matches })}</p>
                    {table(teamStatsFromData(preview, k))}
                    <label>{t('st.playedOn')}
                      <input type="date" value={playedOn} onChange={(e) => setPlayedOnEdit(e.target.value)} />
                    </label>
                    {dup && (
                      <div role="alert" data-view="duplicate">
                        <p><strong>{t('st.dupTitle', { what: dup.map((r) => `${r.playedOn ?? t('st.arch.unknownDate')}, ${r.teamName}`).join('; ') })}</strong></p>
                        <div className="buttons">
                          <button type="button" onClick={() => { if (commit(dup, 'replace')) { setPreview(null); setPasted(''); setJustSaved(true); } }}>{t('st.dupReplace')}</button>
                          <button type="button" onClick={() => { setDup(null); setPreview(null); setPasted(''); }}>{t('st.dupSkip')}</button>
                        </div>
                      </div>
                    )}
                    <div className="buttons">
                      <button type="button" className="primary" onClick={useData}>{t('st.use', { name: team.name })}</button>
                      <button type="button" onClick={() => setPreview(null)}>{t('st.discard')}</button>
                    </div>
                  </div>
                )}
                <h4>{t('st.manualTitle')}</h4>
                <p className="muted">{t('st.manualHelp')}</p>
                <div className="table-wrap">
                  <table className="starts stacked manual-counts" data-table="manual-counts">
                    <thead><tr><th scope="col">{t('st.rotation')}</th>{FIELDS.map((f) => <th key={f} scope="col">{t(`st.f.${f}`)}</th>)}</tr></thead>
                    <tbody>
                      {POSITIONS.map((p) => (
                        <tr key={p}>
                          <th scope="row">{t('rotation', { n: p })}</th>
                          {FIELDS.map((f) => (
                            <td key={f} data-label={t(`st.f.${f}`)}><input inputMode="numeric" size={4} aria-label={`${t('rotation', { n: p })} ${t(`st.f.${f}`)}`} value={draft[p][f]} onChange={(e) => { setManualSaved(null); setDraft({ ...draft, [p]: { ...draft[p], [f]: e.target.value } }); }} /></td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {manualBad && <p role="alert">{t('st.manualBad')}</p>}
                <div className="buttons">
                  <button type="button" className="primary" onClick={() => { const d = draftToData(draft, team.name); if (!d) { setManualBad(true); setManualSaved(null); return; } setManualBad(false); commit([makeRecord(team.id, d, 'manual')], 'replace'); setDraft(emptyDraft()); setManualSaved(team.name); }}>{t('st.manualSave')}</button>
                </div>
                {manualSaved && <p role="status" data-manual-saved="true">{t('st.manualSaved', { team: manualSaved, champ: t('teamDataNoChamp') })}</p>}
              </>
            )}
          </details>
        </>
      )}

      {tab === 'archive' && (
        <StatsArchive records={records} aliases={aliases} teams={roster.teams} focus={[roster.pick.ownTeamId, roster.pick.oppTeamId]} onDelete={removeMatch} onDeleteMany={removeMatches} onMatch={match} onUnmatch={unmatch} />
      )}
      {/* after the matches: who opens this tab comes for them, the copy in the cloud is a thing apart */}
      {tab === 'archive' && <SyncCard />}

    </div>
  );
}
