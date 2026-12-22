// BotArena UI: five screens over one deterministic engine — Arena live duel, Replay
// from seed, round-robin Leaderboard, Version comparison, and the Developer page.
// Every screen renders from a real duel log; nothing here is a mock-up.

import { runDuel, DUEL_RULES } from './engine-sealed-bid-duel.js';
import { BUILT_IN_BOTS, TAKTIK_V1, botById } from './bots-sprint-marge-taktik-zufall.js';
import { runRoundRobinLeague } from './leaderboard-round-robin.js';
import { compareBotVersions } from './version-comparison-diff.js';
import { BOT_INTERFACE_EXAMPLE, exportDuelLogJson, downloadDuelLog, importDuelLogJson } from './developer-bot-interface.js';

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('shot') || 'arena',
  botAId: params.get('a') || 'taktik',
  botBId: params.get('b') || 'marge',
  seed: Number(params.get('seed') || 777),
  step: Number(params.get('step') || 37), // orders revealed, 0..60 across both legs
  playing: false,
  timer: null,
  league: null,
  versions: null,
  importNote: '',
};
if (state.screen === 'league') state.screen = 'leaderboard';
state.log = runDuel(botById(state.botAId), botById(state.botBId), state.seed);
if (state.screen === 'replay' && !params.get('step')) state.step = 45;

const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** A distinct little robot face per bot, drawn in its own colour. */
export function robotFace(bot, size = 58) {
  const eyes = {
    sprint: '<circle cx="34" cy="46" r="6"/><circle cx="66" cy="46" r="6"/>',
    marge: '<rect x="26" y="40" width="16" height="9" rx="4"/><rect x="58" y="40" width="16" height="9" rx="4"/>',
    taktik: '<circle cx="34" cy="46" r="6"/><rect x="58" y="40" width="16" height="9" rx="4"/>',
    'zufall-fix': '<circle cx="34" cy="42" r="5"/><circle cx="66" cy="52" r="7"/>',
    sniper: '<circle cx="50" cy="46" r="9"/><circle cx="50" cy="46" r="3" fill="#0b0e17"/>',
    banker: '<rect x="27" y="41" width="14" height="14" rx="3"/><rect x="59" y="41" width="14" height="14" rx="3"/>',
  }[bot.id] || '<circle cx="34" cy="46" r="6"/><circle cx="66" cy="46" r="6"/>';
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">
    <line x1="50" y1="8" x2="50" y2="24" stroke="${bot.color}" stroke-width="6" stroke-linecap="round"/>
    <circle cx="50" cy="8" r="7" fill="${bot.color}"/>
    <rect x="12" y="24" width="76" height="62" rx="16" fill="#0d1322" stroke="${bot.color}" stroke-width="5"/>
    <g fill="${bot.color}">${eyes}</g>
    <rect x="36" y="66" width="28" height="7" rx="3.5" fill="${bot.color}"/>
  </svg>`;
}

/** Totals, capacity and orders won for both bots after `step` revealed orders. */
export function prefixState(log, step) {
  const out = {
    scoreA: 0, scoreB: 0, legScoreA: 0, legScoreB: 0,
    capacityA: DUEL_RULES.startCapacity, capacityB: DUEL_RULES.startCapacity,
    wonA: 0, wonB: 0, leg: step > 30 ? 2 : 1,
  };
  let seen = 0;
  for (const leg of log.legs) {
    if (seen >= step) break;
    const aIsSeatA = leg.seatA === log.botA;
    if (leg.leg === 2 && step > 30) { out.legScoreA = 0; out.legScoreB = 0; out.capacityA = 24; out.capacityB = 24; }
    for (const e of leg.entries) {
      if (seen >= step) break;
      seen++;
      out.scoreA = (aIsSeatA ? e.scoreA : e.scoreB) + (leg.leg === 2 ? log.legs[0].scoreA : 0);
      out.scoreB = (aIsSeatA ? e.scoreB : e.scoreA) + (leg.leg === 2 ? log.legs[0].scoreB : 0);
      out.legScoreA = aIsSeatA ? e.scoreA : e.scoreB;
      out.legScoreB = aIsSeatA ? e.scoreB : e.scoreA;
      out.capacityA = aIsSeatA ? e.capacityA : e.capacityB;
      out.capacityB = aIsSeatA ? e.capacityB : e.capacityA;
      if (e.winnerSeat) {
        const winnerIsA = (e.winnerSeat === 'A') === aIsSeatA;
        if (winnerIsA) out.wonA++; else out.wonB++;
      }
    }
  }
  return out;
}

function currentEntry() {
  if (state.step === 0) return null;
  const leg = state.step > 30 ? state.log.legs[1] : state.log.legs[0];
  return leg.entries[(state.step - 1) % 30];
}

function botOptions(selected) {
  return BUILT_IN_BOTS.map((b) => `<option value="${b.id}" ${b.id === selected ? 'selected' : ''}>${b.name}</option>`).join('');
}

function controlsHtml() {
  return `<div class="controls">
    <label>BOT A</label><select id="selA">${botOptions(state.botAId)}</select>
    <span class="vs">VS</span>
    <label>BOT B</label><select id="selB">${botOptions(state.botBId)}</select>
    <label>SEED</label><input type="number" id="seedIn" value="${state.seed}">
    <button class="btn amber" id="newDuel">New duel</button>
    <button class="btn" id="stepBack">◀ Step</button>
    <button class="btn primary" id="playBtn">${state.playing ? '❚❚ Pause' : '▶ Play'}</button>
    <button class="btn" id="stepFwd">Step ▶</button>
    <span style="margin-left:auto;font-size:15px;color:var(--muted);font-weight:700">
      Order <b style="color:var(--ink)">${Math.min(state.step, 60)} / 60</b> · Leg ${state.step > 30 ? 2 : 1} of 2 (seats ${state.step > 30 ? 'swapped' : 'as drawn'})</span>
  </div>`;
}

function botCard(bot, seat, score, legScore, capacity, won, isWinning) {
  const pips = Array.from({ length: 24 }, (_, i) => `<span class="pip ${i < capacity ? 'full' : ''}"></span>`).join('');
  return `<section class="botcard ${isWinning ? 'winning' : ''}" style="color:${bot.color}">
    <div class="bothead">${robotFace(bot)}<div>
      <div class="botname" style="color:${bot.color}">${bot.name}</div>
      <div class="bottag">${bot.tagline}</div>
      <span class="seatbadge" style="color:var(--ink)">SEAT ${seat}${seat === 'A' ? ' · TIE PRIORITY' : ''}</span></div></div>
    <div class="bigscore" style="color:var(--ink)">${score}</div>
    <div class="scorelabel">TOTAL POINTS · LEG ${legScore}</div>
    <div class="caplabel"><span>CAPACITY LEFT</span><span style="color:var(--ink)">${capacity} / 24 units</span></div>
    <div class="pips">${pips}</div>
    <div class="botstats"><span>Orders won <b>${won}</b></span><span>Cost <b>3</b>/unit</span></div>
  </section>`;
}

function orderCard(entry, botA, botB) {
  const order = entry || { ...state.log.orders[0], leg: 1, index: 0 };
  const legSeatA = order.leg === 1 ? botA : botB;
  const legSeatB = order.leg === 1 ? botB : botA;
  const sizePips = Array.from({ length: 5 }, (_, i) => `<i class="${i < order.size ? 'on' : ''}"></i>`).join('');
  const bidCard = (bot, bid, valid, seat) => {
    const won = entry && entry.winnerSeat === seat;
    const label = !entry ? 'SEALED' : bid === null ? 'PASS' : bid;
    const note = !entry ? 'hidden until reveal' : won ? `wins · earns +${entry.earned}` : valid && bid === (seat === 'A' ? entry.bidB : entry.bidA) ? 'equal bid — Seat A priority' : valid ? 'valid, outbid' : bid === null ? 'passed' : 'not valid';
    return `<div class="bidcard ${won ? 'won' : ''}" style="color:${bot.color}">
      <div class="who" style="color:${bot.color}">${bot.name} · SEAT ${seat}</div>
      <div class="bid" style="color:var(--ink)">${label}</div>
      <div class="note">${note}</div></div>`;
  };
  const winnerBot = entry && entry.winnerSeat ? (entry.winnerSeat === 'A' ? legSeatA : legSeatB) : null;
  return `<section class="ordercard">
    <div class="ordertop">LEG ${order.leg} · ORDER <b>${order.index + 1} / 30</b> · SEALED BIDS REVEALED</div>
    <div class="orderfacts">
      <div class="fact"><div class="k">ORDER SIZE</div><div class="v">${order.size} units</div><div class="sizepips">${sizePips}</div></div>
      <div class="fact"><div class="k">PRICE CEILING</div><div class="v" style="color:var(--amber)">${order.ceiling}</div><div class="k" style="margin-top:6px">MAX PAY</div></div>
      <div class="fact"><div class="k">COST 3 × ${order.size}</div><div class="v" style="color:var(--pink)">${order.cost}</div><div class="k" style="margin-top:6px">BID MUST BEAT THIS</div></div>
    </div>
    <div class="bids">${bidCard(legSeatA, entry?.bidA, entry?.validA, 'A')}<div class="bidvs">LOWEST<br>VALID<br>WINS</div>${bidCard(legSeatB, entry?.bidB, entry?.validB, 'B')}</div>
    <div class="winnerline">${!entry ? 'Press play — both bids are sealed.' : winnerBot
      ? `<span style="color:${winnerBot.color}">${winnerBot.name}</span> takes order ${order.index + 1} · +${entry.earned} pts`
      : 'No valid bid — order goes to nobody'}</div>
    <div class="whyline">${entry ? esc(entry.why) : 'Each bot sees the size, the ceiling and its own capacity, then bids hidden or passes.'}</div>
  </section>`;
}

function stripHtml() {
  const botA = botById(state.log.botA); const botB = botById(state.log.botB);
  const rows = state.log.legs.map((leg, li) => {
    const cells = leg.entries.map((e, i) => {
      const global = li * 30 + i + 1;
      if (global > state.step) return `<span class="cell todo">${i + 1}</span>`;
      if (!e.winnerSeat) return `<span class="cell none ${global === state.step ? 'now' : ''}">✕</span>`;
      const winner = (e.winnerSeat === 'A') === (leg.seatA === state.log.botA) ? botA : botB;
      return `<span class="cell ${global === state.step ? 'now' : ''}" style="background:${winner.color}">+${e.earned}</span>`;
    }).join('');
    return `<div class="strip">${cells}</div>`;
  }).join('');
  return `<div class="stripwrap">
    <div class="striplabel"><span>LEG 1 — ${botA.name} HOLDS SEAT A</span><span>LEG 2 — SEATS SWAPPED, SAME 30 ORDERS</span>
    <span><span style="color:${botA.color}">■</span> ${botA.name} &nbsp;<span style="color:${botB.color}">■</span> ${botB.name} &nbsp;✕ nobody</span></div>
    ${rows}</div>`;
}

const RULES_LINE = `<div class="rules"><b>30 orders</b> · size 1–5 · ceiling 8–28 · <b>24 capacity</b> each · cost <b>3/unit</b> ·
  lowest valid bid wins · tie → <b>Seat A</b> · winner earns bid − cost · played <b>twice, seats swapped</b></div>`;

function renderArena() {
  const botA = botById(state.botAId); const botB = botById(state.botBId);
  const pre = prefixState(state.log, state.step);
  const seatOfA = pre.leg === 1 ? 'A' : 'B';
  app.innerHTML = `${controlsHtml()}
    <div class="arena-grid">
      ${botCard(botA, seatOfA, pre.scoreA, pre.legScoreA, pre.capacityA, pre.wonA, pre.scoreA > pre.scoreB)}
      ${orderCard(currentEntry(), botA, botB)}
      ${botCard(botB, seatOfA === 'A' ? 'B' : 'A', pre.scoreB, pre.legScoreB, pre.capacityB, pre.wonB, pre.scoreB > pre.scoreA)}
    </div>
    ${stripHtml()}${RULES_LINE}`;
  bindControls();
}

function renderReplay() {
  const botA = botById(state.log.botA); const botB = botById(state.log.botB);
  const entry = currentEntry() || state.log.legs[0].entries[0];
  const pre = prefixState(state.log, Math.max(state.step, 1));
  const rows = [];
  const from = Math.max(0, Math.min(state.step - 8, 45));
  for (let g = from; g < Math.min(from + 15, 60); g++) {
    const leg = state.log.legs[g > 29 ? 1 : 0]; const e = leg.entries[g % 30];
    const winner = e.winnerSeat ? ((e.winnerSeat === 'A') === (leg.seatA === state.log.botA) ? botA : botB) : null;
    rows.push(`<tr class="${g + 1 === state.step ? 'now' : ''}"><td>L${leg.leg} #${e.index + 1}</td>
      <td>${e.size}u · ceil ${e.ceiling}</td><td class="num">${e.bidA ?? 'pass'} / ${e.bidB ?? 'pass'}</td>
      <td style="color:${winner ? winner.color : 'var(--muted)'}">${winner ? `${winner.name} +${e.earned}` : 'nobody'}</td></tr>`);
  }
  app.innerHTML = `
    <div class="replay-hero">
      <div><div class="k">REPLAY SEED</div><div class="seedv mono">${state.log.seed}</div></div>
      <div><div class="k">DUEL-LOG HASH</div><div class="hashv mono">#${state.log.hash}</div></div>
      <div style="margin-left:auto;text-align:right">
        <div style="font-size:24px;font-weight:900"><span style="color:${botA.color}">${botA.name}</span> ${state.log.totalA}
          — ${state.log.totalB} <span style="color:${botB.color}">${botB.name}</span></div>
        <div style="color:var(--muted);font-size:15px;font-weight:700">Same seed + same bots = this exact log, every time. Step ${Math.max(state.step, 1)} / 60.</div>
      </div>
    </div>
    <div class="controls">
      <button class="btn" id="stepBack">◀ Prev order</button>
      <input type="range" id="scrub" min="1" max="60" value="${Math.max(state.step, 1)}" style="flex:1">
      <button class="btn" id="stepFwd">Next order ▶</button>
      <button class="btn amber" id="exportBtn">Export log JSON</button>
    </div>
    <div class="replay-grid">
      <div>${orderCard(entry, botA, botB)}
        <div class="rules" style="text-align:left;margin-top:10px">Running total after this order:
          <b style="color:${botA.color}">${botA.name} ${pre.scoreA}</b> — <b style="color:${botB.color}">${botB.name} ${pre.scoreB}</b>
          · capacity ${pre.capacityA} vs ${pre.capacityB}</div></div>
      <section class="panel"><h3>DUEL LOG — EVERY ORDER, BOTH LEGS</h3>
        <table class="logtable"><tr><th>ORDER</th><th>SIZE · CEILING</th><th class="num">BIDS SEAT A/B</th><th>RESULT</th></tr>${rows.join('')}</table>
      </section>
    </div>`;
  document.getElementById('scrub').addEventListener('input', (ev) => { state.step = Number(ev.target.value); render(); });
  document.getElementById('stepBack').onclick = () => { state.step = Math.max(1, state.step - 1); render(); };
  document.getElementById('stepFwd').onclick = () => { state.step = Math.min(60, state.step + 1); render(); };
  document.getElementById('exportBtn').onclick = () => downloadDuelLog(state.log);
}

function renderLeaderboard() {
  state.league = state.league || runRoundRobinLeague();
  const { ranked, matrix, seeds, duels } = state.league;
  const rows = ranked.map((r, i) => `<tr>
    <td style="font-size:20px">${i + 1}</td>
    <td><span class="dot" style="background:${r.bot.color}"></span>${r.bot.name}<div style="font-size:12.5px;color:var(--muted);font-weight:600">${r.bot.tagline}</div></td>
    <td class="num">${r.played}</td><td class="num">${r.wins}</td><td class="num">${r.draws}</td><td class="num">${r.losses}</td>
    <td class="num" style="font-size:21px;color:var(--amber)">${r.leaguePoints}</td>
    <td class="num">${r.averageScore.toFixed(1)}</td><td class="num">${r.ordersWon}</td></tr>`).join('');
  const head = BUILT_IN_BOTS.map((b) => `<th style="color:${b.color};text-align:center">${b.name.split(' ')[0]}</th>`).join('');
  const matrixRows = BUILT_IN_BOTS.map((a) => `<tr><td style="color:${a.color}">${a.name}</td>${BUILT_IN_BOTS.map((b) => {
    if (a.id === b.id) return '<td style="color:#39415e">—</td>';
    const m = matrix[a.id][b.id];
    return `<td class="${m.wins > m.losses ? 'win' : m.wins < m.losses ? 'lose' : ''}">${m.wins}W ${m.draws}D ${m.losses}L</td>`;
  }).join('')}</tr>`).join('');
  app.innerHTML = `<style>.panel table{font-size:17px}.panel td{padding:9px 8px}.matrix td{padding:8px 4px}</style>
    <div class="controls"><span style="font-size:19px;font-weight:900">ROUND-ROBIN LEAGUE</span>
      <span style="color:var(--muted);font-weight:700">6 bots · 15 pairs · ${seeds.length} seeds each · ${duels} duels · every duel plays both seat orders · 3 pts a win, 1 a draw</span></div>
    <div style="display:grid;grid-template-columns:1fr 560px;gap:14px">
      <section class="panel"><h3>LEAGUE TABLE</h3>
        <table><tr><th>#</th><th>BOT</th><th class="num">P</th><th class="num">W</th><th class="num">D</th><th class="num">L</th>
        <th class="num">LEAGUE PTS</th><th class="num">AVG SCORE</th><th class="num">ORDERS WON</th></tr>${rows}</table>
        <div class="rules" style="text-align:left">SPRINT wins the league on volume; MARGE posts the fattest average score.
        Capacity is the real currency — 24 units against 30 orders.</div></section>
      <section class="panel"><h3>HEAD-TO-HEAD (W-D-L PER PAIR)</h3>
        <table class="matrix"><tr><th></th>${head}</tr>${matrixRows}</table></section>
    </div>${RULES_LINE}`;
}

function renderVersions() {
  state.versions = state.versions || compareBotVersions();
  const v = state.versions;
  const maxScore = Math.max(...v.perOpponent.flatMap((o) => [o.scoreX, o.scoreY]));
  const bars = v.perOpponent.map((o) => `
    <div style="font-size:16px;font-weight:900;margin-top:8px">vs <span style="color:${o.opponent.color}">${o.opponent.name}</span>
      <span style="color:var(--muted);font-size:13.5px">same ${o.seeds} seeds · duel wins v1 ${o.winsX} → v2 ${o.winsY}</span></div>
    <div class="bar-row"><span style="color:#7d8aa5">TAKTIK v1</span><div class="bar"><i style="width:${(o.scoreX / maxScore) * 100}%;background:#7d8aa5"></i></div><span class="num">${o.scoreX}</span></div>
    <div class="bar-row"><span style="color:var(--teal)">TAKTIK v2</span><div class="bar"><i style="width:${(o.scoreY / maxScore) * 100}%;background:var(--teal)"></i></div><span class="num">${o.scoreY} <span style="color:var(--teal)">+${o.diff}</span></span></div>`).join('');
  const changed = v.changedOrders.slice(0, 6).map((c) => `<tr>
    <td>vs ${c.opponent} · seed ${c.seed} · L${c.leg} #${c.order}</td><td>${c.size}u · ceil ${c.ceiling}</td>
    <td class="num">${c.bidX ?? 'pass'} → ${c.bidY ?? 'pass'}</td>
    <td class="num">${c.earnedX} → ${c.earnedY}</td>
    <td class="num" style="color:${c.delta >= 0 ? 'var(--teal)' : 'var(--pink)'}">${c.delta >= 0 ? '+' : ''}${c.delta}</td></tr>`).join('');
  app.innerHTML = `
    <div class="controls"><span style="font-size:19px;font-weight:900">VERSION COMPARISON — IDENTICAL TASKS</span>
      <span style="color:var(--muted);font-weight:700">TAKTIK v1 (flat cost+4) vs TAKTIK v2 (capacity-pressure adaptive) · same 3 opponents · same 8 seeds · ${v.duels} duels each</span>
      <span style="margin-left:auto;font-size:24px;font-weight:900">${v.totalX} → <span style="color:var(--teal)">${v.totalY} (+${v.diff})</span></span></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      <section class="panel"><h3>TOTAL SCORE BY OPPONENT</h3>${bars}</section>
      <section class="panel"><h3>ORDERS WHERE THE RESULT CHANGED (${v.changedOrders.length} OF 1440)</h3>
        <table class="logtable"><tr><th>TASK</th><th>ORDER</th><th class="num">BID v1 → v2</th><th class="num">EARNED</th><th class="num">Δ</th></tr>${changed}</table>
        <div class="rules" style="text-align:left">v2 stops donating capacity to cheap orders and spends the tank before the clock runs out.</div></section>
    </div>
    <div class="devstrip">
      <pre class="code" style="font-size:12.5px;padding:9px 14px;line-height:1.4">// Developer: a bot is bid(visibleState) → integer bid | null (pass). Full page under DEVELOPER.
bid(state) { if (state.myCapacity &lt; state.orderSize) return null;
  const bid = Math.min(state.cost + 5, state.priceCeiling);
  return bid &gt; state.cost ? bid : null; }</pre>
      <section class="panel" style="padding:12px 16px"><h3 style="margin-bottom:7px">DUEL LOG JSON</h3>
        <div style="display:flex;gap:9px"><button class="btn amber" id="exportBtn2">Export current duel</button>
        <button class="btn" id="gotoDev">Import &amp; verify</button></div>
        <div style="color:var(--muted);font-size:13.5px;font-weight:700;margin-top:8px">Seed ${state.log.seed} · hash #${state.log.hash} — import re-runs the duel and checks the hash.</div></section>
    </div>`;
  document.getElementById('exportBtn2').onclick = () => downloadDuelLog(state.log);
  document.getElementById('gotoDev').onclick = () => { state.screen = 'developer'; render(); };
}

function renderDeveloper() {
  app.innerHTML = `
    <div class="controls"><span style="font-size:19px;font-weight:900">DEVELOPER — WRITE A BOT, REPLAY ANY DUEL</span>
      <span style="color:var(--muted);font-weight:700">Static files, no network, no build step. Open game/index.html and play.</span></div>
    <div style="display:grid;grid-template-columns:1.15fr 1fr;gap:14px">
      <section class="panel"><h3>THE BOT INTERFACE</h3><pre class="code">${esc(BOT_INTERFACE_EXAMPLE)}</pre></section>
      <div>
        <section class="panel" style="margin-bottom:12px"><h3>EXPORT — FULL DUEL LOG JSON (SEED ${state.log.seed} · #${state.log.hash})</h3>
          <textarea readonly id="exportText">${esc(exportDuelLogJson(state.log).slice(0, 900))}…</textarea>
          <div style="display:flex;gap:9px;margin-top:9px"><button class="btn amber" id="dlBtn">Download duel log</button>
          <button class="btn" id="copyBtn">Copy JSON</button></div></section>
        <section class="panel"><h3>IMPORT — PASTE A LOG, WE RE-RUN IT AND CHECK THE HASH</h3>
          <textarea id="importText" placeholder='{"format":"botarena-duel-log/v1","seed":777,"botA":"taktik","botB":"marge","hash":"…"}'></textarea>
          <div style="display:flex;gap:9px;margin-top:9px;align-items:center"><button class="btn primary" id="importBtn">Import &amp; verify</button>
          <span style="font-weight:800;font-size:14.5px">${esc(state.importNote)}</span></div></section>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:10px;margin-top:12px">
      ${BUILT_IN_BOTS.map((b) => `<section class="panel" style="text-align:center;padding:10px 6px">${robotFace(b, 44)}
        <div style="font-weight:900;color:${b.color};font-size:15px">${b.name}</div>
        <div style="color:var(--muted);font-size:12px;font-weight:700">${b.tagline}</div></section>`).join('')}
    </div>`;
  document.getElementById('dlBtn').onclick = () => downloadDuelLog(state.log);
  document.getElementById('copyBtn').onclick = () => navigator.clipboard?.writeText(exportDuelLogJson(state.log));
  document.getElementById('importBtn').onclick = () => {
    const result = importDuelLogJson(document.getElementById('importText').value);
    if (result.ok) {
      state.log = result.log; state.botAId = result.log.botA; state.botBId = result.log.botB;
      state.seed = result.log.seed; state.step = 60;
      state.importNote = `✓ Hash verified — replaying seed ${result.log.seed}.`;
      state.screen = 'replay';
    } else state.importNote = `✕ ${result.error}`;
    render();
  };
}

function bindControls() {
  const restart = () => {
    state.botAId = document.getElementById('selA').value;
    state.botBId = document.getElementById('selB').value;
    state.seed = Number(document.getElementById('seedIn').value || 777);
    state.log = runDuel(botById(state.botAId), botById(state.botBId), state.seed);
    state.step = 0; stopPlay(); render();
  };
  document.getElementById('newDuel').onclick = restart;
  document.getElementById('selA').onchange = restart;
  document.getElementById('selB').onchange = restart;
  document.getElementById('stepBack').onclick = () => { stopPlay(); state.step = Math.max(0, state.step - 1); render(); };
  document.getElementById('stepFwd').onclick = () => { stopPlay(); state.step = Math.min(60, state.step + 1); render(); };
  document.getElementById('playBtn').onclick = () => (state.playing ? stopPlay() : startPlay(), render());
}

function startPlay() {
  if (state.step >= 60) state.step = 0;
  state.playing = true;
  state.timer = setInterval(() => {
    state.step = Math.min(60, state.step + 1);
    if (state.step >= 60) stopPlay();
    render();
  }, 650);
}
function stopPlay() { state.playing = false; if (state.timer) clearInterval(state.timer); state.timer = null; }

const SCREENS = [['arena', 'ARENA'], ['replay', 'REPLAY'], ['leaderboard', 'LEADERBOARD'], ['versions', 'VERSIONS'], ['developer', 'DEVELOPER']];
function render() {
  document.getElementById('tabs').innerHTML = SCREENS.map(([id, label]) =>
    `<button data-screen="${id}" class="${state.screen === id ? 'on' : ''}">${label}</button>`).join('');
  document.querySelectorAll('#tabs button').forEach((b) => { b.onclick = () => { stopPlay(); state.screen = b.dataset.screen; render(); }; });
  document.getElementById('seedchip').textContent = `${state.log.seed} · #${state.log.hash}`;
  ({ arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard, versions: renderVersions, developer: renderDeveloper })[state.screen]();
  document.getElementById('status').textContent =
    `BotArena ${state.screen}: ${state.log.botA} vs ${state.log.botB}, seed ${state.log.seed}, step ${state.step} of 60.`;
}

/** Fit the fixed 1280x720 stage into any desktop window. */
export function fitStage() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 720);
  document.getElementById('stage').style.transform = `translate(-50%,-50%) scale(${scale})`;
}
addEventListener('resize', fitStage);
fitStage();
render();

// Test hooks: read the visible state as text, and step the duel deterministically.
window.render_game_to_text = () => JSON.stringify({
  screen: state.screen, botA: state.botAId, botB: state.botBId, seed: state.seed,
  step: state.step, hash: state.log.hash, totalA: state.log.totalA, totalB: state.log.totalB,
  ...prefixState(state.log, state.step),
});
window.advanceTime = (ms) => {
  const steps = Math.max(1, Math.round(ms / 650));
  state.step = Math.min(60, state.step + steps);
  render();
};
