// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Writes the HTML of the social preview (1280 x 640, Italian): the logo, the sentence of the idea and the real wheel of the app
// (the same Scene as everywhere else). The PNG in public/social-preview.png is a screenshot of this page:
//   npx tsx scripts/gen-social.ts page.html && chromium --headless --window-size=1280,640 --screenshot=public/social-preview.png file://$PWD/page.html
import { readFileSync, writeFileSync } from 'node:fs';
import { translator } from '../src/i18n/messages';
import { sceneToSvg } from '../src/render/svg';
import { frontRowLabel, sliceKindLabel } from '../src/render/wheel/roles-label';
import { buildWheelScene } from '../src/render/wheel/scene';

const out = process.argv[2];
if (!out) throw new Error('usage: gen-social.ts <page.html>');
const t = translator('it');
const wheel = sceneToSvg(buildWheelScene({ start: { ra0: 0, rb0: 0, aServesFirst: true }, structureLabel: (s) => t(s === 'ATT2' ? 'att2' : 'att3'), kindLabel: sliceKindLabel(t), rolesLabel: frontRowLabel(t) }));
const logo = readFileSync('public/logo.svg', 'utf8').replace(/<\?xml[^>]*\?>/, '').replace(/ width="506" height="172"/, ' width="440" height="150"');

writeFileSync(out, `<!doctype html><html lang="it"><head><meta charset="utf-8"><style>
*{box-sizing:border-box} html,body{margin:0;width:1280px;height:640px;overflow:hidden;font-family:'Montserrat','Liberation Sans','DejaVu Sans',Arial,sans-serif;color:#163B59}
body{background:linear-gradient(120deg,#eef4f8 0%,#f7f8f6 100%);position:relative}
.bar{position:absolute;left:0;top:0;bottom:0;width:14px;background:#163B59}.bar i{position:absolute;left:0;right:0;bottom:0;height:200px;background:#E59851}
.left{position:absolute;left:74px;top:44px;width:600px}
h1{font-size:46px;line-height:1.12;margin:18px 0 14px;color:#2b2f33}h1 b{color:#E59851}
p{font-size:21px;line-height:1.4;color:#4b5a65;margin:0 0 22px}
.chips{display:flex;gap:12px;flex-wrap:wrap}.chips span{background:#163B59;color:#fff;font-weight:700;font-size:18px;padding:8px 18px;border-radius:30px}
.url{position:absolute;left:74px;bottom:44px;font-size:30px;font-weight:800;color:#0B6F69}
.credit{position:absolute;left:74px;bottom:86px;font-size:18px;color:#4b5a65}
.wheel{position:absolute;right:40px;top:76px;width:520px;height:500px;display:flex;align-items:center;justify-content:center}.wheel svg{display:block;width:520px;height:auto;border-radius:18px;filter:drop-shadow(0 8px 20px rgba(22,59,89,.25))}
</style></head><body><div class="bar"><i></i></div>
<div class="left">${logo}
<h1>L'arte degli incastri<br>nella <b>pallavolo</b></h1>
<p>Due esagoni concentrici, uno per squadra: vedi come si incastrano le rotazioni, il campo di ogni fase e le tue richieste tattiche.</p>
<div class="chips"><span>Funziona offline</span><span>PDF da stampare</span><span>Software libero</span></div></div>
<div class="credit">Da un'idea di Davide Mazzanti</div><div class="url">matchup.volleyserve.it</div>
<div class="wheel">${wheel}</div></body></html>`);
