// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Shared test setup. The interface tests wait for asynchronous work (IndexedDB,
// file imports): the default waitFor timeout of 1 s is too short on a slow or
// busy machine and made tests fail at random, so it is raised for every test.
import { configure } from '@testing-library/react';

configure({ asyncUtilTimeout: 5000 });
