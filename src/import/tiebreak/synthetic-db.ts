// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Test helper, not used by the app: a tiny Tiebreak Tech database with invented teams (Aurora Volley and Boreal Club)
// and four invented rallies. Only the tables and columns the parser reads exist. Not a real file.

import initSqlJs from 'sql.js';

const SCHEMA = `
CREATE TABLE team (id INTEGER, name TEXT, ourteam INTEGER);
CREATE TABLE player (id INTEGER, name TEXT, surname TEXT, current_team INTEGER, jersey INTEGER, default_role INTEGER, titolare INTEGER);
CREATE TABLE convocazioni (id INTEGER, game_id INTEGER, team_id INTEGER, player_id INTEGER, jersey INTEGER, role_id INTEGER,
  starting_pos INTEGER, captain INTEGER, starting_pos2 INTEGER, starting_pos3 INTEGER, starting_pos4 INTEGER, starting_pos5 INTEGER);
CREATE TABLE manifestazione (id INTEGER, descr TEXT);
CREATE TABLE game (id INTEGER, home_team INTEGER, visitors_team INTEGER, homescore INTEGER, visitorscore INTEGER, date INTEGER, manifestazione INTEGER);
CREATE TABLE game_finished (id INTEGER, open INTEGER, time INTEGER, ourteam_id INTEGER, video_file TEXT);
CREATE TABLE sset (id INTEGER, game INTEGER, homescore INTEGER, visitorscore INTEGER, duration INTEGER, homeserve INTEGER, sset_number INTEGER, open INTEGER);
CREATE TABLE event (id INTEGER, sset INTEGER, time INTEGER, homescore INTEGER, visitorscore INTEGER, inplay INTEGER, ERROR INTEGER,
  IP_player INTEGER, IP_fondamentale INTEGER, OP_other_type INTEGER, mark INTEGER, pos_palleggiatore INTEGER, opponent_setterpos INTEGER,
  pos_giocatore INTEGER, ATT_cono TEXT, ATT_type INTEGER, SERVE_type INTEGER, SERVE_from INTEGER, SERVE_direction INTEGER,
  SET_type INTEGER, num_giocatori_muro INTEGER, BLOCK_num_players INTEGER, SET_chiamata INTEGER, team INTEGER,
  SUBSTITUTION_player_in INTEGER, SUBSTITUTION_player_out INTEGER, azione INTEGER, ERROR_type INTEGER);
CREATE TABLE azione (id INTEGER, start_event INTEGER, end_event INTEGER, team_won INTEGER);
CREATE TABLE d_SET_chiamata (id INTEGER, descr TEXT);
`;

const HOME = [[101, 'Rinaldi', 'Elena', 4, 1, 1], [102, 'Conti', 'Sofia', 7, 2, 2], [103, 'Bellini', 'Marta', 9, 3, 3],
  [104, 'De Luca', 'Chiara', 11, 5, 4], [105, 'Moretti', 'Giulia', 14, 2, 5], [106, 'Ferraro', 'Alice', 16, 3, 6]] as const;
const AWAY = [[201, 'Novak', 'Klara', 1, 1, 1], [202, 'Keller', 'Hanna', 5, 2, 2], [203, 'Bauer', 'Lina', 8, 3, 3],
  [204, 'Vogel', 'Mila', 10, 5, 4], [205, 'Weber', 'Tessa', 12, 2, 5], [206, 'Krause', 'Ines', 15, 3, 6]] as const;

/** One set, four rallies. team 1 = home, team 2 = away; (home setter position, away setter position) per serve. */
export async function buildDb(): Promise<Uint8Array> {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  db.run(SCHEMA);
  db.run('INSERT INTO team VALUES (1, ?, 1), (2, ?, 0)', ['Aurora Volley', 'Boreal Club']);
  let c = 1;
  for (const [teamId, roster] of [[1, HOME], [2, AWAY]] as const) {
    for (const [id, name, surname, jersey, role, pos] of roster) {
      db.run('INSERT INTO player VALUES (?, ?, ?, ?, ?, ?, 1)', [id, name, surname, teamId, jersey, role]);
      db.run('INSERT INTO convocazioni VALUES (?, 1, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0)', [c++, teamId, id, jersey, role, pos]);
    }
  }
  db.run("INSERT INTO manifestazione VALUES (999, 'Synthetic Cup')");
  db.run('INSERT INTO game VALUES (1, 1, 2, 1, 0, 20260412, 999), (2, 2, 1, 0, 0, 20260419, 999)');
  db.run("INSERT INTO game_finished VALUES (1, 0, 1775990400, 1, ''), (2, 0, 1776595200, 1, '')");
  db.run('INSERT INTO sset VALUES (1, 1, 2, 2, 10, 1, 1, 0)');
  const rally = (id: number, server: 1 | 2, homeSetter: number, awaySetter: number, winner: 1 | 2, home: number, away: number) => {
    const own = server === 1 ? homeSetter : awaySetter;
    const opp = server === 1 ? awaySetter : homeSetter;
    db.run(
      `INSERT INTO event (id, sset, time, homescore, visitorscore, inplay, ERROR, IP_player, IP_fondamentale, mark,
        pos_palleggiatore, opponent_setterpos, pos_giocatore, SERVE_type, SERVE_from, SERVE_direction, team, azione, ERROR_type)
       VALUES (?, 1, ?, ?, ?, 1, 0, ?, 6, 2, ?, ?, 1, 2, 1, 6, ?, ?, 0)`,
      [id, 10203456 + id * 1000, home, away, server === 1 ? 101 : 201, own, opp, server, id],
    );
    db.run('INSERT INTO azione VALUES (?, ?, ?, ?)', [id, id, id, winner]);
  };
  // The file does not say who won a rally: the parser reads it from the running score stamped on the events,
  // so each rally carries the score before it and the set closes 2-2.
  rally(1, 1, 1, 5, 1, 0, 0); // home serves, home P1 against away P5, home wins
  rally(2, 1, 1, 5, 2, 1, 0); // same, away wins
  rally(3, 2, 1, 4, 1, 1, 1); // away serves, away P4 against home P1, home wins
  rally(4, 2, 1, 4, 2, 2, 1); // same, away wins
  const bytes = db.export();
  db.close();
  return bytes;
}
