// Developer page logic: the bot interface contract, plus JSON export and import of a
// full duel log. A bot is a JavaScript function that receives the visible state and
// returns an integer bid, or null to pass. Import re-runs the duel and checks the hash,
// so a log that does not reproduce is rejected instead of replayed.

import { runDuel, hashDuelLog } from './engine-sealed-bid-duel.js';
import { botById } from './bots-sprint-marge-taktik-zufall.js';

/** The visible state a bot receives on every order — shown verbatim on the dev page. */
export const BOT_INTERFACE_EXAMPLE = `// A BotArena bot: one function, visible state in, bid or pass out.
export const myBot = {
  id: 'my-bot', name: 'MY BOT', tagline: 'what it does',
  bid(state) {
    // state: { seed, leg, orderIndex, ordersLeft, orderSize,
    //          priceCeiling, costPerUnit: 3, cost, myCapacity,
    //          myScore, seat: 'A'|'B', dice, history }
    if (state.myCapacity < state.orderSize) return null; // pass
    const margin = state.ordersLeft <= 6 ? 2 : 5;
    const bid = Math.min(state.cost + margin, state.priceCeiling);
    return bid > state.cost ? bid : null; // integer bid, or null
  },
};
// Register it beside the built-ins in bots-*.js and it joins
// the arena, the replay, the league and the version screen.`;

/** Export a full duel log as pretty JSON: seed, bots, every order, totals, hash. */
export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

/** Download the duel log JSON from the browser (no network, a local blob). */
export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `botarena-duel-seed-${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Import a duel log JSON: parse it, re-run the same seed and bots, and accept only
 * when the recomputed hash matches — proof the log is the duel it claims to be.
 */
export function importDuelLogJson(text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { return { ok: false, error: 'Not valid JSON.' }; }
  if (parsed.format !== 'botarena-duel-log/v1') return { ok: false, error: 'Missing format "botarena-duel-log/v1".' };
  if (!Number.isInteger(parsed.seed) || !parsed.botA || !parsed.botB) return { ok: false, error: 'Log needs an integer seed and botA/botB ids.' };
  const rerun = runDuel(botById(parsed.botA), botById(parsed.botB), parsed.seed);
  if (rerun.hash !== parsed.hash || hashDuelLog(parsed) !== parsed.hash) {
    return { ok: false, error: `Hash mismatch: log claims ${parsed.hash}, its own contents hash to ${hashDuelLog(parsed)}, re-running seed ${parsed.seed} gives ${rerun.hash}.` };
  }
  return { ok: true, log: rerun };
}
