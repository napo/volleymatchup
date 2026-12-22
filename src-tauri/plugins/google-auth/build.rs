// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// From VolleyReport (src-tauri/plugins/google-auth, https://github.com/napo/volleyreportxls at 9f16211, same author and licence).

// Commands of the Kotlin plugin, called from the web view (src/sync/auth-android.ts).
const COMMANDS: &[&str] = &["authorize", "clear"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS).android_path("android").build();
}
