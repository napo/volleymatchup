<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# Statistical engine

Status: implemented (`src/core/stats`): the engine, rates from rally counts, the estimate of the starts, the weighting of the tactical phases by expected visits, the combined criteria (see tactical-engine.md) and the sampling-uncertainty function (in the core only: see below).

## Source

The engine of the OpenVolleyScout matchup module (`engine.ts`, `profile.ts`, `incastro.ts`, `constraints.ts`), ported with its tests. Rally probability from the side-out rate (CP) of the receiver and the break-point rate (BP) of the server, on the odds scale against a reference side-out rate; set win probability and expected visits of the 12 phases by a forward pass; shrinkage towards the team average for small samples; reliability levels.

## Rules

- Estimates are presented as estimates, with the sample size. Not enough data: say it and keep working in geometric and tactical modes. Never invent statistics.
- Observed data, estimates and the coach's subjective ratings are kept apart and labelled.
- An indicator is not counted twice in an overall score without a stated reason; criteria are shown side by side, with Pareto-optimal alternatives, not merged silently.
- Four things stay distinct: rotation structure, individual matchup, expected frequency of the matchup, observed or estimated effectiveness.
- Expected visits of a net matchup are an exposure to a tactical situation, not a number of attacks against that blocker.

## Referto Volley data

Points per serving turn and the share of BP points are **not** rally win probabilities (a mean per turn can exceed 1). See [data-exchange.md](data-exchange.md) for the transformation that is allowed.

## What is implemented

- `engine.ts` (ported from OVS, commit 9afb5997, with its tests): `pRally`, `setWinProb`, `simulateSet` (the expected visits of the 12 phases). The model of a rally is on the odds scale against the reference side-out rate `m`: P(A wins) = prob(odds(CP of the receiver) x odds(1 - BP of the server) / odds(m)), clamped to [0.01, 0.99].
- `profile.ts`: from the counts of a team (rallies played and won, per setter position, BP and CP) the raw rates, the **shrunk** rates `adj = (won + k * average) / (rallies + k)` with k = 10 by default (OVS default), which the coach can set in Informazioni > Weights as the caution with few data: low 5, medium 10, high 20 (`PRUDENCE_K`; the k used is kept in `TeamStats.shrinkage`; with no rallies the value is the team average, or the neutral 0.6 / 0.4 when the team has no rallies of that kind), and the reliability of each count: low under 8 rallies, medium from 8, high from 20. `m` is the pooled raw side-out rate of the two teams (0.6 when none).
- `estimateStarts`: the 12 starts of our team (6 rotations x who serves first), against a known opponent start or against the 6 (mean, worst, best). Each row carries the lowest reliability among the rotations it passes through and the smallest number of rallies behind one of its phases.
- The set win probability is an estimate under this model. It is shown with the sample, never as a certainty. It is **not merged** with the tactical index of Phase 3: the two stay side by side. The optional compromise and worst-case summaries, with weights set by the coach, are described in [tactical-engine.md](tactical-engine.md#combined-criteria-phase-4).

## Phase weighting by expected visits

`phaseVisits` gives, for a start, the expected number of rallies in each of its 12 phases (same forward pass as `simulateSet`; they add up to the expected rallies of the set). In Tactics the coach can choose, for the share of phases in which a request is met, **all phases equal** (default, needs no data) or **weighted by expected visits** (needs the counts of both teams). The raw count of phases does not change, a scope of the first N phases weighs only those phases, and when the weights are all zero in the scope the phases count equal again. The visits are an exposure to a situation, not a number of attacks against a blocker.

## Uncertainty of the estimate

`setWinUncertainty` (`uncertainty.ts`): each rotation's CP and BP rate is drawn from the Beta distribution whose mean is exactly the shrunk rate the engine uses, Beta(avg * k + won, (1 - avg) * k + lost), with the same k the rates were built with (`TeamStats.shrinkage`, 10 by default) and the same team average. For each draw the engine computes the set win probability of the starts compared (at most two: the cost is high), so the answer is "the 10th and 90th percentile" and, for two starts, "in what share of the simulations is the first better than the second", on the same imagined worlds. The generator is seeded: same data, same answer. Default 150 draws (100 when the opponent start is unknown, then the mean over the six). Since the 0.6 work it is shown again on request, in the synthesis and in today's match.

Not covered: the team averages and the reference side-out rate are taken as fixed; rallies are independent; the model itself is not questioned. It measures sampling uncertainty only.

## Limits

- Counts per rotation only: no player effects. The same counts feed BP and CP, so the model cannot say that a rotation is good because of one attacker.
- Rallies are taken as independent given the rotations; there is no momentum, no substitution effect, no tie-break target (15) in the screen yet (the engine accepts it).
- Reliability is a count threshold, not a confidence interval. The sampling-uncertainty function above is not shown in the app at present.
