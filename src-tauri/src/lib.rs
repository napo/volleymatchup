// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        // External links and download pages open in the system browser
        .plugin(tauri_plugin_opener::init())
        // "Save as" dialog and writing of the chosen file (PDF, SVG)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init());

    // Automatic updates, always confirmed by the user in the app (desktop only: the
    // Tauri updater does not exist on mobile, where the app points to the release download)
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init());

    builder
        .run(tauri::generate_context!())
        .expect("MatchUp could not start");
}
