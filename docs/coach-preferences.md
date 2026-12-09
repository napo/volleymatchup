<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# Coach history and learned preferences

Status: **not implemented yet** (Phase 5). Design:

- A local history of decisions per coach profile: date, teams, lineups, intentions and priorities, proposals, the chosen one, discarded alternatives, the reason, the lineup actually used (kept apart from the recommended one), the outcome if entered later, and the version of the engine that produced the recommendation.
- A simple, readable model: frequencies, preferences and weights. Declared preferences and inferred ones are shown separately.
- Explanations in words, for example: "I propose P3 because it meets two of your three tactical priorities and in earlier analyses you often preferred this kind of net matchup."
- A won set does not prove the starting lineup was optimal: preference and effectiveness are never confused.
- The coach can see, correct, switch off and reset what was learned, and delete or export the history. No neural network, no LLM, nothing leaves the device.
