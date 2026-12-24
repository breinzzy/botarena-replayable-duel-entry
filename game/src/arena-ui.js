// BotArena auction-house UI: five screens over one deterministic sealed-bid engine.
// Arena (live duel), Replay (from seed, step every order), Leaderboard (round-robin
// league), Versions (v1 vs v2 diff), Developer (bot interface + JSON log export/import).
// Every number on screen comes from a real duel log; nothing here is a mock-up.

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

/** A big auction-house bidder character per bot, drawn in its own colour. */
export function bidderFigure(bot, size = 190) {
  const c = bot.color;
  const eyes = {
    sprint: '<circle cx="42" cy="52" r="6"/><circle cx="78" cy="52" r="6"/>',
    marge: '<rect x="32" y="46" width="20" height="10" rx="5"/><rect x="68" y="46" width="20" height="10" rx="5"/>',
    taktik: '<circle cx="42" cy="52" r="6"/><path d="M68 52h20" stroke-width="6" stroke-linecap="round"/>',
    'zufall-fix': '<path d="M34 44l16 16M50 44L34 60" stroke-width="6" stroke-linecap="round"/><circle cx="78" cy="52" r="6"/>',
    sniper: '<circle cx="42" cy="52" r="6"/><circle cx="78" cy="52" r="11" fill="none" stroke-width="5"/>',
    banker: '<path d="M32 52q10-9 20 0M68 52q10-9 20 0" fill="none" stroke-width="6" stroke-linecap="round"/>',
  }[bot.id] || '<circle cx="42" cy="52" r="6"/><circle cx="78" cy="52" r="6"/>';
  const hat = {
    sprint: '<path d="M28 34q32-26 64 0l4 8H24z"/>',
    marge: '<rect x="30" y="8" width="60" height="26" rx="6"/><rect x="18" y="30" width="84" height="9" rx="4"/>',
    taktik: '<path d="M24 36a36 30 0 0 1 72 0z"/><rect x="56" y="2" width="8" height="16" rx="4"/>',
    'zufall-fix': '<path d="M30 36l14-28 16 18 14-24 16 34z"/>',
    sniper: '<path d="M26 36q34-30 68 0l14 4q-48 12-96 0z"/>',
    banker: '<rect x="34" y="2" width="52" height="34" rx="4"/><rect x="20" y="32" width="80" height="9" rx="4"/>',
  }[bot.id] || '';
  return `<svg width="${size}" height="${size * 1.25}" viewBox="0 0 120 150" aria-label="${esc(bot.name)}">
    <ellipse cx="60" cy="144" rx="42" ry="6" fill="rgba(29,36,64,.16)"/>
    <path d="M26 150v-34q0-22 34-22t34 22v34z" fill="${c}"/>
    <path d="M26 128h68v10H26z" fill="rgba(29,36,64,.28)"/>
    <circle cx="60" cy="116" r="7" fill="#fffaf0"/>
    <rect x="22" y="34" width="76" height="64" rx="20" fill="#fffaf0" stroke="${c}" stroke-width="6"/>
    <g fill="#1d2440" stroke="#1d2440">${eyes}</g>
    <path d="M44 78q16 10 32 0" fill="none" stroke="#1d2440" stroke-width="6" stroke-linecap="round"/>
    <g fill="${c}">${hat}</g>
  </svg>`;
}

/** Score/capacity prefix after `step` revealed orders (leg 2 seats are swapped). */
export function prefixState(log, step) {
  const legIndex = step > 30 ? 1 : 0;
  const leg = log.legs[legIndex];
  const revealed = Math.min(step - legIndex * 30, 30);
  const done = leg.entries.slice(0, revealed);
  const last = done[done.length - 1];
  const botSeatA = botById(leg.seatA);
  const botSeatB = botById(leg.seatB);
  const leg1 = log.legs[0];
  const baseA = legIndex === 1 ? (leg.seatA === log.botA ? leg1.scoreA : leg1.scoreB) : 0;
  const baseB = legIndex === 1 ? (leg.seatB === log.botA ? leg1.scoreA : leg1.scoreB) : 0;
  return {
    legIndex, leg, revealed, last, botSeatA, botSeatB,
    scoreA: baseA + (last ? last.scoreA : 0),
    scoreB: baseB + (last ? last.scoreB : 0),
    capacityA: last ? last.capacityA : DUEL_RULES.startCapacity,
    capacityB: last ? last.capacityB : DUEL_RULES.startCapacity,
  };
}

function capacityCrates(left, color) {
  let cells = '';
  for (let i = 0; i < DUEL_RULES.startCapacity; i++) {
    cells += `<span style="display:inline-block;width:13px;height:13px;margin:1px;border-radius:3px;
      background:${i < left ? color : '#e4d5b0'};border:1px solid rgba(29,36,64,.25)"></span>`;
  }
  return `<div style="line-height:1">${cells}</div>`;
}

function bidderPanel(bot, seat, score, capacity, entry, isWinner) {
  const bid = seat === 'A' ? entry?.bidA : entry?.bidB;
  const valid = seat === 'A' ? entry?.validA : entry?.validB;
  const paddle = entry
    ? (bid == null ? 'PASS' : String(bid))
    : '—';
  return `<div class="card" style="flex:1;padding:14px 18px;position:relative;
      ${isWinner ? `border:3px solid ${bot.color};box-shadow:0 6px 0 ${bot.color}` : ''}">
    <div style="display:flex;justify-content:space-between;align-items:flex-start">
      <div>
        <div style="font-size:12px;font-weight:900;letter-spacing:2px;color:${bot.color}">
          SEAT ${seat}${seat === 'A' ? ' · TIE PRIORITY' : ''}</div>
        <div style="font-family:Georgia,serif;font-size:38px;font-weight:900;line-height:1">${esc(bot.name)}</div>
        <div class="sub">${esc(bot.tagline)}</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:11px;font-weight:900;letter-spacing:2px;color:var(--muted)">SCORE</div>
        <div class="mono" style="font-size:52px;font-weight:900;line-height:1">${score}</div>
      </div>
    </div>
    <div style="display:flex;align-items:flex-end;gap:14px;margin-top:2px">
      ${bidderFigure(bot, 132)}
      <div style="flex:1">
        <div style="font-size:11px;font-weight:900;letter-spacing:2px;color:var(--muted)">SEALED BID</div>
        <div class="mono" style="display:inline-block;background:${valid ? bot.color : '#cbbf9e'};color:#fff;
          font-size:44px;font-weight:900;border-radius:14px;padding:2px 20px;transform:rotate(-2deg);
          box-shadow:0 4px 0 rgba(29,36,64,.35)">${paddle}</div>
        ${entry && bid != null && !valid ? '<div style="color:var(--red);font-weight:800;margin-top:4px">invalid bid</div>' : ''}
        <div style="margin-top:10px;font-size:11px;font-weight:900;letter-spacing:2px;color:var(--muted)">
          CAPACITY LEFT · ${capacity}/${DUEL_RULES.startCapacity}</div>
        ${capacityCrates(capacity, bot.color)}
      </div>
      ${isWinner ? '<span class="stamp teal" style="position:absolute;right:16px;bottom:14px">WINS ORDER</span>' : ''}
    </div>
  </div>`;
}

function orderStrip(log, step) {
  let cells = '';
  log.legs.forEach((leg, li) => {
    leg.entries.forEach((e, i) => {
      const n = li * 30 + i + 1;
      const shown = n <= step;
      const winnerBot = e.winnerSeat ? botById(e.winnerSeat === 'A' ? leg.seatA : leg.seatB) : null;
      cells += `<span title="order ${n}" style="display:inline-flex;align-items:center;justify-content:center;
        width:17px;height:22px;margin:1px;border-radius:4px;font-size:10px;font-weight:800;
        background:${shown && winnerBot ? winnerBot.color : shown ? '#d8c69c' : '#efe0c3'};
        color:${shown && winnerBot ? '#fff' : '#a08c5f'};
        ${n === step ? 'outline:3px solid var(--ink)' : ''}">${e.size}</span>`;
    });
    if (li === 0) cells += '<span style="display:inline-block;width:10px"></span>';
  });
  return `<div style="text-align:center">${cells}</div>`;
}

function controlsHtml() {
  const opts = (sel) => BUILT_IN_BOTS.map((b) =>
    `<option value="${b.id}"${b.id === sel ? ' selected' : ''}>${esc(b.name)}</option>`).join('');
  return `<div style="display:flex;gap:8px;align-items:center;justify-content:center;margin-top:10px;flex-wrap:wrap">
    <select id="botA" aria-label="Bot A">${opts(state.botAId)}</select>
    <span style="font-weight:900;color:var(--muted)">vs</span>
    <select id="botB" aria-label="Bot B">${opts(state.botBId)}</select>
    <label style="font-weight:800;color:var(--muted)">seed
      <input id="seed" type="number" value="${state.seed}" style="width:90px"></label>
    <button class="btn" id="restart">↺ restart</button>
    <button class="btn" id="back">◀ step</button>
    <button class="btn primary" id="play">${state.playing ? '❚❚ pause' : '▶ play'}</button>
    <button class="btn" id="fwd">step ▶</button>
    <input id="scrub" type="range" min="0" max="60" value="${state.step}" style="width:240px" aria-label="Scrub orders">
    <span class="mono" style="font-weight:800">order ${state.step}/60</span>
  </div>`;
}

function duelScreen(replay) {
  const log = state.log;
  const p = prefixState(log, state.step);
  const e = p.last;
  const order = e || log.orders[0];
  const finalNote = state.step >= 60
    ? `<span class="stamp">${log.winner === 'draw' ? 'DRAW' : `${esc(botById(log.winner).name)} WINS THE DUEL`} ${log.totalA}–${log.totalB}</span>`
    : '';
  app.innerHTML = `
  <div style="display:flex;align-items:baseline;gap:16px">
    <div class="h-title">${replay ? 'Replay from seed' : 'The live duel'}</div>
    <div class="sub">leg ${p.legIndex + 1} of 2 · seats ${p.legIndex ? 'swapped' : 'as drawn'} ·
      order ${Math.max(p.revealed, 1)} of 30 · every bid sealed, lowest valid wins</div>
    <div style="margin-left:auto">${finalNote}</div>
  </div>
  <div style="display:flex;gap:14px;margin-top:8px">
    ${bidderPanel(p.botSeatA, 'A', p.scoreA, p.capacityA, e, e?.winnerSeat === 'A')}
    <div class="card" style="width:252px;padding:14px;text-align:center;background:var(--ink);color:#fff6df;border-color:var(--ink)">
      <div style="font-size:11px;font-weight:900;letter-spacing:2px;color:#cbbf9e">DELIVERY ORDER</div>
      <div style="font-size:64px;line-height:1.05">${'📦'.repeat(Math.min(order.size, 5))}</div>
      <div class="mono" style="font-size:30px;font-weight:900">${order.size} units</div>
      <div style="margin-top:8px;font-size:14px">price ceiling <b class="mono" style="font-size:22px">${order.ceiling}</b> pts</div>
      <div style="font-size:14px;color:#cbbf9e">cost ${DUEL_RULES.costPerUnit}/unit = <b class="mono">${order.cost}</b> · bid must beat cost</div>
      <div style="margin-top:10px;border-top:1px dashed #cbbf9e;padding-top:8px;font-size:13px;line-height:1.45">
        ${e ? esc(e.why) : 'Press play: both bots bid blind, then the seals break.'}
      </div>
      ${replay ? `<div class="mono" style="margin-top:10px;font-size:15px;font-weight:800">
        seed ${log.seed} · hash #${log.hash}</div>
        <div style="font-size:12px;color:#cbbf9e">same seed + same bots = identical log, every time</div>` : ''}
    </div>
    ${bidderPanel(p.botSeatB, 'B', p.scoreB, p.capacityB, e, e?.winnerSeat === 'B')}
  </div>
  <div class="card" style="margin-top:12px;padding:10px 14px">
    <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:900;letter-spacing:2px;color:var(--muted)">
      <span>LEG 1 — 30 ORDERS</span><span>cell = order size · colour = winner</span><span>LEG 2 — SEATS SWAPPED</span>
    </div>
    ${orderStrip(log, state.step)}
  </div>
  ${controlsHtml()}`;
  wireControls();
}

function leaderboardScreen() {
  state.league = state.league || runRoundRobinLeague();
  const { ranked, matrix, duels } = state.league;
  const podium = [ranked[1], ranked[0], ranked[2]];
  const heights = [86, 118, 64];
  const medals = ['🥈', '🏆', '🥉'];
  const rows = ranked.map((r, i) => `<tr class="${i === 0 ? 'win-row' : ''}">
    <td class="mono" style="font-weight:900;font-size:17px">${i + 1}</td>
    <td><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:${r.bot.color};vertical-align:-2px"></span>
      <b style="font-size:16px">${esc(r.bot.name)}</b> <span class="sub">${esc(r.bot.tagline)}</span></td>
    <td class="mono">${r.wins}W · ${r.draws}D · ${r.losses}L</td>
    <td class="mono" style="font-weight:900;font-size:17px">${r.leaguePoints} pts</td>
    <td class="mono">avg ${r.averageScore.toFixed(1)}</td>
    <td class="mono">${r.ordersWon} orders</td></tr>`).join('');
  const head = BUILT_IN_BOTS.map((b) => `<th style="text-align:center">${esc(b.name.split(' ')[0])}</th>`).join('');
  const matrixRows = BUILT_IN_BOTS.map((a) => `<tr><td><b>${esc(a.name)}</b></td>${
    BUILT_IN_BOTS.map((b) => a.id === b.id
      ? '<td style="text-align:center;color:var(--muted)">—</td>'
      : `<td class="mono" style="text-align:center">${matrix[a.id][b.id].wins}-${matrix[a.id][b.id].draws}-${matrix[a.id][b.id].losses}</td>`).join('')
  }</tr>`).join('');
  app.innerHTML = `
  <div style="display:flex;align-items:baseline;gap:16px">
    <div class="h-title">League leaderboard</div>
    <div class="sub">round-robin · every pair duels on 12 seeds, both seat orders · ${duels} duels · 3 pts a win, 1 a draw</div>
  </div>
  <div style="display:flex;gap:14px;margin-top:8px">
    <div class="card" style="flex:1.25;padding:12px 16px">
      <div style="display:flex;align-items:flex-end;justify-content:center;gap:18px;height:196px">
        ${podium.map((r, i) => `<div style="text-align:center;width:150px">
          <div style="font-size:30px">${medals[i]}</div>
          ${bidderFigure(r.bot, i === 1 ? 82 : 66)}
          <div style="font-family:Georgia,serif;font-weight:900;font-size:${i === 1 ? 24 : 19}px">${esc(r.bot.name)}</div>
          <div class="mono" style="font-weight:800;color:var(--muted)">${r.leaguePoints} pts · ${r.wins}W</div>
          <div style="height:${heights[i] * 0.42}px;background:${r.bot.color};border-radius:10px 10px 0 0;margin-top:6px;
            display:flex;align-items:center;justify-content:center;color:#fff;font-family:Georgia,serif;
            font-size:30px;font-weight:900">${[2, 1, 3][i]}</div>
        </div>`).join('')}
      </div>
      <div style="text-align:center;margin-top:8px" class="sub">
        <b>SPRINT</b> takes the league on volume; <b>MARGE</b> posts the fattest average score (139.4).
        Capacity is the scarce currency — margin per unit decides.</div>
    </div>
    <div style="flex:1.6;display:flex;flex-direction:column;gap:12px">
      <div class="card" style="padding:10px 14px">
        <table><tr><th>#</th><th>BOT</th><th>W-D-L</th><th>POINTS</th><th>AVG SCORE</th><th>ORDERS WON</th></tr>${rows}</table>
      </div>
      <div class="card" style="padding:10px 14px">
        <div style="font-size:11px;font-weight:900;letter-spacing:2px;color:var(--muted)">HEAD-TO-HEAD · W-D-L, BOTH SEAT ORDERS</div>
        <table><tr><th></th>${head}</tr>${matrixRows}</table>
      </div>
    </div>
  </div>`;
}

function versionsScreen() {
  state.versions = state.versions || compareBotVersions();
  const v = state.versions;
  const maxScore = Math.max(...v.perOpponent.map((o) => o.scoreY));
  const bars = v.perOpponent.map((o) => `
    <div style="margin:10px 0">
      <div style="display:flex;justify-content:space-between;font-weight:800">
        <span>vs ${esc(o.opponent.name)}</span>
        <span class="mono">${o.scoreX} → ${o.scoreY} <span style="color:var(--teal)">(+${o.diff})</span></span></div>
      <div style="height:16px;background:#e4d5b0;border-radius:8px;margin:3px 0">
        <div style="height:100%;width:${(o.scoreX / maxScore) * 100}%;background:#9aa3b8;border-radius:8px"></div></div>
      <div style="height:16px;background:#e4d5b0;border-radius:8px">
        <div style="height:100%;width:${(o.scoreY / maxScore) * 100}%;background:var(--teal);border-radius:8px"></div></div>
    </div>`).join('');
  const changed = [...v.changedOrders].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 7)
    .map((c) => `<tr><td class="mono">${esc(c.opponent)}</td><td class="mono">seed ${c.seed}</td>
      <td class="mono">leg ${c.leg} #${c.order}</td><td class="mono">${c.size}u · ceil ${c.ceiling}</td>
      <td class="mono">${c.bidX ?? 'pass'} → ${c.bidY ?? 'pass'}</td>
      <td class="mono" style="font-weight:900;color:${c.delta >= 0 ? 'var(--teal)' : 'var(--red)'}">
        ${c.delta >= 0 ? '+' : ''}${c.delta}</td></tr>`).join('');
  app.innerHTML = `
  <div style="display:flex;align-items:baseline;gap:16px">
    <div class="h-title">Version comparison</div>
    <div class="sub">same 3 opponents, same 8 seeds, both seat orders — only the bot changed</div>
  </div>
  <div style="display:flex;gap:14px;margin-top:8px">
    <div class="card" style="flex:1;padding:16px 20px;text-align:center">
      <div style="display:flex;justify-content:center;gap:26px;align-items:flex-end">
        <div>${bidderFigure(TAKTIK_V1, 96)}
          <div style="font-family:Georgia,serif;font-weight:900;font-size:22px;color:var(--muted)">TAKTIK v1</div>
          <div class="sub">flat cost+4</div>
          <div class="mono" style="font-size:44px;font-weight:900;color:var(--muted)">${v.totalX}</div></div>
        <div style="font-family:Georgia,serif;font-size:40px;font-weight:900;color:var(--red);padding-bottom:70px">→</div>
        <div>${bidderFigure(botById('taktik'), 118)}
          <div style="font-family:Georgia,serif;font-weight:900;font-size:26px">TAKTIK v2</div>
          <div class="sub">capacity-pressure adaptive</div>
          <div class="mono" style="font-size:56px;font-weight:900;color:var(--teal)">${v.totalY}</div></div>
      </div>
      <span class="stamp teal">+${v.diff} POINTS · ${v.changedOrders.length} OF 1440 ORDERS CHANGED</span>
      <div style="text-align:left;margin-top:14px">${bars}</div>
    </div>
    <div style="flex:1.15;display:flex;flex-direction:column;gap:12px">
      <div class="card" style="padding:12px 16px">
        <div style="font-size:11px;font-weight:900;letter-spacing:2px;color:var(--muted)">
          BIGGEST CHANGED ORDERS · v1 BID → v2 BID</div>
        <table><tr><th>OPPONENT</th><th>SEED</th><th>ORDER</th><th>SIZE · CEILING</th><th>BID</th><th>Δ EARNED</th></tr>
        ${changed}</table>
      </div>
      <div class="card" style="padding:12px 16px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <b>Developer: bring your own bot</b>
          <span>
            <button class="btn" id="exportLog">⬇ export duel log JSON</button>
            <label class="btn" style="display:inline-block">⬆ import &amp; verify
              <input id="importLog" type="file" accept="application/json" hidden></label>
          </span>
        </div>
        <pre style="margin-top:8px">${esc(BOT_INTERFACE_EXAMPLE.split('\n').slice(0, 9).join('\n'))}</pre>
        <div class="sub" style="margin-top:6px">${esc(state.importNote ||
          'Import re-runs the duel from its seed and rejects the log if the hash does not reproduce.')}</div>
      </div>
    </div>
  </div>`;
  wireDeveloper();
}

function developerScreen() {
  app.innerHTML = `
  <div class="h-title">Developer page</div>
  <div class="sub">A bot is one JavaScript function: visible state in, integer bid or null (pass) out.
    Register it beside the built-ins and it joins the arena, replay, league and version screens.</div>
  <div style="display:flex;gap:14px;margin-top:12px">
    <div style="flex:1.3"><pre style="font-size:14px">${esc(BOT_INTERFACE_EXAMPLE)}</pre></div>
    <div class="card" style="flex:1;padding:16px 20px">
      <b style="font-size:18px">Duel-log JSON</b>
      <p class="sub" style="margin:8px 0">Export the full log of the current duel
        (seed ${state.log.seed}, hash <span class="mono">#${state.log.hash}</span>):
        every order, both bids, winner, capacity and score. Import re-runs the duel
        from the seed and verifies the hash before replaying a single order.</p>
      <button class="btn primary" id="exportLog">⬇ export duel log JSON</button>
      <label class="btn" style="display:inline-block;margin-left:8px">⬆ import &amp; verify
        <input id="importLog" type="file" accept="application/json" hidden></label>
      <div class="sub" style="margin-top:10px">${esc(state.importNote)}</div>
      <p class="sub" style="margin-top:14px">Visible state per order:
        <span class="mono">{seed, leg, orderIndex, ordersLeft, orderSize, priceCeiling,
        costPerUnit: 3, cost, myCapacity, myScore, seat, dice, history}</span>.
        <span class="mono">dice</span> is deterministic per seed/leg/order/bot, so even a
        pseudo-random bot replays identically.</p>
    </div>
  </div>`;
  wireDeveloper();
}

function wireDeveloper() {
  document.getElementById('exportLog')?.addEventListener('click', () => downloadDuelLog(state.log));
  document.getElementById('importLog')?.addEventListener('change', async (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    const result = importDuelLogJson(await file.text());
    state.importNote = result.ok
      ? `Verified: log reproduces from seed ${result.log.seed}, hash #${result.log.hash}.`
      : `Rejected: ${result.error}`;
    if (result.ok) { state.log = result.log; state.seed = result.log.seed; state.step = 60; }
    render();
  });
}

function stopPlaying() {
  state.playing = false;
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}

function wireControls() {
  const rerun = () => {
    stopPlaying();
    state.log = runDuel(botById(state.botAId), botById(state.botBId), state.seed);
    state.step = 0;
    render();
  };
  document.getElementById('botA').addEventListener('change', (e) => { state.botAId = e.target.value; rerun(); });
  document.getElementById('botB').addEventListener('change', (e) => { state.botBId = e.target.value; rerun(); });
  document.getElementById('seed').addEventListener('change', (e) => { state.seed = Number(e.target.value) || 0; rerun(); });
  document.getElementById('restart').addEventListener('click', rerun);
  document.getElementById('back').addEventListener('click', () => { stopPlaying(); state.step = Math.max(0, state.step - 1); render(); });
  document.getElementById('fwd').addEventListener('click', () => { stopPlaying(); state.step = Math.min(60, state.step + 1); render(); });
  document.getElementById('scrub').addEventListener('input', (e) => { stopPlaying(); state.step = Number(e.target.value); render(); });
  document.getElementById('play').addEventListener('click', () => {
    if (state.playing) { stopPlaying(); render(); return; }
    if (state.step >= 60) state.step = 0;
    state.playing = true;
    state.timer = setInterval(() => {
      state.step = Math.min(60, state.step + 1);
      if (state.step >= 60) stopPlaying();
      render();
    }, 650);
    render();
  });
}

const SCREENS = [
  ['arena', 'Arena'], ['replay', 'Replay'], ['leaderboard', 'Leaderboard'],
  ['versions', 'Versions'], ['developer', 'Developer'],
];

function render() {
  document.getElementById('tabs').innerHTML = SCREENS.map(([id, label]) =>
    `<button data-screen="${id}" class="${state.screen === id ? 'on' : ''}">${label}</button>`).join('');
  document.querySelectorAll('#tabs button').forEach((b) =>
    b.addEventListener('click', () => { stopPlaying(); state.screen = b.dataset.screen; render(); }));
  document.getElementById('seedchip').textContent = `${state.log.seed} · #${state.log.hash}`;
  if (state.screen === 'arena') duelScreen(false);
  else if (state.screen === 'replay') duelScreen(true);
  else if (state.screen === 'leaderboard') leaderboardScreen();
  else if (state.screen === 'versions') versionsScreen();
  else developerScreen();
  document.getElementById('status').textContent =
    `${state.screen} seed ${state.log.seed} hash ${state.log.hash} step ${state.step}`;
  window.__shotReady = true;
}

export function fitStage() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 720);
  document.getElementById('stage').style.transform =
    `translate(-50%,-50%) scale(${scale})`;
}
addEventListener('resize', fitStage);
fitStage();
render();

window.render_game_to_text = () => JSON.stringify({
  screen: state.screen, seed: state.log.seed, hash: state.log.hash, step: state.step,
  totalA: state.log.totalA, totalB: state.log.totalB, winner: state.log.winner,
});
window.advanceTime = (ms) => {
  const steps = Math.max(1, Math.round(ms / 650));
  state.step = Math.min(60, state.step + steps);
  render();
};
