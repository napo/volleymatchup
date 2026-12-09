<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# The matchup board (Mazzanti method)

## Origin

The idea of the matchup board ("lavagnetta") is by Davide Mazzanti. It was described by Giulio Bregoli in 2017:

- Article: https://dal15al25.gazzetta.it/2017/09/27/la-lavagnetta-magica-di-mazzanti/
- Video: https://www.youtube.com/watch?v=2zjC1N8WP1A

MatchUp is independent: Davide Mazzanti and Giulio Bregoli did not take part in its development and have not endorsed it. This page describes what MatchUp does; it is not a description of how the original board is used by its author.

## The principle (as MatchUp reads it)

Two concentric hexagons, each with twelve slices: for each of the six rotations of a team there is an S slice (team serving, "break point") and an R slice (team receiving, "cambio palla"), the number being the setter position. The outer hexagon is fixed (opposing team); the inner one is turned by 60 degrees at a time. Where the two are lined up, every S faces an R, and the twelve pairs are the twelve phases of the set.

## What is in MatchUp, and where it comes from

| Concept | Source |
|---|---|
| Two hexagons, S/R slices, rotating inner disc | The board of Mazzanti |
| Paper board layout used as a starting point (PDF/SVG in `raw_data/`) | The author of MatchUp, based on the board and on OpenVolleyScout |
| The 12-phase cycle (`phaseSequence`), the pairing of rotations along service changes | OpenVolleyScout matchup module |
| ATT2 / ATT3 on the wheel and in the tactical table | MatchUp (the table of structures follows the logic of the board; the labels are MatchUp's) |
| Statistics, individual net matchups, constraints, recommendations | OpenVolleyScout, MatchUp (later phases) |

## ATT2 and ATT3

In a standard 5-1, ATT3 means the setter is in the back row (positions 1, 6, 5) and there are three front-row attackers; ATT2 means the setter is in the front row (2, 3, 4) and there are two. They do not count back-row attacks (pipe, opposite from the second line), which remain options in both cases.

MatchUp never says that ATT3 against ATT2 is good or bad: it depends on the players involved. The coach can give each of the four structural matchups a personal rating, saved on the device.

## Reading the wheel

Rotation positions are not net positions. A rotation says where the setter stands at the service; the clash at the net (4 against 2, 3 against 3, 2 against 4) depends on the roles after the exchange. That is part of the next phases.
