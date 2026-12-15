// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Filter, TacticsContext } from '../core/tactics/evaluate';
import { analyzeMatchups } from '../core/tactics/conflicts';
import type { MatchupOption } from '../core/tactics/conflicts';
import { setterPositionOfRotation } from '../core/rotation/types';
import type { Intent } from '../core/tactics/types';
import { useApp } from './app-state';
import { useMemo } from 'react';

const SHOWN = 6;

/** Athlete-against-athlete requests side by side: which ones exclude or include each other, and, if no start meets them all, every start with the times of each matchup. */
export function MatchupConflicts({ intents, ctx, filter, label }: { intents: readonly Intent[]; ctx: TacticsContext; filter: Filter; label: (id: string) => string }) {
  const { t } = useApp();
  const a = useMemo(() => analyzeMatchups(intents, ctx, filter), [intents, ctx, filter]);
  if (!a) return null;
  const startText = (o: MatchupOption): string => t('mcStartRow', { a: setterPositionOfRotation(o.start.ra0), b: setterPositionOfRotation(o.start.rb0), who: o.start.aServesFirst ? t('firstOwn') : t('firstOpp') });
  const rows = (list: MatchupOption[]) => list.map((o) => (
    <tr key={`${o.start.ra0}-${o.start.rb0}-${o.start.aServesFirst}`}>
      <th scope="row">{startText(o)}</th>
      {a.ids.map((id) => (
        <td key={id}>{a.serveIds.includes(id) ? t('mcCellPhases', { n: o.seen[id]!.receive + o.seen[id]!.serve }) : t('mcCell', { r: o.seen[id]!.receive, s: o.seen[id]!.serve })} <span className="muted">{o.shortfall[id] === 0 ? `(${t('mcMet')})` : `(${t('mcMiss', { n: o.shortfall[id]! })})`}</span></td>
      ))}
      <td>{o.total}{o.mustBroken.length > 0 && <> <strong>{t('mcMustBroken', { list: o.mustBroken.map(label).join('; ') })}</strong></>}</td>
    </tr>
  ));
  const table = (list: MatchupOption[]) => (
    <div className="table-scroll">
      <table className="starts matchup-options">
        <thead><tr><th scope="col">{t('mcStart')}</th>{a.ids.map((id) => <th key={id} scope="col">{label(id)}</th>)}<th scope="col">{t('mcMissing')}</th></tr></thead>
        <tbody>{rows(list)}</tbody>
      </table>
    </div>
  );
  const okCount = a.options.filter((o) => o.allMet).length;
  return (
    <section className="card" data-view="matchup-conflicts" aria-live="polite">
      <h2>{t('mcTitle')}</h2>
      <ul className="compat">
        {a.exclusive.map(([x, y]) => <li key={`${x}${y}`}>{t('mcExclusive', { a: label(x), b: label(y) })}</li>)}
        {a.covers.map((c) => <li key={`${c.by}${c.covered}`}>{t('mcCovers', { by: label(c.by), covered: label(c.covered) })}</li>)}
        <li role={a.feasible ? undefined : 'alert'}>{a.feasible ? t('mcFeasible', { n: okCount, of: a.options.length }) : t('mcInfeasible')}</li>
      </ul>
      {!a.feasible && <>
        {table(a.options.slice(0, SHOWN))}
        {a.options.length > SHOWN && <details><summary>{t('mcShowAll', { n: a.options.length })}</summary>{table(a.options)}</details>}
        <p className="muted">{t('mcLegend')}</p>
      </>}
    </section>
  );
}
