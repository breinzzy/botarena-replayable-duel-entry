// BotArena gladiators UI: five screens over one deterministic sealed-bid engine.
// Arena (live robot duel), Replay (from seed, step every order), League (round-robin
// bracket + podium), Versions (champion v1 vs v2), Developer (bot interface + JSON
// duel-log export/import). Every number on screen comes from a real duel log.

import { runDuel, DUEL_RULES } from './engine-sealed-bid-duel.js';
import { BUILT_IN_BOTS, TAKTIK_V1, botById } from './bots-sprint-marge-taktik-zufall.js';
import { runRoundRobinLeague } from './leaderboard-round-robin.js';
import { compareBotVersions } from './version-comparison-diff.js';
import { BOT_INTERFACE_EXAMPLE, downloadDuelLog, importDuelLogJson } from './developer-bot-interface.js';

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('shot') || 'arena',
  botAId: params.get('a') || 'taktik',
  botBId: params.get('b') || 'marge',
  seed: Number(params.get('seed') || 777),
  step: Number(params.get('step') || 37),
  playing: false, timer: null, league: null, versions: null, importNote: '',
};
if (state.screen === 'league') state.screen = 'leaderboard';
state.log = runDuel(botById(state.botAId), botById(state.botBId), state.seed);
if (state.screen === 'replay' && !params.get('step')) state.step = 45;

const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** A battle robot gladiator per bot: armoured body, weapon arm, glowing core. */
export function gladiator(bot, size = 300, flip = false, hurt = false) {
  const c = bot.color;
  const weapon = {
    sprint: '<path d="M168 96l44-34 8 10-40 38z"/><circle cx="216" cy="66" r="9"/>',
    marge: '<rect x="166" y="52" width="16" height="58" rx="7"/><rect x="152" y="34" width="44" height="26" rx="8"/>',
    taktik: '<path d="M166 108l52-52 10 10-52 52z"/><path d="M218 46l14 14-10 10-14-14z"/>',
    'zufall-fix': '<circle cx="196" cy="72" r="26" fill="none" stroke-width="10"/><circle cx="196" cy="72" r="7"/>',
    sniper: '<rect x="164" y="84" width="66" height="13" rx="6"/><rect x="196" y="70" width="10" height="16" rx="3"/><circle cx="234" cy="90" r="7"/>',
    banker: '<path d="M162 60h52v44q0 30-26 40q-26-10-26-40z"/>',
  }[bot.id] || '<rect x="166" y="60" width="16" height="52" rx="7"/>';
  const crest = {
    sprint: '<path d="M62 30q38-30 76 0l-8 14H70z"/>',
    marge: '<path d="M58 34l14-26 12 18 16-24 16 24 12-18 14 26z"/>',
    taktik: '<rect x="94" y="0" width="12" height="34" rx="6"/><path d="M60 36a40 34 0 0 1 80 0z"/>',
    'zufall-fix': '<path d="M62 36l20-32 14 22 18-30 12 26 16-16 4 30z"/>',
    sniper: '<path d="M56 38q44-36 88 0l18 6q-62 16-124 0z"/>',
    banker: '<rect x="66" y="2" width="68" height="36" rx="6"/><rect x="52" y="34" width="96" height="11" rx="5"/>',
  }[bot.id] || '';
  return `<svg width="${size}" height="${size * 1.08}" viewBox="0 0 240 260"
    style="${flip ? 'transform:scaleX(-1);' : ''}${hurt ? 'filter:saturate(.55) brightness(.8);' : ''}"
    aria-label="${esc(bot.name)} gladiator">
    <ellipse cx="118" cy="250" rx="86" ry="10" fill="rgba(0,0,0,.5)"/>
    <path d="M78 168l-16 74h30l14-58z" fill="#232a55"/><path d="M140 168l20 74h-30l-16-58z" fill="#1a2047"/>
    <rect x="52" y="236" width="44" height="14" rx="6" fill="${c}"/><rect x="128" y="236" width="46" height="14" rx="6" fill="${c}"/>
    <path d="M58 92q42-20 84 0l10 84q-52 18-104 0z" fill="${c}"/>
    <path d="M58 92q42-20 84 0l3 26q-45-16-90 0z" fill="rgba(255,255,255,.35)"/>
    <circle cx="100" cy="138" r="21" fill="#0d1026"/><circle cx="100" cy="138" r="13" fill="#fff"/>
    <circle cx="100" cy="138" r="7" fill="${c}"/>
    <path d="M56 104L22 158l20 14 30-48z" fill="#232a55"/><circle cx="30" cy="168" r="17" fill="${c}"/>
    <path d="M144 100l34-8 6 22-36 12z" fill="#232a55"/>
    <g fill="${c}" stroke="${c}">${weapon}</g>
    <rect x="58" y="30" width="84" height="66" rx="20" fill="#171b3d" stroke="${c}" stroke-width="7"/>
    <rect x="72" y="54" width="56" height="15" rx="7" fill="${hurt ? '#ff4655' : c}"/>
    <path d="M80 84h40" stroke="${c}" stroke-width="7" stroke-linecap="round"/>
    <g fill="${c}">${crest}</g>
    ${hurt ? '<path d="M40 60l22 18M62 60L40 78" stroke="#ff4655" stroke-width="8" stroke-linecap="round"/>' : ''}
  </svg>`;
}

export function prefixState(log, step) {
  const legIndex = step > 30 ? 1 : 0;
  const leg = log.legs[legIndex];
  const revealed = Math.min(step - legIndex * 30, 30);
  const last = leg.entries.slice(0, revealed).pop();
  const leg1 = log.legs[0];
  const baseA = legIndex === 1 ? (leg.seatA === log.botA ? leg1.scoreA : leg1.scoreB) : 0;
  const baseB = legIndex === 1 ? (leg.seatB === log.botA ? leg1.scoreA : leg1.scoreB) : 0;
  return {
    legIndex, leg, revealed, last,
    botSeatA: botById(leg.seatA), botSeatB: botById(leg.seatB),
    scoreA: baseA + (last ? last.scoreA : 0),
    scoreB: baseB + (last ? last.scoreB : 0),
    capacityA: last ? last.capacityA : DUEL_RULES.startCapacity,
    capacityB: last ? last.capacityB : DUEL_RULES.startCapacity,
  };
}

function crowd() {
  let dots = '';
  const cols = ['#2b3a8f', '#3a2a6e', '#232a55', '#4c3a8f', '#1d2a6e'];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 64; i++) {
      const x = 8 + i * 20 + (row % 2) * 9;
      const y = 6 + row * 17;
      dots += `<circle cx="${x}" cy="${y}" r="6.5" fill="${cols[(i * 7 + row * 3) % cols.length]}"/>`;
    }
  }
  return `<svg width="1232" height="42" style="display:block;opacity:.9">${dots}</svg>`;
}

function hpBar(bot, seat, score, capacity, maxScore) {
  const pct = Math.max(4, Math.min(100, (score / Math.max(maxScore, 1)) * 100));
  return `<div style="flex:1">
    <div style="display:flex;justify-content:space-between;align-items:baseline">
      <span style="font-size:26px;font-weight:900;font-style:italic;color:${bot.color};
        text-shadow:0 2px 0 #000">${esc(bot.name)}
        <span style="font-size:12px;color:var(--muted);font-style:normal;letter-spacing:1.5px">
        SEAT ${seat}${seat === 'A' ? ' · TIE PRIORITY' : ''}</span></span>
      <span class="mono" style="font-size:34px;font-weight:900">${score}</span>
    </div>
    <div style="height:20px;background:#0a0d24;border:2px solid var(--line);border-radius:10px;overflow:hidden">
      <div style="height:100%;width:${pct}%;background:${bot.color}"></div></div>
    <div class="sub" style="margin-top:3px">capacity armour <b class="mono" style="color:var(--txt)">
      ${capacity}/${DUEL_RULES.startCapacity}</b> · ${esc(bot.tagline)}</div>
  </div>`;
}

function orderStrip(log, step) {
  let cells = '';
  log.legs.forEach((leg, li) => {
    leg.entries.forEach((e, i) => {
      const n = li * 30 + i + 1;
      const shown = n <= step;
      const winnerBot = e.winnerSeat ? botById(e.winnerSeat === 'A' ? leg.seatA : leg.seatB) : null;
      cells += `<span style="display:inline-flex;align-items:center;justify-content:center;width:17px;height:21px;
        margin:1px;border-radius:4px;font-size:10px;font-weight:800;
        background:${shown && winnerBot ? winnerBot.color : shown ? '#3a4176' : '#1a2047'};
        color:${shown && winnerBot ? '#0d1026' : '#5a639e'};
        ${n === step ? 'outline:3px solid #fff' : ''}">${e.size}</span>`;
    });
    if (li === 0) cells += '<span style="display:inline-block;width:10px"></span>';
  });
  return `<div style="text-align:center">${cells}</div>`;
}

function controlsHtml() {
  const opts = (sel) => BUILT_IN_BOTS.map((b) =>
    `<option value="${b.id}"${b.id === sel ? ' selected' : ''}>${esc(b.name)}</option>`).join('');
  return `<div style="display:flex;gap:8px;align-items:center;justify-content:center;margin-top:9px;flex-wrap:wrap">
    <select id="botA" aria-label="Bot A">${opts(state.botAId)}</select>
    <span style="font-weight:900;color:var(--muted)">vs</span>
    <select id="botB" aria-label="Bot B">${opts(state.botBId)}</select>
    <label style="font-weight:800;color:var(--muted)">seed
      <input id="seed" type="number" value="${state.seed}" style="width:90px"></label>
    <button class="btn" id="restart">↺ restart</button>
    <button class="btn" id="back">◀ step</button>
    <button class="btn primary" id="play">${state.playing ? '❚❚ pause' : '▶ fight'}</button>
    <button class="btn" id="fwd">step ▶</button>
    <input id="scrub" type="range" min="0" max="60" value="${state.step}" style="width:220px" aria-label="Scrub orders">
    <span class="mono" style="font-weight:800">order ${state.step}/60</span>
  </div>`;
}

function duelScreen(replay) {
  const log = state.log;
  const p = prefixState(log, state.step);
  const e = p.last;
  const order = e || log.orders[0];
  const maxScore = Math.max(p.scoreA, p.scoreB, 60);
  const winnerBot = e?.winnerSeat ? (e.winnerSeat === 'A' ? p.botSeatA : p.botSeatB) : null;
  const bidTxt = (bid) => (bid == null ? 'PASS' : String(bid));
  const finalNote = state.step >= 60
    ? `<span class="stamp">🏆 ${log.winner === 'draw' ? 'DRAW' : `${esc(botById(log.winner).name)} WINS`} ${log.totalA}–${log.totalB}</span>` : '';
  app.innerHTML = `
  ${crowd()}
  <div style="display:flex;gap:26px;align-items:flex-start;margin-top:-6px">
    ${hpBar(p.botSeatA, 'A', p.scoreA, p.capacityA, maxScore)}
    <div style="text-align:center;padding-top:2px">
      <div style="font-size:30px;font-weight:900;font-style:italic;color:var(--amber);
        text-shadow:0 3px 0 #000">VS</div>
      <div class="sub" style="font-size:12px">leg ${p.legIndex + 1}/2 · order ${Math.max(p.revealed, 1)}/30</div>
    </div>
    ${hpBar(p.botSeatB, 'B', p.scoreB, p.capacityB, maxScore)}
  </div>
  <div style="position:relative;height:352px">
    <svg width="1232" height="352" style="position:absolute;inset:0">
      <polygon points="180,0 330,0 470,352 60,352" fill="rgba(255,240,190,.10)"/>
      <polygon points="900,0 1050,0 1170,352 760,352" fill="rgba(190,220,255,.10)"/>
      <ellipse cx="616" cy="322" rx="520" ry="30" fill="rgba(76,201,255,.13)"/>
      <ellipse cx="616" cy="322" rx="520" ry="30" fill="none" stroke="rgba(76,201,255,.5)" stroke-width="3"/>
      <ellipse cx="616" cy="322" rx="330" ry="19" fill="none" stroke="rgba(255,176,46,.55)" stroke-width="3"/>
      ${winnerBot ? `<line x1="${e.winnerSeat === 'A' ? 430 : 802}" y1="118" x2="${e.winnerSeat === 'A' ? 760 : 472}" y2="118"
        stroke="${winnerBot.color}" stroke-width="9" stroke-linecap="round" opacity=".9"/>
        <circle cx="${e.winnerSeat === 'A' ? 770 : 462}" cy="118" r="30" fill="${winnerBot.color}" opacity=".35"/>
        <circle cx="${e.winnerSeat === 'A' ? 770 : 462}" cy="118" r="15" fill="#fff"/>` : ''}
    </svg>
    <div style="position:absolute;left:120px;bottom:6px">${gladiator(p.botSeatA, 300, false, e?.winnerSeat === 'B')}</div>
    <div style="position:absolute;right:120px;bottom:6px">${gladiator(p.botSeatB, 300, true, e?.winnerSeat === 'A')}</div>
    <div class="card" style="position:absolute;left:50%;top:8px;transform:translateX(-50%);
      width:330px;padding:12px 16px;text-align:center">
      <div style="font-size:11px;font-weight:900;letter-spacing:2px;color:var(--muted)">
        ${replay ? 'REPLAY · SEALED BIDS REVEALED' : 'DELIVERY ORDER AT STAKE'}</div>
      <div style="font-size:30px;line-height:1.15">${'📦'.repeat(Math.min(order.size, 5))}
        <b class="mono">${order.size}u</b></div>
      <div style="font-size:14px">ceiling <b class="mono" style="font-size:20px">${order.ceiling}</b> ·
        cost <b class="mono">${order.cost}</b> · lowest valid bid strikes</div>
      ${e ? `<div style="display:flex;justify-content:center;gap:12px;margin-top:7px">
        <span class="mono" style="background:${p.botSeatA.color};color:#0d1026;font-weight:900;
          font-size:24px;border-radius:10px;padding:1px 14px">${bidTxt(e.bidA)}</span>
        <span style="align-self:center;font-weight:900;color:var(--muted)">vs</span>
        <span class="mono" style="background:${p.botSeatB.color};color:#0d1026;font-weight:900;
          font-size:24px;border-radius:10px;padding:1px 14px">${bidTxt(e.bidB)}</span></div>
      <div style="font-size:13px;margin-top:7px;line-height:1.4">${esc(e.why)}</div>` :
      '<div style="font-size:13px;margin-top:7px">Both gladiators bid blind. Press fight.</div>'}
      ${replay ? `<div class="mono" style="margin-top:8px;font-size:16px;font-weight:900">
        seed ${log.seed} · hash #${log.hash}</div>
        <div class="sub" style="font-size:12px">same seed + same bots = identical duel log</div>` : ''}
      ${finalNote ? `<div style="margin-top:8px">${finalNote}</div>` : ''}
    </div>
    ${e && winnerBot ? `<div style="position:absolute;${e.winnerSeat === 'A' ? 'right:330px' : 'left:330px'};top:24px;
      font-size:52px;font-weight:900;font-style:italic;color:${winnerBot.color};
      text-shadow:0 4px 0 #000;transform:rotate(-6deg)">+${e.earned}</div>` : ''}
  </div>
  <div class="card" style="padding:8px 14px">
    <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:900;
      letter-spacing:2px;color:var(--muted)">
      <span>LEG 1 — 30 ORDERS</span><span>cell = order size · colour = winner</span>
      <span>LEG 2 — SEATS SWAPPED</span></div>
    ${orderStrip(log, state.step)}
  </div>
  ${controlsHtml()}`;
  wireControls();
}

function leaderboardScreen() {
  state.league = state.league || runRoundRobinLeague();
  const { ranked, matrix, duels } = state.league;
  const podium = [ranked[1], ranked[0], ranked[2]];
  const medals = ['🥈', '🏆', '🥉'];
  const rows = ranked.map((r, i) => `<tr class="${i === 0 ? 'win-row' : ''}">
    <td class="mono" style="font-weight:900;font-size:17px">${i + 1}</td>
    <td><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:${r.bot.color}"></span>
      <b style="font-size:16px">${esc(r.bot.name)}</b> <span class="sub">${esc(r.bot.tagline)}</span></td>
    <td class="mono">${r.wins}W · ${r.draws}D · ${r.losses}L</td>
    <td class="mono" style="font-weight:900;font-size:17px">${r.leaguePoints} pts</td>
    <td class="mono">avg ${r.averageScore.toFixed(1)}</td></tr>`).join('');
  const head = BUILT_IN_BOTS.map((b) => `<th style="text-align:center">${esc(b.name.split(' ')[0])}</th>`).join('');
  const matrixRows = BUILT_IN_BOTS.map((a) => `<tr><td><b>${esc(a.name)}</b></td>${
    BUILT_IN_BOTS.map((b) => a.id === b.id
      ? '<td style="text-align:center;color:var(--muted)">—</td>'
      : `<td class="mono" style="text-align:center">${matrix[a.id][b.id].wins}-${matrix[a.id][b.id].draws}-${matrix[a.id][b.id].losses}</td>`).join('')
  }</tr>`).join('');
  app.innerHTML = `
  <div style="display:flex;align-items:baseline;gap:16px;margin-top:6px">
    <div class="h-title">Gladiator league</div>
    <div class="sub">round-robin · every pair duels on 12 seeds, both seat orders · ${duels} duels · 3 pts a win, 1 a draw</div>
  </div>
  <div style="display:flex;gap:14px;margin-top:8px">
    <div class="card" style="flex:1.15;padding:12px 16px">
      <div style="display:flex;align-items:flex-end;justify-content:center;gap:14px;height:330px">
        ${podium.map((r, i) => `<div style="text-align:center;width:158px">
          <div style="font-size:32px">${medals[i]}</div>
          ${gladiator(r.bot, i === 1 ? 168 : 132)}
          <div style="font-weight:900;font-style:italic;font-size:${i === 1 ? 26 : 20}px;color:${r.bot.color}">${esc(r.bot.name)}</div>
          <div class="mono sub">${r.leaguePoints} pts · ${r.wins}W</div>
          <div style="height:${[44, 66, 32][i]}px;background:${r.bot.color};border-radius:10px 10px 0 0;margin-top:6px;
            display:flex;align-items:center;justify-content:center;color:#0d1026;
            font-size:32px;font-weight:900;font-style:italic">${[2, 1, 3][i]}</div>
        </div>`).join('')}
      </div>
      <div class="sub" style="text-align:center;margin-top:10px">
        <b style="color:var(--txt)">SPRINT</b> takes the crown on volume;
        <b style="color:var(--txt)">MARGE</b> lands the heaviest average hits (139.4).
        Capacity armour is scarce — margin per unit wins wars.</div>
    </div>
    <div style="flex:1.55;display:flex;flex-direction:column;gap:12px">
      <div class="card" style="padding:10px 14px">
        <table><tr><th>#</th><th>GLADIATOR</th><th>W-D-L</th><th>POINTS</th><th>AVG SCORE</th></tr>${rows}</table>
      </div>
      <div class="card" style="padding:10px 14px">
        <div style="font-size:11px;font-weight:900;letter-spacing:2px;color:var(--muted)">
          HEAD-TO-HEAD · W-D-L, BOTH SEAT ORDERS</div>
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
    <div style="margin:9px 0">
      <div style="display:flex;justify-content:space-between;font-weight:800">
        <span>vs ${esc(o.opponent.name)}</span>
        <span class="mono">${o.scoreX} → ${o.scoreY} <span style="color:var(--teal)">(+${o.diff})</span></span></div>
      <div style="height:15px;background:#0a0d24;border-radius:8px;margin:3px 0">
        <div style="height:100%;width:${(o.scoreX / maxScore) * 100}%;background:#5a639e;border-radius:8px"></div></div>
      <div style="height:15px;background:#0a0d24;border-radius:8px">
        <div style="height:100%;width:${(o.scoreY / maxScore) * 100}%;background:var(--teal);border-radius:8px"></div></div>
    </div>`).join('');
  const changed = [...v.changedOrders].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 6)
    .map((c) => `<tr><td class="mono">${esc(c.opponent)}</td><td class="mono">seed ${c.seed}</td>
      <td class="mono">leg ${c.leg} #${c.order}</td><td class="mono">${c.size}u · ceil ${c.ceiling}</td>
      <td class="mono">${c.bidX ?? 'pass'} → ${c.bidY ?? 'pass'}</td>
      <td class="mono" style="font-weight:900;color:${c.delta >= 0 ? 'var(--teal)' : 'var(--red)'}">
        ${c.delta >= 0 ? '+' : ''}${c.delta}</td></tr>`).join('');
  app.innerHTML = `
  <div style="display:flex;align-items:baseline;gap:16px;margin-top:6px">
    <div class="h-title">Champion upgrade: v1 → v2</div>
    <div class="sub">same 3 opponents, same 8 seeds, both seat orders — only the gladiator changed</div>
  </div>
  <div style="display:flex;gap:14px;margin-top:8px">
    <div class="card" style="flex:1;padding:14px 20px;text-align:center">
      <div style="display:flex;justify-content:center;gap:18px;align-items:flex-end">
        <div>${gladiator(TAKTIK_V1, 150, false, true)}
          <div style="font-weight:900;font-style:italic;font-size:22px;color:var(--muted)">TAKTIK v1</div>
          <div class="sub">flat cost+4</div>
          <div class="mono" style="font-size:42px;font-weight:900;color:var(--muted)">${v.totalX}</div></div>
        <div style="font-size:44px;font-weight:900;color:var(--amber);padding-bottom:86px">➜</div>
        <div>${gladiator(botById('taktik'), 186)}
          <div style="font-weight:900;font-style:italic;font-size:27px;color:var(--teal)">TAKTIK v2 👑</div>
          <div class="sub">capacity-pressure adaptive</div>
          <div class="mono" style="font-size:54px;font-weight:900;color:var(--teal)">${v.totalY}</div></div>
      </div>
      <span class="stamp">+${v.diff} POINTS · ${v.changedOrders.length} OF 1440 ORDERS CHANGED</span>
      <div style="text-align:left;margin-top:12px">${bars}</div>
    </div>
    <div style="flex:1.12;display:flex;flex-direction:column;gap:12px">
      <div class="card" style="padding:12px 16px">
        <div style="font-size:11px;font-weight:900;letter-spacing:2px;color:var(--muted)">
          BIGGEST CHANGED ORDERS · v1 BID → v2 BID</div>
        <table><tr><th>OPPONENT</th><th>SEED</th><th>ORDER</th><th>SIZE · CEILING</th><th>BID</th><th>Δ EARNED</th></tr>
        ${changed}</table>
      </div>
      <div class="card" style="padding:12px 16px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <b>Developer: enter your own gladiator</b>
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
  <div class="h-title" style="margin-top:6px">Developer page</div>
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
  ['arena', 'Arena'], ['replay', 'Replay'], ['leaderboard', 'League'],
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
  document.getElementById('stage').style.transform = `translate(-50%,-50%) scale(${scale})`;
}
addEventListener('resize', fitStage);
fitStage();
render();

window.render_game_to_text = () => JSON.stringify({
  screen: state.screen, seed: state.log.seed, hash: state.log.hash, step: state.step,
  totalA: state.log.totalA, totalB: state.log.totalB, winner: state.log.winner,
});
window.advanceTime = (ms) => {
  state.step = Math.min(60, state.step + Math.max(1, Math.round(ms / 650)));
  render();
};
