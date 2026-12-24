// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { useMemo, useState } from 'react';
import { netPairs } from '../core/court/netpairs';
import { ALL_ROLES, ROTATING_ROLES, sequenceOf } from '../core/roles';
import type { Role } from '../core/roles';
import type { CourtPos } from '../core/rotation/types';
import { MOMENTS, resolveScheme } from '../core/schemes/schemes';
import type { CustomScheme, Layout, Moment, SchemeChoice } from '../core/schemes/schemes';
import { duplicateLineup, lineupFromRoster, lineupIssues, makeId } from '../core/team/team';
import type { Lineup } from '../core/team/team';
import { HowToRead } from './HowToRead';
import type { Orientation } from '../render/court/scene';
import { sceneToSvg } from '../render/svg';
import { useApp } from './app-state';
import { CourtStage } from './CourtStage';
import { buildCourt, playerName, systemOfSide } from './court-model';
import type { Selection } from './court-model';
import { sidesOf, useRoster, useSideNames } from './roster-state';
import { useNav } from './nav';

const POSITIONS: readonly CourtPos[] = [1, 2, 3, 4, 5, 6];

export function LineupsView() {
  const { t } = useApp();
  const roster = useRoster();
  const names = useSideNames({ own: t('courtOwnName'), opp: t('courtOppName') });
  const { teams, lineups, schemes, pick, setPick } = roster;
  const go = useNav();
  // The lineup or the scheme whose delete button was pressed: the second tap deletes (work made by hand is not lost by a slip).
  const [asking, setAsking] = useState<string | null>(null);
  const [ownSetter, setOwnSetter] = useState<CourtPos | null>(null);
  const [oppSetter, setOppSetter] = useState<CourtPos>(1);
  const [aServes, setAServes] = useState(false);
  const [showOpp, setShowOpp] = useState(true);
  const [moment, setMoment] = useState<Moment>('start');
  const [orientation, setOrientation] = useState<Orientation>('horizontal');
  const [liberoOn, setLiberoOn] = useState(true);
  const [captions, setCaptions] = useState(true);
  const [pairsOn, setPairsOn] = useState(true);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<{ key: string; layout: Layout } | null>(null);
  const [activeSchemeId, setActiveSchemeId] = useState('');
  const [schemeName, setSchemeName] = useState('');
  const [saved, setSaved] = useState(false);
  /** The lineup just deleted, to say it: when it was the only one a new one is made from the roster and the screen looks the same. */
  const [deleted, setDeleted] = useState<{ name: string; remade: boolean } | null>(null);

  const { own, opp } = sidesOf(roster, ownSetter, oppSetter);
  const roleCode = (r: Role): string => t(`role.${r}`);
  const roleName = (r: Role): string => t(r === 'opposite' && systemOfSide(own) !== '5-1' ? 'roleName.setter2' : `roleName.${r}`);
  const ownTeam = own.team; const ownLineup = own.lineup;
  const ownLineups = lineups.filter((l) => l.teamId === ownTeam?.id);
  const oppLineups = lineups.filter((l) => l.teamId === opp.team?.id);
  const sa = own.setterPosition;

  const actionLabel = (c: SchemeChoice): string => {
    if (c.view === 'reception') return t('action.reception');
    if (c.view === 'attack') return t('action.attack');
    if (c.view === 'block') return t('action.block');
    if (c.view === 'defense') return c.context === 'afterReception' ? t('action.defense') : t('action.serveDefense');
    return '';
  };
  // Our scheme for this moment (the one that can be customised) and the custom schemes that fit it.
  const baseBuild = buildCourt({ moment, aServes, own, opp: null, orientation, liberoOn, captions, pairsOn, selection: null, labels: { ownName: '', oppName: '', tag: () => '', action: () => '', roleCode, title: '', description: '' } });
  const ownChoice = baseBuild.plan.A;
  const editable = ownChoice.view === 'reception' || ownChoice.view === 'defense';
  const candidates = schemes.filter((s) => s.view === ownChoice.view && (ownChoice.view !== 'defense' || s.context === ownChoice.context));
  const active = candidates.find((s) => s.id === activeSchemeId) ?? null;
  const draftKey = `${ownChoice.view}|${ownChoice.context ?? ''}|${sa}|${aServes}`;
  const draftLayout = editing && draft?.key === draftKey ? draft.layout : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: own and opp are rebuilt on every render, so the memo keys on their fields instead
  const built = useMemo(() => buildCourt({
    moment, aServes, own, opp: showOpp ? opp : null, orientation, liberoOn, captions, pairsOn, selection, custom: active, draft: draftLayout,
    labels: { ownName: names.own, oppName: names.opp, tag: (n) => t('inRotation', { n }), action: actionLabel, roleCode, title: t('courtTitle'), description: t('courtDescription') },
  }), [moment, aServes, own.team, own.lineup, own.setterPosition, opp.team, opp.lineup, opp.setterPosition, showOpp, orientation, liberoOn, captions, pairsOn, selection, active, draftLayout, t]);
  const resolvedOwn = resolveScheme({ ...ownChoice, custom: active }, sa, sequenceOf(ownLineup), systemOfSide(own));

  const toggle = (s: Selection): void => setSelection((cur) => (cur?.side === s.side && cur.role === s.role ? null : s));
  const saveCustom = (): void => {
    if (!draft || draft.key !== draftKey || (ownChoice.view !== 'reception' && ownChoice.view !== 'defense')) return;
    const scheme: CustomScheme = {
      id: active?.id ?? makeId(), name: schemeName.trim() || active?.name || t('schemeEdit'), view: ownChoice.view,
      ...(ownChoice.view === 'defense' ? { context: ownChoice.context ?? 'afterServe' } : {}),
      layouts: { ...(active?.layouts ?? {}), [sa]: draft.layout }, updatedAt: new Date().toISOString(),
    };
    roster.putScheme(scheme);
    setActiveSchemeId(scheme.id);
    setSaved(true);
  };

  const issues = ownTeam && ownLineup ? lineupIssues(ownTeam, ownLineup) : [];
  // an edit by the coach: the lineup is his from now on, MatchUp no longer remakes it
  const setLineup = (next: Lineup): void => { const { auto: _auto, ...mine } = next; roster.putLineup(mine); };
  const pairs = showOpp ? netPairs(sa, oppSetter, sequenceOf(ownLineup), sequenceOf(opp.lineup)) : [];
  const nameA = (r: Role): string => playerName(own, r, roleCode);
  const nameB = (r: Role): string => playerName(opp, r, roleCode);
  const teamSelect = (value: string, onPick: (v: string) => void, label: string) => (
    <label>{label}
      <select value={value} onChange={(e) => { onPick(e.target.value); setSelection(null); }}>
        <option value="">{t('lineupNoTeam')}</option>
        {teams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
    </label>
  );
  const setterSelect = (value: CourtPos, set: (p: CourtPos) => void, label: string) => (
    <label>{label}
      <select value={value} onChange={(e) => { set(Number(e.target.value) as CourtPos); setSelection(null); }}>
        {POSITIONS.map((p) => <option key={p} value={p}>{t('rotation', { n: p })}</option>)}
      </select>
    </label>
  );

  return (
    <div className="lineups-view">
      <section className="card">
        <h2>{t('lineupsTitle')}</h2>
        <p className="muted" data-lineups-intro="true">{t('lineupsIntro')}</p>
        {teams.length === 0 && <p className="muted" data-lineup-need-team="true">{t('lineupNeedTeam')} <button type="button" className="text-link" onClick={() => go('teams')}>{t('goTeams')}</button></p>}
        <div className="controls">
          {teamSelect(pick.ownTeamId, (v) => { setDeleted(null); setPick({ ownTeamId: v, ownLineupId: '' }); }, t('lineupOwn'))}
          {ownTeam && (
            <label>{t('lineupSelect')}
              <select value={ownLineup?.id ?? ''} onChange={(e) => setPick({ ownLineupId: e.target.value })}>
                {ownLineups.length === 0 && <option value="">{t('lineupNoLineup')}</option>}
                {ownLineups.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </label>
          )}
          {setterSelect(sa, setOwnSetter, t('courtOwnSetter'))}
        </div>
        {ownTeam && (
          <div className="buttons">
            <button type="button" onClick={() => { const l = lineupFromRoster(ownTeam, `${ownTeam.name} ${ownLineups.length + 1}`); setLineup(l); setPick({ ownLineupId: l.id }); }}>{t('lineupNew')}</button>
            {ownLineup && <button type="button" onClick={() => { const l = duplicateLineup(ownLineup, `${ownLineup.name} (2)`); setLineup(l); setPick({ ownLineupId: l.id }); }}>{t('lineupDuplicate')}</button>}
            {ownLineup && (asking !== `lineup:${ownLineup.id}`
              ? <button type="button" onClick={() => { setDeleted(null); setAsking(`lineup:${ownLineup.id}`); }} data-lineup-delete="true">{t('lineupDelete')}</button>
              : <>
                <button type="button" className="danger" onClick={() => { setDeleted({ name: ownLineup.name, remade: ownLineups.length === 1 }); roster.removeLineup(ownLineup.id); setPick({ ownLineupId: '' }); setAsking(null); }} data-lineup-delete-confirm="true">{t('confirmDeleteLineup')}</button>
                <button type="button" onClick={() => setAsking(null)}>{t('teamNewCancel')}</button>
              </>)}
          </div>
        )}
        {deleted && <p role="status" data-lineup-deleted="true">{t(deleted.remade ? 'lineupDeletedRemade' : 'lineupDeleted', { name: deleted.name })}</p>}
        {ownTeam && ownLineup && (
          <details open>
            <summary>{ownLineup.name}</summary>
            <div className="controls">
              <label>{t('lineupName')}<input value={ownLineup.name} onChange={(e) => setLineup({ ...ownLineup, name: e.target.value })} /></label>
              {ALL_ROLES.map((r) => (
                <label key={r}>{t('lineupAssign', { role: roleName(r) })}
                  <select value={ownLineup.assignment[r] ?? ''} onChange={(e) => {
                    const assignment = { ...ownLineup.assignment };
                    if (e.target.value) assignment[r] = e.target.value; else delete assignment[r];
                    setLineup({ ...ownLineup, assignment });
                  }}>
                    <option value="">{t('lineupUnassigned')}</option>
                    {ownTeam.players.map((p) => <option key={p.id} value={p.id}>#{p.jersey} {p.label}</option>)}
                  </select>
                </label>
              ))}
              {setterSelect(ownLineup.setterPosition, (p) => { setLineup({ ...ownLineup, setterPosition: p }); setOwnSetter(p); }, t('lineupSetter'))}
              <p className="muted" data-lineup-system="true">{t('lineupSystemFromTeam', { system: ownLineup.system, sequence: t(`sequenceShort.${sequenceOf(ownLineup)}`) })}</p>
              <HowToRead label={t('systemHelpLabel')} text={t('systemHelp')} />
            </div>
            {ownLineup.system !== '5-1' && <p className="muted" role="status">{t(`systemNote.${ownLineup.system}`)}</p>}
            <p className="muted">{t('lineupSaveNote')}</p>
            {issues.length > 0 && (
              <ul className="issues" role="status">
                {issues.map((i, n) => (
                  <li key={n}>
                    {i.kind === 'missingRole' && t('issueMissingRole', { role: roleName(i.role) })}
                    {i.kind === 'unknownPlayer' && t('issueUnknownPlayer', { role: roleName(i.role) })}
                    {i.kind === 'duplicatePlayer' && t('issueDuplicatePlayer')}
                    {i.kind === 'duplicateJersey' && t('issueDuplicateJersey', { n: i.jersey })}
                  </li>
                ))}
              </ul>
            )}
          </details>
        )}
        <div className="controls">
          <label className="check"><input type="checkbox" checked={showOpp} onChange={(e) => setShowOpp(e.target.checked)} />{t('courtOpponentOn')}</label>
          {showOpp && teamSelect(pick.oppTeamId, (v) => setPick({ oppTeamId: v, oppLineupId: '' }), t('lineupOpponent'))}
          {showOpp && opp.team && (
            <label>{t('lineupSelect')}
              <select value={opp.lineup?.id ?? ''} onChange={(e) => setPick({ oppLineupId: e.target.value })}>
                {oppLineups.length === 0 && <option value="">{t('lineupNoLineup')}</option>}
                {oppLineups.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </label>
          )}
          {showOpp && setterSelect(oppSetter, setOppSetter, t('courtOppSetter'))}
        </div>
        {/* a lineup made before the roster had its roles (letters on the court instead of numbers): made again, and kept in step */}
        <div className="buttons">
          {(['own', 'opp'] as const).map((side) => {
            const m = side === 'own' ? own : opp;
            if (!m.team || !m.lineup || m.team.players.length === 0 || (side === 'opp' && !showOpp)) return null;
            const team = m.team, lineup = m.lineup;
            return (
              <button key={side} type="button" onClick={() => { const f = lineupFromRoster(team, lineup.name); roster.putLineup({ ...lineup, assignment: f.assignment, setterPosition: f.setterPosition, auto: true }); if (side === 'own') setOwnSetter(f.setterPosition); }} data-lineup-remake={side}>
                {t('lineupRemake', { team: team.name })}
              </button>
            );
          })}
        </div>
      </section>

      <section className="card">
        <h2>{t('courtTitle')}</h2>
        <div className="controls">
          <div role="group" aria-label={t('momentLabel')} className="segmented wrap">
            {MOMENTS.map((m) => <button key={m} type="button" aria-pressed={moment === m} onClick={() => { setMoment(m); setEditing(false); setActiveSchemeId(''); }}>{t(`moment.${m}`)}</button>)}
          </div>
          {/* the two names alone read as "which team to show": the question is written in front of them */}
          <div className="field-group">
            <span id="lineup-serves-label" className="muted">{t('lineupServes')}</span>
            <div role="group" aria-labelledby="lineup-serves-label" className="segmented">
              <button type="button" aria-pressed={aServes} onClick={() => { setAServes(true); setEditing(false); setActiveSchemeId(''); }}>{names.own}</button>
              <button type="button" aria-pressed={!aServes} onClick={() => { setAServes(false); setEditing(false); setActiveSchemeId(''); }}>{names.opp}</button>
            </div>
          </div>
          <div role="group" aria-label={t('orientation')} className="segmented">
            <button type="button" aria-pressed={orientation === 'vertical'} onClick={() => setOrientation('vertical')}>{t('orientVertical')}</button>
            <button type="button" aria-pressed={orientation === 'horizontal'} onClick={() => setOrientation('horizontal')}>{t('orientHorizontal')}</button>
          </div>
        </div>
        <p className="muted" data-system-sequence="true">
          {names.own}: {ownLineup?.system ?? ownTeam?.system ?? '5-1'}, {t(`sequenceShort.${sequenceOf(ownLineup)}`)}
          {showOpp && <> - {names.opp}: {opp.lineup?.system ?? opp.team?.system ?? '5-1'}, {t(`sequenceShort.${sequenceOf(opp.lineup)}`)}</>}
        </p>
        <div className="controls">
          <label className="check"><input type="checkbox" checked={liberoOn} onChange={(e) => setLiberoOn(e.target.checked)} />{t('courtLibero')}</label>
          <label className="check"><input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} />{t('courtCaptions')}</label>
          <label className="check"><input type="checkbox" checked={pairsOn} onChange={(e) => setPairsOn(e.target.checked)} />{t('courtPairs')}</label>
        </div>
        <CourtStage
          svg={sceneToSvg(built.scene)} orientation={orientation} label={t('courtDescription')} editing={editing && editable}
          onToggle={(side, role) => toggle({ side, role })}
          onMove={(role, spot) => { setSaved(false); setDraft((cur) => ({ key: draftKey, layout: { ...(cur?.key === draftKey ? cur.layout : resolvedOwn.layout), [role]: spot } })); }}
        />
        <p className="muted">{t('courtSelectHint')} {t('courtMarks')}</p>
        <div className="buttons" aria-label={t('courtSelectHint')}>
          {ROTATING_ROLES.map((r) => <button key={`A${r}`} type="button" aria-pressed={selection?.side === 'A' && selection.role === r} onClick={() => toggle({ side: 'A', role: r })}>{nameA(r)}</button>)}
          {showOpp && ROTATING_ROLES.map((r) => <button key={`B${r}`} type="button" aria-pressed={selection?.side === 'B' && selection.role === r} onClick={() => toggle({ side: 'B', role: r })}>{t('opponentShort')}: {nameB(r)}</button>)}
          {selection && <button type="button" onClick={() => setSelection(null)}>{t('courtClear')}</button>}
        </div>
        {selection && <p role="status">{t('courtSelected', { name: selection.side === 'A' ? nameA(selection.role) : nameB(selection.role) })}</p>}
      </section>

      <section className="card">
        <h2>{actionLabel(ownChoice) || t(`moment.${moment}`)}</h2>
        <p>{editable ? (resolvedOwn.source === 'custom' ? t('schemeCustom', { name: resolvedOwn.name ?? '' }) : t('schemeStandard')) : t('schemeFollowsRule')}</p>
        {editable ? (
          <>
            {candidates.length > 0 && (
              <div className="controls">
                <label>{t('schemeUse')}
                  <select value={active?.id ?? ''} onChange={(e) => { setActiveSchemeId(e.target.value); setDraft(null); }}>
                    <option value="">{t('schemeUseStandard')}</option>
                    {candidates.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
                {active && (asking !== `scheme:${active.id}`
                  ? <button type="button" onClick={() => setAsking(`scheme:${active.id}`)} data-scheme-delete="true">{t('schemeDelete')}</button>
                  : <>
                    <button type="button" className="danger" onClick={() => { roster.removeScheme(active.id); setActiveSchemeId(''); setAsking(null); }} data-scheme-delete-confirm="true">{t('confirmDeleteScheme')}</button>
                    <button type="button" onClick={() => setAsking(null)}>{t('teamNewCancel')}</button>
                  </>)}
              </div>
            )}
            <div className="buttons">
              <button type="button" aria-pressed={editing} onClick={() => { setEditing((v) => !v); setDraft(null); setSaved(false); }}>{editing ? t('schemeStop') : t('schemeEdit')}</button>
              {editing && <button type="button" onClick={() => { setDraft(null); setSaved(false); }}>{t('schemeReset')}</button>}
            </div>
            {editing && (
              <div className="controls">
                <p className="muted">{t('schemeEditHint')}</p>
                <label>{t('schemeName')}<input value={schemeName} onChange={(e) => setSchemeName(e.target.value)} /></label>
                <button type="button" className="primary" disabled={!draft || draft.key !== draftKey} onClick={saveCustom}>{t('schemeSave')}</button>
              </div>
            )}
            {saved && <p role="status">{t('schemeSaved')}</p>}
          </>
        ) : <p className="muted">{t('schemeOnlyEditable')}</p>}
      </section>

      <section className="card">
        <h2>{t('netPairsTitle')}</h2>
        <p className="muted">{t('netPairsNote')}</p>
        {!showOpp ? <p>{t('netNeedOpponent')}</p> : (
          <ul className="pairs">
            {pairs.map((p) => (
              <li key={p.netA}>
                {t('netPairItem', { na: p.netA, a: nameA(p.a.role), nb: p.netB, b: nameB(p.b.role) })}
                {p.a.isSetter && <strong> ({t('netSetterBlocks')}: {names.own})</strong>}
                {p.b.isSetter && <strong> ({t('netSetterBlocks')}: {names.opp})</strong>}
                {p.setterVsHitter && <span className="muted"> - {t('netSetterVsHitter')}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
