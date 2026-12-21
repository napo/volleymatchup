// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { MIN_SERVER_TURNS, type RotationRate, type StartCount, type TeamCard } from '../core/stats/team-card';
import type { Team } from '../core/team/team';
import { useApp } from './app-state';

interface Props { card: TeamCard; team: Team | undefined; id: string }

/** The card of a team: observed counts from its archived matches, each line with its sample. */
export function TeamCardView({ card, team, id }: Props) {
  const { t, settings } = useApp();
  const num = (n: number, digits = 1): string => n.toLocaleString(settings.language, { maximumFractionDigits: digits, minimumFractionDigits: digits });
  const rot = (p: number): string => t('rotation', { n: p });
  const rateLine = (r: RotationRate) => (
    <li key={r.setterPosition}>
      {t('teamCardRate', { rot: rot(r.setterPosition), won: r.won, rallies: r.rallies, pct: Math.round(r.rate * 100) })}
      {r.reliability === 'low' && <span className="tag" data-team-card-low="true"> {t('teamCardLowData')}</span>}
    </li>
  );
  const starts = (list: StartCount[], total: number) => (list.length === 0
    ? <p className="muted">{t('teamCardNoStarts')}</p>
    : <ul>{list.map((s) => <li key={s.setterPosition}>{t('teamCardStartLine', { rot: rot(s.setterPosition), sets: s.sets, total })}</li>)}</ul>);
  const nameOf = (number: string): string => {
    const p = team?.players.find((x) => String(x.jersey) === number);
    return p?.label ? ` ${p.label}` : '';
  };
  return (
    <section className="team-card" id={id} aria-label={t('teamCardTitle', { name: team?.name ?? '' })} data-team-card="true">
      <p className="muted">{t('teamCardSample', { matches: card.matches, sets: card.sets, rallies: card.rallies })}</p>
      <div className="team-card-grid">
        <div>
          <h5>{t('teamCardBestReceive')}</h5>
          <ul data-team-card-receive="true">{card.bestReceive.map(rateLine)}</ul>
        </div>
        <div>
          <h5>{t('teamCardWorstServe')}</h5>
          <ul data-team-card-serve="true">{card.worstServe.map(rateLine)}</ul>
        </div>
      </div>
      {card.withSequence === 0 ? <p role="note" data-team-card-no-sequence="true">{t('teamCardNoSequence')}</p> : (
        <div className="team-card-grid">
          <div>
            <h5>{t('teamCardLaps')}</h5>
            <p data-team-card-laps="true">{t('teamCardLapsValue', { n: num(card.lapsPerMatch ?? 0), m: card.withSequence })}</p>
          </div>
          <div>
            <h5>{t('teamCardServers')}</h5>
            {card.servers.length === 0 ? <p className="muted">{t('teamCardNoServers', { n: MIN_SERVER_TURNS })}</p>
              : <ul data-team-card-servers="true">{card.servers.map((s) => <li key={s.number}>{t('teamCardServerLine', { number: s.number, name: nameOf(s.number), avg: num(s.average), turns: s.turns })}</li>)}</ul>}
          </div>
          <div>
            <h5>{t('teamCardStartsServe')}</h5>
            <div data-team-card-starts="serve">{starts(card.startsServe, card.setsServeFirst)}</div>
          </div>
          <div>
            <h5>{t('teamCardStartsReceive')}</h5>
            <div data-team-card-starts="receive">{starts(card.startsReceive, card.setsReceiveFirst)}</div>
          </div>
        </div>
      )}
      {card.withSequence > 0 && card.withSequence < card.matches && <p className="muted">{t('teamCardPartial', { m: card.withSequence, n: card.matches })}</p>}
    </section>
  );
}
