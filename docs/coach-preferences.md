<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# Coach history and learned preferences

Status: implemented (Phase 5). Code in `src/core/coach/` (pure), `src/storage/coach.ts`, `src/ui/coach-state.tsx`, `src/ui/HistoryView.tsx` (section "History") and the "Save this choice in the history" form in the Criteria tab of Tactics (shown for the start the coach taps in the table: none is selected before).

## What is kept

For each recorded choice, in the active coach profile: date, teams and lineups, the requests as written at that moment (and how many), whether statistical data existed for each team, the criterion and weights on screen, every proposal (tactical index, set win estimate, whether it meets every must), the start that was **first by the criterion in use** (field `recommended` of the record; on the screen "First by the criterion", never "the best"), the **chosen** start, up to three alternatives left aside, the coach's reason, the start **actually used** (entered later, it can differ from the chosen one), the result (a free note) and the versions of the engine (`coach/1` and the statistical engine). The recommended, the chosen and the used start are three separate fields.

Several local profiles exist; each has its own history and preferences. Nothing leaves the device (IndexedDB, settings store, keys `coach.profiles`, `coach.history`, `coach.active`).

## What is learned (inferred habits)

Only frequencies, over the choices of the active profile recorded after the last reset. For every choice where the proposals differed:

| Habit | Counted when |
|---|---|
| The chosen start is the best for my requests | the tactical index of the chosen start is the highest among the starts that meet every must (choices where the index did not tell the starts apart, or was missing, are not counted) |
| The chosen start is the best according to the data | same, on the estimated set win probability |
| The chosen start is the first by the criterion in use | the first start by the criterion was recorded |
| I choose to have us serve first | the proposals included both serving options |

A habit is reported with its share, the number of cases and a reliability: no case, few cases (fewer than 3, `MIN_DECISIONS`), enough. Under 3 cases it is shown but it is never used for the personal order.

**The result of a set or match is stored but never used.** A won set does not prove that the starting lineup was the best one, so preference and effectiveness are not confused.

## Declared, corrected and inferred

- **Declared**: the coach sets the weight of the requests and of the data (0 to 5).
- **Corrected**: the coach overrides the share of an inferred habit.
- **Inferred**: counted from the history.

For the personal order each weight comes from the declared value if set, else from the correction, else from the inferred habit if it has enough cases. The screen says which one it was, and from how many past choices.

## The "Personal" criterion

Same rescaling as the other criteria (0 to 100 among the starts compared, not a probability): a weighted mean of the rescaled tactical index and set win estimate, with the weights above. A weight of 0 does not require that axis, so it works without statistics. When there is nothing to weigh with, it says so and does not appear as available. A start that misses a must stays at the bottom, as for every criterion. The explanation reads, for example: "Personal order: your requests weigh 70% and the data 30%. Source for the requests: inferred from past choices; for the data: declared by you. Past choices considered: 5." It is one more column to look at: it never replaces the choice of the coach.

## Control

The coach can see the habits, correct two of them, switch the personalisation off, reset the learning (from then on only newer choices count; the history stays), edit the "actually used" start and the result of any record, delete a record, delete the whole history of the profile (with a confirmation) and export profiles and history as JSON (`matchup-coach-history`, version 1). No neural network, no LLM.

## Limits

- Only two criteria (requests and data) are weighed. Structure preferences (for example ATT3 against ATT2) and athlete-in-front preferences are not inferred yet: the tactical index already includes them when the coach writes them as requests.
- Habits are counts, not causes. With few choices they say little: the screen says "few cases".
- The history is not part of a backup file yet (there is no full archive of the app).
