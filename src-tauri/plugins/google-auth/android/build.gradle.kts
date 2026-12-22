// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// From VolleyReport (src-tauri/plugins/google-auth, https://github.com/napo/volleyreportxls at 9f16211, same author and licence).

plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "io.github.napo.volleymatchup.googleauth"
    compileSdk = 36

    defaultConfig {
        minSdk = 24
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
    kotlinOptions {
        jvmTarget = "1.8"
    }
}

dependencies {
    // Authorization API (Identity.getAuthorizationClient) and GoogleAuthUtil.clearToken
    implementation("com.google.android.gms:play-services-auth:21.4.0")
    implementation(project(":tauri-android"))
}
