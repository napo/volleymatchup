<!--
SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
SPDX-License-Identifier: CC-BY-4.0
-->

# Changelog

## 0.7.6 - 2026-12-24

### Added

- Wheel on phone and tablet: the number of front-row attackers in every slice, and a strip with the front row and the attackers of the two teams in the chosen phase, under the wheel or beside it. On a tablet on its side the slices also have the front-row roles.
- Printable board: the playing system of each team (5-1, 4-2, 6-2) is chosen there, for that print only, and written on the page.
- New-version notice: a button that installs at once (on Android it opens the APK to download), without going through Information.

### Changed

- Downloads: large buttons by platform, with yours marked.

### Fixed

- Court, lineups and requests of a 4-2 and a 6-2: the second setter is a setter, not an opposite, and in reception and defence the players stand as for the setter who sets in that rotation. A new lineup takes both setters of the roster.
- Front-row roles of the 4-2 and the 6-2, on the wheel and in the PDFs: the second setter was written as an opposite.
- Printable board: the front-row roles no longer touch the line to cut.

## 0.7.5 - 2026-12-24

### Changed

- Choose the start, from the requests: a request is written on one screen instead of two or three, with every option still there; how the opponent starts is already filled with the start on the wheel.
- The form of the requests is easier to use on phone, tablet and computer: larger choices to tap, two columns where there is room.
- The starts compared are one compact list, all of them with their index; the reasons open under the one you tap.
- Players are written in one way in the requests: "atleta #7 contro atleta avv. #12" ("player #7 against opp. player #12").
- Italian texts: gender-neutral wording for the people in the teams; only the roles keep their usual name.
- Player against player: a line says what it means, and the opponents never met at the net are marked.

### Fixed

- Wheel on the phone: the percentages of the data and the marks of the requests are no longer cut at the two sides; there they go on two lines.

## 0.7.4 - 2026-12-24

### Changed

- Wheel on the phone: only the codes in the slices, larger; the front-row roles of the chosen phase are written under the wheel.
- Phone, first use: a short sentence says where to begin, with "Go to Teams" in evidence.

### Fixed

- Wheel: the tints of the chosen phase, of the start and of the data are under the labels and no longer fade them.
- English: the front-row roles stay inside their slice; Tactics names the roles as the wheel does.
- Phone: a finger on the outer hexagon scrolls the page; the inner one still turns.

## 0.7.3 - 2026-12-23

### Changed

- FAQ: what the tactical index is.

## 0.7.2 - 2026-12-23

### Fixed

- The macOS app is back: its build of 0.7.1 stopped on a test that did not wait for the card of a team. No change in the app itself.

## 0.7.1 - 2026-12-23

### Changed

- Wheel page on wide screens (from 1180 x 700): everything fits the window with no page scroll. One row of controls, the hexagon in all the height left, the phase row; on the side three tabs (Court of the phase, Requests, Today's match) over a panel that scrolls inside itself, with the court first.
- "Choose the start" opens over the side column on wide screens, so the hexagon stays in sight.
- Phone: the hexagon comes first, as wide as the screen, then the tabs and the court.
- The version is at the foot of every page and leads to About.
- Tactics: the tab picked when the saved requests are read never overrides a tab opened in the meantime.

## 0.7.0 - 2026-12-23

### Changed

- Backup and sync file in MatchUp's own `.mtp` format: the same JSON compressed with gzip (several times smaller); `.json` backups of earlier versions still open. The cloud file is now `MatchUp.mtp`.
- Information in short tabs (Info, Download, Weights, Data, Credits) that fit a phone screen without scrolling; downloads by platform in their own tab, with the update check.
- The cloud services have icons in the line style of the app, always with their name.
- FAQ: what a Data Volley (.dvw) or Tiebreak file brings in.
- Tactics in four tabs always visible at the top: Requests (the list first, the form in steps behind "New request", with edit), Starts (what is known of the opponent, warnings only when needed, the comparison as a table or as blocks on the phone), Detail (the start that was tapped, with the one button that moves the wheel) and Criteria. The "More" toggle and the summary card are gone.
- "Tactics" now names only the section: on the wheel the button is "Choose the start" and the side tab is "Requests". No start is labelled as the best: the wording says "highest index" and states ties.
- Requests under the wheel: the same steps as in the Tactics section (the list, "New request", the kind, the form in steps, "Change"); the steps of the form are named "Step n of m".
- Criteria: no start is selected until you tap one; the form that saves the choice in the history says so. In the history the first start by the criterion is no longer called "recommended".
- "Choose the start": only the button "Close and use this start" moves the wheel; "Close", Escape and a tap outside leave it where it was, on the last step too.
- One row of tabs, above the cards and of one size, in Information, Data, History, Tactics and beside the wheel.
- "Choose the start": no start is selected until the coach picks one; with a tie every tied start has its own block and can be picked, and so can each start of the list below.
- Tutorial: a slide on the court of the phase next to the wheel, and on the schemes that can be customised in Lineups.
- First steps: with no team, Teams offers the example teams and the wheel points to Teams and to the tutorial; a team made by hand takes the first free place (mine, then opponent).
- Deleting a match, a lineup, a scheme or a recorded choice asks for confirmation; manual data confirm the save and refresh the table.

### Fixed

- Phone: header entries no longer clipped on a deep link, "New team" stays inside the screen, the teams, matches and habits tables become cards, summaries show their open/closed marker again, download buttons no longer cover the text.
- Wheel: phase numbers are written outside the hexagon and no longer cut. Court: the header is on two lines, so team names and actions are whole.
- Phone at 320 px: the header (logo, menu, accessibility, language) fits the screen; in Data > Import the counts typed by hand are one card per rotation instead of a table wider than the screen.
- Wheel: the line of the roles stays inside the outer hexagon on every slice.
- Printable board: the credit line at the foot stays inside the page.
- Texts aligned with the screen: paths in the FAQ, one name for each place, "rotellina" and "scambi" throughout the Italian texts.

## 0.6.0 - 2026-12-22

### Added

- Full backup in About: save one file, open it with a preview, merge or replace everything.
- Optional cloud sync with Google Drive, Dropbox or OneDrive (Data > Archive), off by default; privacy page.
- Notice after an update with what's new, and donation links.
- The 6-2 playing system (always ATT3); ATT2/ATT3 follow the 4-2 (always ATT2) everywhere.
- Bilingual slide tutorial with the wheel animated, from FAQ and About.
- Today's match above the wheel: close a set in a few taps and prepare the next one, with the coach's sensations kept apart from the data and the tie-break to 15.
- How uncertain the estimate is, on request, in the synthesis and in today's match: a help, not an oracle.
- Today's sets go into the choice history (recommended, prepared, played, outcome); a match imported later is pointed out, not duplicated.
- Licence check of the Rust crates (`npm run check:licenses:cargo`, in CI).
- Weights in Informazioni: requests against data (saved, no longer reset at every reload), priorities of the requests and weight of the phases (moved from Tattica), caution with few rallies (low 5, medium 10, high 20), with a button to restore the defaults. They travel with the backup and the sync.

### Changed

- Roles corrected by the coach are never overwritten by a new deduction; roles read from Data Volley and Tiebreak files.
- The same match from two formats keeps the better reading; deleting a team asks first and keeps its matches.
- The positional-fault list is no longer shown under the lineups (it had stayed after 0.5.0).
- Evaluation colours measured for colour blindness and contrast: Okabe-Ito bluish green and vermilion instead of pure green and red, lighter greys in black and white (`docs/colors.md`, `npm run check:colors`); the classic palette is labelled as not suitable for colour blindness.

## 0.5.0 - 2026-12-21

### Added

- Rosters filled from the imported files (dvw, zrv, scoresheet PDF), with the jersey numbers and names; missing players proposed to add.
- Roles deduced from the set lineups and the libero changes (the libero goes in for the middles), with the team's role sequence and system; always marked to check, never overriding the coach.
- Automatic lineup from the real starting six of the latest match, kept up to date until the coach edits it, with a button to remake it.
- Teams section as one table (filter, sort, five rows a page) with the team editor in the row, "New team" with a generic roster of roles, who plays against whom as in the tactics.
- "Start again" button under the wheel and in Teams, after a confirmation: no teams chosen, wheel at its first start, no data colours, no requests.
- Tactics requests: how many times two players meet at the net, front row only, with every reachable combination of reception and serve; "at least N times".
- zrv: set starts and service turns read from the archive, players and set lineups too.

### Changed

- System 5-1 or 4-2 and role sequence PSC or PCS belong to the team; lineups follow them. Help "?" next to them.
- Roster roles are generic (P, O, S, C, L); S1/S2 and C1/C2 only in lineups.
- Only jersey numbers on the courts.
- Team names instead of "my team" and "opponent" on the wheel and the courts; the two names on two lines over the hexagon.
- Italian texts neutral about the gender of the players ("divisa", "chi batte"); roles stay as roles.
- Menu: "Formazioni" is now "Moduli di gioco".
- Data: two tabs, Import (the same loader and team table as the tactics) and Matches; the old single-file import and the Estimate tab are gone.
- Tactics: a summary page (teams, start on the wheel, requests with change and delete, start again) with the comparison of the starts on request.
- The positional faults box and the block moment are no longer shown on the court.
- Files are loaded only from Data and from the tactics path, not from Teams.

## 0.4.0 - 2026-12-21

### Added

- Tactics: first question, analysis of the rotations from the data or choice from the team characteristics.
- Data path of the tactics: load several files (dvw, Tiebreak, scoresheet PDF, zrv), table of the teams with their championship, pick my team and the opponent, team card (best receiving and worst serving rotations, rounds per match, longest serve runs, preferred starts).
- Synthesis: serving or receiving switch, usual start of the opponent with its share, best start for my team with the ladder of the six starts, the hexagon coloured on five steps (OpenVolleyScout evaluation colours, with signs and percentages) that can be turned by buttons, keys and drag, with animation.
- Main wheel: optional colours of the data estimate; under the wheel the state of the rotation or, on request, the observed data of the two rotations behind the estimate.
- Scoresheet: setters deduced from the lineup (libero on the middles, diagonal, second setter from the changes), always to be confirmed; set starts read from the lineup.
- Set starts, service turns and serve runs read from dvw, Tiebreak, scoresheet and zrv.
- zrv archives imported match by match, read in a worker with a progress box.
- The same match from two formats is detected and the app asks; precedence dvw, zrv, PDF.
- Data section: delete one or several matches, sortable, filterable and paged tables, teams tab with the cards, closable import log.
- Teams with the same name in several championships: one row each, the coach chooses which championships to use.

### Changed

- The section "Statistics" is now "Data".
- A team can no longer be picked against itself.
- The name associations with no match left are forgotten.

## 0.3.0 - 2026-12-15

### Added

- Archive of matches. Every import is kept on the device as one record per match and team, with the date and the source. The counts of a team are summed (never averaged as rates), with the sample always in view, and the sum can be limited to the latest 3, 5 or 10 matches.
- The same match imported twice is detected and the app asks whether to replace it. The counts saved by the earlier versions become one match each, with the date unknown.
- A file with two teams (Data Volley, Tiebreak Tech, scoresheet) archives the team you chose and, when it can be read, the other one too. The other one stays out of every analysis until you match its name to a team.
- New tab "Matches and names" in Statistics: the list of the archived matches, the names written in the files matched to your teams (the app only suggests, you decide) and the trend of each rotation match by match.
- The date of the match is read from the file when it says it, and can be changed.
- Tactics: when there are no data, it says where to get them (Referto Volley, which cleans the scoresheet, or a Data Volley file) and offers to import them. Nothing contacts a server.
- Tactics: advisor for the matchup requests, check of the conflicts between requests and clearer explanations of each candidate.
- FAQ: why to go through Referto Volley instead of importing the scoresheet, and what happens to the imported data.

### Changed

- The local database is at version 3 (a new store for the matches). Older data are kept and migrated.

## 0.2.1 - 2026-12-09

### Changed

- The date on the PDF follows the language chosen, with two digits for day and month (09/12/2026 in Italian).
- The footer of the PDF says "software sviluppato da napo" ("software developed by napo").
- The FAQ says that the software was written with the support of artificial intelligence (and that the app itself uses none).

## 0.2.0 - 2026-12-09

The version 0.1.1 was prepared but never published: its changes are part of this one.

### Added

- Social preview in Italian (`public/social-preview.png`, 1280 x 640) with the Open Graph and Twitter tags in `index.html`. It is a screenshot of the page written by `scripts/gen-social.ts`, which draws the real wheel of the app.

### Changed

- The app icon (Windows, macOS, Linux, Android) is the logo of the site: the hexagon with the wheel and the word MatchUp on blue, without the court. The icons in `src-tauri/icons` are generated from `src-tauri/app-icon.png` (`npm run tauri -- icon src-tauri/app-icon.png`).
- Import of the data is in evidence in "Statistics": the card "Import data" is above the data of the team, with a frame, and it is shown even before a team is chosen (with the formats and what to do first).
- The documentation page is gone (entry in the header and link in the FAQ). The FAQ has a question "Where do I download the apps?" with the files of the latest release by platform (Windows, macOS, Linux, Android), read from GitHub only when the question is opened. The donation shows the PayPal logo (the Tabler drawing, MIT, copied from VolleyReportXLS).
- "History" has two tabs: "History of the choices and profile" (the default) and "Preferences".
- The starting phase on the wheel is green: a green tint with a thick dashed outline (under the chosen phase, which keeps its own colour); the dashed outline and the tint carry it as well as the colour.
- The PDF of the courts opens from a button "PDF" in the style of the page, in a window in the middle; Escape or a click outside closes it.
- Deleting a request is the word ELIMINA (DELETE in English), not a letter.

### Also

- Courts PDF: the export is a PDF icon to the right of "Mostra le descrizioni" in the phase court. Every page has the header (MatchUp - the art of matchups in volleyball - from an idea by Davide Mazzanti) and the footer (logo, date, address, free software, AGPL licence, "a work by napo"); the booklet starts with a cover with the logo, the address and the sentence of the idea. The logo is drawn as vectors (`npm run logo:gen`).
- A request is read by rotation of ours: Px with the phase where we receive and the one where we serve. A request of the serve is read only where we serve, with the rotation of the opponents.
- Fixed: a stray `@media` in `app.css` broke the build.
- The requests are written in the "Tactics" tab itself, below the list, and not in a window: the wheel and the court beside it change as the requests are added or removed.
- Requests can name a role (P, O, S1, S2, C1, C2) when there is no list of athletes: they are measured without a team or a lineup and keep working when a lineup is chosen later. With a lineup the athletes are named with jersey, name and role ("#7 Rossi (S1)"). The request types read "Atleta in prima linea rispetto a" ("Front-row player against") and "Atleta in battuta" ("Player serving"); the team of the server is "La mia" / "Quella avversaria", and the rotation is "Sulla rotazione avversaria" (for our server) or "Sulla nostra rotazione" (for theirs).

## 0.1.0 - 2026-12-09

First release.

### Changed

- Tactics on the main page, next to the wheel: the tab "Tactics" (or "Campo della fase" to see the court) lists what the coach asked for, in how many of the 12 phases of the start in the wheel it happens and in which ones, and a window opens to add or change the requests. The wheel marks the phases (✓ a favoured situation is present, ! one to avoid, with the number of requests), the court of the phase lists the requests that happen in it, and the default is neutral: no request is pre-entered. A request "athlete in front of one or more opposing athletes" holds when mine faces any of them and shows the count of each one over the 12 phases. Favor / Avoid replace "I want / I want to avoid"; "Must" is a switch; the text says "atleta" (athlete) in Italian.
- The tactical table is gone: the four ATT2 / ATT3 combinations are counted over the 12 phases instead (no rating, no judgement), and the rating of the coach on the four combinations is removed with it. The request "setter blocking" is removed (it is covered by the athlete in front of another one); saved requests of that kind are skipped when read, and a saved matchup request with one opponent is read as a list of one.
- The PDF of the courts is only next to the court of the phase (not in "Fai da te"). The Print section is renamed "Fai da te" ("Build it").
- macOS is a job of its own, on an arm64 runner, and the release of Windows, Linux and Android does not wait for it: when it ends well it adds the dmg and the updater archive to the release. The Intel runner (`macos-13`) is retired and a job asking for it stayed queued.
- Italian: the wheel, the printable board, the legends and the texts say B (battuta) and R (ricezione) instead of S and R, and "battuta" instead of "servizio" ("noi in battuta su P1 - avversari in ricezione su P1"); English keeps S and R. The code of the slice in the data and in the SVG layer names stays S/R.
- Header: the current section is marked as in VolleyReport and Referto Volley, with a thin bar under the entry (the other entries slightly dimmer) instead of a filled shape with an orange shadow; in the hamburger menu the current entry has a bar on its left.

### Added

- Header on one line: the logo leads to the wheel (no "Rotellina" entry), the entries run left to right and the ones that do not fit, documentation and FAQ included, go in a hamburger menu before the accessibility button. How many fit is measured, not guessed from the screen width (`src/ui/header-fit.ts`). Closes with Escape or a tap outside; the button marks the current section when it is inside.
- macOS: a single universal app (Apple Silicon and Intel) built by one job, replacing the two separate macOS jobs; `latest.json` lists it for both architectures. Not run yet on GitHub.
- Courts PDF, next to the court of the phase on the wheel page ("Export the 12 courts as PDF"): the courts of the 12 phases as a booklet to print and fold (A4 landscape sheets, one A5 page for each phase, with cover, keys and notes), A4 portrait, A4 landscape or the A5 pages in reading order; editable SVGs too.
- Stacked layout (phone): links under the wheel slide to the court and to the table, and a link above them goes back to the wheel; the wheel stays first. Hidden when the views are side by side.
- The language is a drop-down with flag and code (IT, EN) as in VolleyReport, closing on a choice, Escape or a tap elsewhere.
- Court sheets (not yet reachable from the interface): the builder that places the courts of the 12 phases on A4 pages, with its tests.
- Import of Italian scoresheets (referto di gara, PDF) in Statistics, valid for Italy (FIPAV scoresheets with text): the reader is the parser of analisirefertogara copied at tag v0.44 by `scripts/sync-referto.mjs` (only the files needed for scoresheets with text; the OCR for scoresheets printed as images is not included, a stub tells the user to try https://refertogara.volleyserve.it, as it does for any scoresheet that cannot be read). The scoresheet does not say who the setter is: the user chooses the jersey number, and rallies in which that player is not on court are left out and counted as excluded. The PDF is read on the device. Tested with the output of the parser for the demo scoresheet of analisirefertogara (players renamed with their numbers) and, by hand in Chrome, with the demo PDF itself. About 3 MB more in the offline cache of the PWA (pdf.js, its worker, standard fonts).
- Import of Tiebreak Tech databases (.db) in Statistics: the reader (SQLite, WebAssembly) is copied from OpenVolleyScout and loaded only when a .db is opened, so the app stays light for everyone else; the user picks the game of the file and the team, and the rallies are counted with the same code as for .dvw. Tested with an invented database built in the tests (no real Tiebreak Tech file is in the repository). The engine adds about 0.7 MB to the offline cache of the PWA.
- Import of Data Volley scout files (.dvw, also those of OpenVolleyScout) in Statistics: the parser is copied from OpenVolleyScout (provenance in `docs/credits.md`), the user picks which team of the file is read, the rallies are counted per rotation (BP/CP) and the roster is checked before use.
- The arrows of the phase court say the phase in words ("we are receiving in P1 - opponents are serving in P6"), with the action and the rotation highlighted.
- Phase court: arrows at the two ends above the court step to the previous and next phase; the wheel outlines the chosen phase with a heavy orange outline and tint, while the starting phase keeps its own dashed navy outline (both stay visible when they are the same slice). The court shows only serve and reception (the other moments stay in Lineups). "Our team starts in" Serve / Receive replaces "We serve / They serve".
- The front-row roles are also written on every slice of the wheel (screen, SVG and printable hexagons), from the same rule as the tactical table. FAQ and Information link scout.volleyserve.it and refertogara.volleyserve.it.
- Tactical table: under ATT2/ATT3 the front-row roles (position 4, 3, 2) of each rotation, in Italian (P, O, S1, S2, C1, C2) and English (SET, OPP, OH1, OH2, MB1, MB2).
- The language is the first supported language of the browser (English when none is set or supported); the header switch uses flags, with the language name as accessible label.
- PWA: offline service worker generated at build time (versioned cache of every build file). A new version installs in the background and waits: the page shows "Update now" and never swaps silently. Web and PWA only, not in the Tauri apps.
- History of choices and coach profiles (section History): record a choice from the Criteria tab with the recommended, the chosen and, later, the start really used, the reason and the engine version; local profiles; habits inferred from past choices (counts and reliability, the result is never used), declared weights and corrections, reset, export as JSON, delete.
- "Personal" criterion: orders the starts with the weights of the requests and of the data from the coach's profile, with an explanation of where each weight comes from.
- The wheel turns with a short animation when the inner hexagon changes rotation (skipped with the "reduce motion" setting).
- Interface colours inspired by the logo (navy, teal, orange) in the light and dark themes, on the court and on the wheel lines; the meaning colours are unchanged.
- Tactical requests can be written as "always in front of" (coverage `always`) and with hints for serve-rotation requests.
- Matchup wheel with the outer hexagon (opposing team) and the inner one (your team) that you can turn, with S/R slices, the setter position and ATT2/ATT3, and all 12 phases of the set visible at once.
- Tactical table with the six rotations in serve (BP) and in receive (CP), shared with the wheel.
- Printable board: two-page A4 vector PDF with assembly instructions, colour, colour-blind and black and white versions, plus editable SVG.
- Teams and rosters, lineups (duplicate, libero optional), and a court drawn from the same scene as the wheel: vertical or horizontal, both teams, setter ring, six views (rotation, reception, attack, serve, block, defence).
- The court sits beside the wheel and follows the selected phase: who serves, who receives and both rotations ("My team in P4", "Opponent in P1"); the matchups are tags on the net.
- Demo squads from the OpenVolleyScout demo match: Hollywood Blockers (ours) against Melodic Spikers, with their first-set lineups, chosen at once when loaded.
- Tactics section: say what you want (a player against a player, a setter at the net, ATT2/ATT3, who serves, the start), with priority, must and scope; compare the 72 starts, see the non-dominated ones, the conflicts between requests and an explanation of each start. Tactical only, no statistics; the final choice stays yours.
- Standard reception and defence schemes, custom schemes you draw by dragging and save in the local archive, positional-fault check for reception (FIVB 2025-2028).
- Net matchups after the exchange of roles (4 against 2, 3 against 3, 2 against 4), derived from roles, with the opponent faced by a selected player highlighted. Works with roles only, without a team.
- Statistics section (optional): import `.json`, a share string or URL (`matchup-rotations` v1) or a Referto Volley `.zrv` archive, or type the rally counts; check what was read before using it; the 12 starts estimated with the OpenVolleyScout engine (set win estimate, worst/best case over the opponent starts, reliability and sample). Without data it says so and the rest works.
- Criteria tab in Tactics: the starts by my requests, by the data, best compromise (weights you set) or most robust (worst case over the opponent starts), with both axes in their own columns, non-dominated starts, and an explanation of where a start is best and where another does better.
- Phase weighting by expected visits (optional, needs the data of both teams); uncertainty of the set win estimate (10th-90th percentile and share of simulations where a start beats the first of the table); players check of a `.zrv` archive; CSV of the criteria table.
- MatchUp logo (light and dark), favicon, PWA manifest and icons, Tauri app icons; the application colour is now the logo navy (light theme) and teal (dark theme).
- Header like VolleyReport: Documentation link, FAQ (11 questions, closed answers), accessibility menu (theme, text size, wheel colours, no animations; also follows the system) and language; wraps on phones.
- Tactics screen in four tabs (Teams, Requests, Comparison, Chosen start).
- Italian and English, light, dark and high contrast themes, text size, offline use.
