// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-FileCopyrightText: Andy Edwards (VBRotations, reception positions)
// SPDX-License-Identifier: AGPL-3.0-or-later AND Apache-2.0
//
// Standard reception and defence schemes: where each ROLE stands for each setter position (P1..P6).
//
// Provenance: data taken from OpenVolleyScout (github.com/napo/openvolleyscout, commit 9afb5997),
// src/config/systems/reception-defaults.ts ("Base Reception") and defense-defaults.ts ("Base Defense"),
// same author, AGPL-3.0-or-later. Changes: converted to a compact table by role, the DataVolley zone
// names are dropped, roles renamed (see Role in ../roles.ts). Coordinates are unchanged: percentages
// of a half court, x from zone 4 (0, left) to zone 2 (100, right), y from the net (0) to the end line (100).
// The OpenVolleyScout numbers come from RotazioniVolley (rotazioni.volleyserve.it, same author), whose reception
// positions derive from VBRotations by Andy Edwards (github.com/monkeysppp/VBRotations, Apache-2.0, LICENSES/Apache-2.0.txt).
// These are STANDARD schemes: they are not observed data and are never presented as such.

import type { Role } from '../roles';

/** [role, x, y] */
export type SchemeEntry = readonly [Role, number, number];
export type SchemeTable = Readonly<Record<1 | 2 | 3 | 4 | 5 | 6, readonly SchemeEntry[]>>;

/** Reception: the receiving team at the service hit. The back-row middle stands for the libero when he is on court. */
export const STANDARD_RECEPTION: SchemeTable = {
  1: [['outside1', 81.6154, 53.6058], ['middle2', 39.0, 22.7163], ['opposite', 8.3846, 20.6731], ['outside2', 19.3077, 52.4039], ['middle1', 54.5385, 63.101], ['setter', 92.3846, 67.9087]],
  2: [['outside1', 20.8462, 58.774], ['outside2', 54.8462, 67.5481], ['middle1', 84.3846, 57.9327], ['setter', 69.4616, 8.774], ['middle2', 8.3846, 20.6731], ['opposite', 31.1538, 84.2548]],
  3: [['outside1', 15.6731, 54.0865], ['outside2', 83.1731, 58.8942], ['middle1', 69.3269, 28.9964], ['setter', 51.1538, 9.976], ['middle2', 45.6731, 64.6034], ['opposite', 66.6346, 80.8293]],
  4: [['outside2', 24.8462, 58.6538], ['outside1', 54.5385, 63.8221], ['middle2', 84.0769, 58.0529], ['opposite', 90.0, 86.7789], ['setter', 5.7692, 6.4904], ['middle1', 12.6923, 24.1587]],
  5: [['outside2', 20.8462, 53.4856], ['outside1', 52.2308, 62.8606], ['middle2', 81.6154, 54.2067], ['middle1', 6.5385, 9.2548], ['setter', 29.9231, 21.1538], ['opposite', 82.0, 20.0]],
  6: [['outside2', 20.5385, 61.0577], ['middle1', 50.2308, 66.3462], ['outside1', 80.0769, 58.5337], ['middle2', 82.8462, 25.0], ['opposite', 50.8462, 7.0913], ['setter', 56.0, 19.4712]],
};

/** Defence of the team that has just served (break point phase). */
export const STANDARD_DEFENSE_AFTER_SERVE: SchemeTable = {
  1: [['opposite', 83.0, 18.0], ['middle2', 50.0, 18.0], ['outside1', 17.0, 18.0], ['middle1', 17.0, 72.0], ['outside2', 50.0, 78.0], ['setter', 83.0, 72.0]],
  6: [['opposite', 83.0, 18.0], ['middle2', 50.0, 18.0], ['outside2', 17.0, 18.0], ['middle1', 17.0, 72.0], ['outside1', 50.0, 78.0], ['setter', 83.0, 72.0]],
  5: [['opposite', 83.0, 18.0], ['middle1', 50.0, 18.0], ['outside2', 17.0, 18.0], ['middle2', 17.0, 72.0], ['outside1', 50.0, 78.0], ['setter', 83.0, 72.0]],
  4: [['setter', 83.0, 18.0], ['middle1', 50.0, 18.0], ['outside2', 17.0, 18.0], ['middle2', 17.0, 72.0], ['outside1', 50.0, 78.0], ['opposite', 83.0, 72.0]],
  3: [['setter', 83.0, 18.0], ['middle1', 50.0, 18.0], ['outside1', 17.0, 18.0], ['middle2', 17.0, 72.0], ['outside2', 50.0, 78.0], ['opposite', 83.0, 72.0]],
  2: [['setter', 83.0, 18.0], ['middle2', 50.0, 18.0], ['outside1', 17.0, 18.0], ['middle1', 17.0, 72.0], ['outside2', 50.0, 78.0], ['opposite', 83.0, 72.0]],
};

/** Defence of the team that has just received (side-out phase). */
export const STANDARD_DEFENSE_AFTER_RECEPTION: SchemeTable = {
  1: [['opposite', 17.0, 18.0], ['middle2', 50.0, 18.0], ['outside1', 83.0, 18.0], ['middle1', 17.0, 72.0], ['outside2', 50.0, 78.0], ['setter', 83.0, 72.0]],
  6: [['opposite', 83.0, 18.0], ['middle2', 50.0, 18.0], ['outside2', 17.0, 18.0], ['middle1', 17.0, 72.0], ['outside1', 50.0, 78.0], ['setter', 83.0, 72.0]],
  5: [['opposite', 83.0, 18.0], ['middle1', 50.0, 18.0], ['outside2', 17.0, 18.0], ['middle2', 17.0, 72.0], ['outside1', 50.0, 78.0], ['setter', 83.0, 72.0]],
  4: [['setter', 83.0, 18.0], ['middle1', 50.0, 18.0], ['outside2', 17.0, 18.0], ['middle2', 17.0, 72.0], ['outside1', 50.0, 78.0], ['opposite', 83.0, 72.0]],
  3: [['setter', 83.0, 18.0], ['middle1', 50.0, 18.0], ['outside1', 17.0, 18.0], ['middle2', 17.0, 72.0], ['outside2', 50.0, 78.0], ['opposite', 83.0, 72.0]],
  2: [['setter', 83.0, 18.0], ['middle2', 50.0, 18.0], ['outside1', 17.0, 18.0], ['middle1', 17.0, 72.0], ['outside2', 50.0, 78.0], ['opposite', 83.0, 72.0]],
};
