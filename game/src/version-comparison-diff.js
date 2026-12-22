// Version comparison: bot version X and version Y against the same three opponents
// on the same seeds. Shows the score difference and every order whose result changed,
// so a developer sees exactly what the new version bought — and what it cost.

import { runDuel } from './engine-sealed-bid-duel.js';
import { TAKTIK_V1, botById } from './bots-sprint-marge-taktik-zufall.js';

export const VERSION_SEEDS = [7, 19, 29, 43, 59, 73, 89, 103];
export const VERSION_OPPONENTS = ['sprint', 'marge', 'sniper'];

/** The version bot's own result on one order: won or not, and points earned. */
export function versionOrderResult(log, legIndex, orderIndex, versionBotId) {
  const leg = log.legs[legIndex];
  const entry = leg.entries[orderIndex];
  const seat = leg.seatA === versionBotId ? 'A' : 'B';
  const won = entry.winnerSeat === seat;
  return { won, earned: won ? entry.earned : 0, bid: seat === 'A' ? entry.bidA : entry.bidB, entry };
}

/** Race version X vs version Y over identical tasks; diff totals and changed orders. */
export function compareBotVersions(versionX = TAKTIK_V1, versionY = botById('taktik'),
  opponentIds = VERSION_OPPONENTS, seeds = VERSION_SEEDS) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0; let totalY = 0; let winsX = 0; let winsY = 0; let duels = 0;
  for (const opponentId of opponentIds) {
    const opponent = botById(opponentId);
    let scoreX = 0; let scoreY = 0; let oppWinsX = 0; let oppWinsY = 0;
    for (const seed of seeds) {
      const logX = runDuel(versionX, opponent, seed);
      const logY = runDuel(versionY, opponent, seed);
      duels++;
      scoreX += logX.totalA; scoreY += logY.totalA;
      if (logX.winner === versionX.id) { winsX++; oppWinsX++; }
      if (logY.winner === versionY.id) { winsY++; oppWinsY++; }
      for (let leg = 0; leg < 2; leg++) {
        for (let index = 0; index < 30; index++) {
          const rx = versionOrderResult(logX, leg, index, versionX.id);
          const ry = versionOrderResult(logY, leg, index, versionY.id);
          if (rx.won !== ry.won || rx.earned !== ry.earned) {
            changedOrders.push({
              opponent: opponent.name, seed, leg: leg + 1, order: index + 1,
              size: rx.entry.size, ceiling: rx.entry.ceiling,
              bidX: rx.bid, bidY: ry.bid, earnedX: rx.earned, earnedY: ry.earned,
              delta: ry.earned - rx.earned,
            });
          }
        }
      }
    }
    totalX += scoreX; totalY += scoreY;
    perOpponent.push({ opponent, scoreX, scoreY, diff: scoreY - scoreX, winsX: oppWinsX, winsY: oppWinsY, seeds: seeds.length });
  }
  changedOrders.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return { versionX, versionY, perOpponent, changedOrders, totalX, totalY, diff: totalY - totalX, winsX, winsY, duels, seeds };
}
