<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# The matchup board (Mazzanti method)

## Origin

The idea of the matchup board ("lavagnetta") is by Davide Mazzanti. References of 2017:

- Article: https://dal15al25.gazzetta.it/2017/09/27/la-lavagnetta-magica-di-mazzanti/
- Video (interview with Giulio Bregoli): https://www.youtube.com/watch?v=2zjC1N8WP1A

This page describes what MatchUp does; it is not a description of how the original board is used by its author.

## The principle (as MatchUp reads it)

Two concentric hexagons, each with twelve slices: for each of the six rotations of a team there is an S slice (team serving, "break point"; shown as B, battuta, in Italian) and an R slice (team receiving, "cambio palla"), the number being the setter position. The outer hexagon is fixed (opposing team); the inner one is turned by 60 degrees at a time. Where the two are lined up, every S faces an R, and the twelve pairs are the twelve phases of the set.

## What is in MatchUp, and where it comes from

| Concept | Source |
|---|---|
| Two hexagons, S/R slices, rotating inner disc | The board of Mazzanti |
| Paper board layout used as a starting point (PDF/SVG in `raw_data/`) | The author of MatchUp, based on the board and on OpenVolleyScout |
| The 12-phase cycle (`phaseSequence`), the pairing of rotations along service changes | OpenVolleyScout matchup module |
| ATT2 / ATT3 on the wheel and the four structural combinations counted over the 12 phases | MatchUp (the counts follow the logic of the board; the labels are MatchUp's) |
| Statistics, individual net matchups, constraints, comparison criteria | OpenVolleyScout (engine and phase sequence), MatchUp (Tactics and Data sections) |

## ATT2 and ATT3

In a standard 5-1, ATT3 means the setter is in the back row (positions 1, 6, 5) and there are three front-row attackers; ATT2 means the setter is in the front row (2, 3, 4) and there are two. They do not count back-row attacks (pipe, opposite from the second line), which remain options in both cases. A team declared 4-2 always counts as ATT2, because its front-row setter always sets; a team declared 6-2 always counts as ATT3, because its back-row setter sets and the other one attacks.

MatchUp never says that ATT3 against ATT2 is good or bad: it depends on the players involved. The four combinations (ATT2 against ATT2, ATT2 against ATT3, ATT3 against ATT2, ATT3 against ATT3) are only counted over the 12 phases, without a rating. What the coach prefers is written as a request in the tactics (for example "favor ATT3 against ATT2"), and the default is neutral: no request is pre-entered, so the wheel shows the structure and nothing else until the coach asks for something.

## Reading the wheel

Rotation positions are not net positions. A rotation says where the setter stands at the service; the clash at the net (4 against 2, 3 against 3, 2 against 4) depends on the roles after the exchange. MatchUp shows it on the court of each phase, under the wheel and in the Lineups section, from the roles of the lineups (theoretical matchups, not observed actions).
