// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { MatchupAnalysis, MatchupOption } from '../core/tactics/conflicts';
import { setterPositionOfRotation } from '../core/rotation/types';
import { useApp } from './app-state';

const SHOWN = 6;

/** True when the matchups put side by side have something the coach should read: a pair that excludes or includes the other, or no start that meets them all. */
export const hasMatchupWarnings = (a: MatchupAnalysis | null): a is MatchupAnalysis => a !== null && (a.exclusive.length > 0 || a.covers.length > 0 || !a.feasible);

/**
 * Athlete-against-athlete requests side by side: which ones exclude or include each other, and, if no start meets them all, every
 * start with the times of each matchup. A block of the "Attenzione" card of the starts: shown only when there is something to say.
 */
export function MatchupConflicts({ analysis: a, label }: { analysis: MatchupAnalysis | null; label: (id: string) => string }) {
  const { t } = useApp();
  if (!hasMatchupWarnings(a)) return null;
  const startText = (o: MatchupOption): string => t('mcStartRow', { a: setterPositionOfRotation(o.start.ra0), b: setterPositionOfRotation(o.start.rb0), who: o.start.aServesFirst ? t('firstOwn') : t('firstOpp') });
  const rows = (list: MatchupOption[]) => list.map((o) => (
    <tr key={`${o.start.ra0}-${o.start.rb0}-${o.start.aServesFirst}`}>
      <th scope="row">{startText(o)}</th>
      {a.ids.map((id) => (
        <td key={id} data-label={label(id)}>{a.serveIds.includes(id) ? t('mcCellPhases', { n: o.seen[id]!.receive + o.seen[id]!.serve }) : t('mcCell', { r: o.seen[id]!.receive, s: o.seen[id]!.serve })} <span className="muted">{o.shortfall[id] === 0 ? `(${t('mcMet')})` : `(${t('mcMiss', { n: o.shortfall[id]! })})`}</span></td>
      ))}
      <td data-label={t('mcMissing')}>{o.total}{o.mustBroken.length > 0 && <> <strong>{t('mcMustBroken', { list: o.mustBroken.map(label).join('; ') })}</strong></>}</td>
    </tr>
  ));
  const table = (list: MatchupOption[]) => (
    <div className="table-scroll">
      <table className="starts stacked matchup-options">
        <thead><tr><th scope="col">{t('mcStart')}</th>{a.ids.map((id) => <th key={id} scope="col">{label(id)}</th>)}<th scope="col">{t('mcMissing')}</th></tr></thead>
        <tbody>{rows(list)}</tbody>
      </table>
    </div>
  );
  const okCount = a.options.filter((o) => o.allMet).length;
  return (
    <div data-view="matchup-conflicts">
      <h3>{t('mcTitle')}</h3>
      <ul className="compat">
        {a.exclusive.map(([x, y]) => <li key={`${x}${y}`}>{t('mcExclusive', { a: label(x), b: label(y) })}</li>)}
        {a.covers.map((c) => <li key={`${c.by}${c.covered}`}>{t('mcCovers', { by: label(c.by), covered: label(c.covered) })}</li>)}
        <li>{a.feasible ? t('mcFeasible', { n: okCount, of: a.options.length }) : <strong>{t('mcInfeasible')}</strong>}</li>
      </ul>
      {!a.feasible && <>
        {table(a.options.slice(0, SHOWN))}
        {a.options.length > SHOWN && <details><summary>{t('mcShowAll', { n: a.options.length })}</summary>{table(a.options)}</details>}
        <p className="muted">{t('mcLegend')}</p>
      </>}
    </div>
  );
}
