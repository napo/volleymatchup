<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# Tactical engine

Section **Tactics**. It compares the 72 theoretical starts with what the coach asks for. It uses **geometry only**: the 12 phases, the lineups and the net matchups. By itself it uses no statistics (the data enter only through the phase weighting and the combined criteria below) and it never decides: the final choice is the coach's, and no start is selected until the coach taps one.

Code: `src/core/tactics/` (pure TypeScript), `src/storage/tactics.ts`, `src/ui/TacticsView.tsx`, `src/ui/RequestsFlow.tsx`, `src/ui/RequestsEditor.tsx`, `src/ui/TacticsPanel.tsx`, `src/ui/TacticsAdvisor.tsx`.

## Where it is on the screen

The section **Tactics** has a short strip at the top (the two teams with a link to change them, and one line on the data when both teams have some) and four tabs that are always in view:

1. **Requests**: the list of the requests, each read on the start that is in the wheel (in how many of the 12 phases it happens, and which ones). "New request" asks the kind first (athlete against athlete, athlete serving against an opposing rotation, receiving rotation against the serve of an opposing athlete, the ATT2/ATT3 structure, the start), then one form holds the whole request: who or what, then how many times (for a matchup) and the details, which are already set. With both teams in 5-1, the opponents an athlete never faces at the net, from any start, are marked "never at the net"; they can still be chosen. "Change" opens the same form filled with the request. Folded at the bottom: the free notes, the way to the weights (Information > Weights) and "start again".
2. **Starts**: what is known of the opponent (start unknown or known, who serves first, with one button to take what is in the wheel), the warnings only when there are some, and the table of the 12 starts (cards on a phone). Tapping a start opens it in the Detail tab.
3. **Detail**: the start that was tapped, with its explanation and the one button of the section that moves the wheel ("Use this start on the wheel"). Until a start is tapped the tab says so.
4. **Criteria**: see "Combined criteria" below.

The requests are written and read on the **main page** too: next to the wheel (below it on a phone), the side tab "Requests" lists them in the same way, and "New request" and "Change" go through the same steps as in the section (one component, `RequestsFlow`), right there, with no window, so the wheel and the court change as the coach chooses. Tapping a phase in the strip of a request selects that phase on the wheel. Below the list are the counts of the four structural combinations. The wheel marks each phase with ✓ (a favoured situation is present) or ! (one to avoid is present) and the court of the phase lists the requests that happen in it. The numbers are `measureIntent` read on the phases of the wheel (`readRequests`, `phaseSituations`): no second formula.

The button "Choose the start" on the wheel opens a window that asks first how to choose: from the data (rotation performance, see [statistical-engine.md](statistical-engine.md)) or from the requests. The second way goes in three steps: how the opponent starts (rotation or "I do not know", and serving or receiving; already filled with the start on the wheel), the requests (the same kinds and the same form), the starts proposed. The last step lists all the starts compared, one line each, from the highest index: how many requests each one meets, its index and how far it is from the first. It says when several starts share the highest index, chooses none by itself, and opens the reasons under the one the coach taps. Only its button "Close and use this start" moves the wheel: closing the window in any other way, at any step, changes nothing.

## Requests (intents)

Plain data records. Every request has a preference (**want** or **avoid**), a priority (1 high, 2 medium, 3 low), a **must** flag, a **scope** (the whole cycle of 12 phases, or only the first N phases) and a free note.

| Kind | What it says | Needs a lineup |
|---|---|---|
| `matchup` | athlete against athlete: mine in front of one or more of theirs at the net (after the exchange of roles); it holds when my athlete faces any of those listed, and the count of each one is kept | yes, both |
| `structure` | my and/or their ATT2/ATT3 | no |
| `serve` | a player serves, optionally against given rotations of the other team | yes (the server's team) |
| `start` | my setter starts in given positions, and/or who serves first | no |

A request can name a **role** instead of an athlete (id `role:middle1`, written C1, and so on for P, O, S1, S2, C2): it needs no team or lineup, so without a list of athletes the coach still writes "my C1 in front of their C1 or C2". With a lineup the athletes are listed with jersey, name and role. A request about a player that is the libero, is not in the lineup, or has no lineup, is **not measurable**: the reason is shown (never dropped) and it takes no part in the index or in the comparison.

## Measure

For a start, a request is measured on the phases of its scope. In each phase the situation either holds or not; by default all phases weigh the same (without data the real frequency of a phase is unknown). With the counts of both teams the coach can choose "By expected frequency (from the data)": the phases are then weighted by their expected visits (`phaseVisits`, see [statistical-engine.md](statistical-engine.md#phase-weighting-by-expected-visits)).

- `count` = phases where it holds; `scoped` = phases looked at.
- **want**: met when `count > 0`; fraction = `count / scoped`.
- **avoid**: met when `count = 0`; fraction = `1 - count / scoped`.
- A `start` request is one yes/no for the start itself.

Net matchups come from the roles: the front row stands at 4 (outside hitter), 3 (middle), 2 (opposite or setter); 4 faces 2, 3 faces 3, 2 faces 4. The server is the player of position 1. See `docs/matchup-model.md`.

ATT2/ATT3 follow the playing system declared for each team (`attackStructureOf` in `src/core/rotation/types.ts`): in a 5-1 the setter in the front row is ATT2 and in the back row ATT3; a team that plays 4-2 is always ATT2 and one that plays 6-2 always ATT3, and the screen says so wherever ATT2/ATT3 are shown.

**Tactical index** (0 to 100) = weighted mean of the fractions of the measurable requests, with the weights of the priorities (default 3, 2, 1, editable). It says how much of what was asked is met. **It is not a probability of winning.** The weights never change whether a request is met.

## Alternatives

An alternative is a starting rotation of mine plus who serves first (12 of them). The opponent start is either **known** (one opponent start considered) or **unknown** (all six considered): then the table shows the mean, the worst and the best index, so the coach also sees the robust choice. Together they cover the 72 starts.

- A start that does not meet a **must** stays in the table, at the bottom and marked, with how many opponent starts fail. Nothing is dropped silently.
- **Non-dominated** (Pareto): no other alternative that meets the musts is at least as good on every request and better on one. Compared on the mean fractions.
- A request that gives the same value to every alternative is reported as **neutral**: it cannot decide anything. For example, in a 5-1, "my ATT3" over the whole cycle is always 6 phases of 12, whatever the start; only a scope of the first phases tells the starts apart.

## Compatibility

Over all the starts allowed by the filters the engine reports: requests no start can meet, pairs no start can meet together, and musts that cannot all be met together. Contradictions are shown, not resolved.

## Explanation

For the start opened in the Detail tab: the players in the six positions, how many requests it meets, for which it is the best, where another start does better (and by how many points), which requests are neutral or not measurable, which must it misses, whether it is non-dominated, and the phases where each situation happens. The coach's learned preferences are not part of this explanation: they make the separate "Personal" criterion (see [coach-preferences.md](coach-preferences.md)).

## Free notes

Notes are stored and shown, never interpreted. If an automatic reading of sentences is ever added, it will be shown for confirmation and never applied silently.

## Requests that need statistics

"My best server against their weakest reception" and "avoid their best serving turn in my weakest rotation" need statistics: the requests do not take the weakest and the best from the data, the coach names the rotations by hand. The data enter through the combined criteria below; the tactical-only criterion is one of them.

## Combined criteria

`src/core/combined/combine.ts`, shown in the Tactics section, tab "Criteria" (`src/ui/CriteriaPanel.tsx`). The tactical index (from the coach's requests) and the estimated set win probability (from the data, see [statistical-engine.md](statistical-engine.md)) are kept in **separate columns**; the criteria the coach can sort by are:

1. by my requests (the tactical index);
2. by the data (the set win estimate);
3. best compromise: weighted mean of the two axes, each rescaled to 0..100 across the starts under comparison (0 = worst of those, 100 = best);
4. most robust: the same weighted mean on the **worst case** over the possible opponent starts (equal to the compromise when the opponent start is known);
5. personal: the same rescaled mean with the weights of the active coach profile (declared, corrected or learned from the history); it is offered only when the profile gives weights. See [coach-preferences.md](coach-preferences.md).

Rules:

- The weights of the compromise are the coach's (0 to 5 each, default 1 and 1). With the weight of one axis at 0 the compromise follows the other axis exactly.
- The rescaling says the position among the starts compared, not a probability. If an axis does not tell the starts apart, it counts 0.5 for all.
- A start that misses a mandatory request stays at the bottom for every criterion, even if its numbers are the best.
- Missing axis, missing criterion: with no data for both teams the data and the criteria that use them are "not available"; with no measurable request the same for the tactical ones. Nothing is filled in.
- Non-dominated: no other start (among those that meet every must) is at least as good on both raw axes and better on one. Only when both axes exist.
- No start is selected when the tab opens: the explanation and the form to save the choice in the history appear for the start the coach taps in the table; until then the form says to choose one.
- The explanation of a start gives its rank for each criterion, the criteria it is best for, where another start does better, a warning when the sample is thin, and that the final choice is the coach's.
- The criterion based on the coach's past choices is the "Personal" one above: it never replaces the choice of the coach.
