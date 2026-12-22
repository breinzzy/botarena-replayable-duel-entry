// Leaderboard: round-robin of every built-in bot — each pair duels on the same seed
// set, every duel already plays both seat orders (leg 2 swaps the seats).
// League points: 3 per duel win, 1 per draw. Average score is per duel (both legs).

import { runDuel } from './engine-sealed-bid-duel.js';
import { BUILT_IN_BOTS } from './bots-sprint-marge-taktik-zufall.js';

export const LEAGUE_SEEDS = [11, 23, 37, 41, 53, 67, 71, 83, 97, 101, 113, 127];

/** Run the full round-robin and return ranked rows plus the head-to-head matrix. */
export function runRoundRobinLeague(bots = BUILT_IN_BOTS, seeds = LEAGUE_SEEDS) {
  const rows = new Map(bots.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, leaguePoints: 0, totalScore: 0, ordersWon: 0,
  }]));
  const matrix = {}; // matrix[aId][bId] = {wins, draws, losses, scoreFor, scoreAgainst}
  for (const a of bots) { matrix[a.id] = {}; for (const b of bots) matrix[a.id][b.id] = { wins: 0, draws: 0, losses: 0, scoreFor: 0, scoreAgainst: 0 }; }
  let duels = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      const a = bots[i]; const b = bots[j];
      for (const seed of seeds) {
        const log = runDuel(a, b, seed);
        duels++;
        const ra = rows.get(a.id); const rb = rows.get(b.id);
        ra.played++; rb.played++;
        ra.totalScore += log.totalA; rb.totalScore += log.totalB;
        ra.ordersWon += log.legs[0].ordersWonA + log.legs[1].ordersWonB;
        rb.ordersWon += log.legs[0].ordersWonB + log.legs[1].ordersWonA;
        const ma = matrix[a.id][b.id]; const mb = matrix[b.id][a.id];
        ma.scoreFor += log.totalA; ma.scoreAgainst += log.totalB;
        mb.scoreFor += log.totalB; mb.scoreAgainst += log.totalA;
        if (log.winner === a.id) { ra.wins++; rb.losses++; ra.leaguePoints += 3; ma.wins++; mb.losses++; }
        else if (log.winner === b.id) { rb.wins++; ra.losses++; rb.leaguePoints += 3; mb.wins++; ma.losses++; }
        else { ra.draws++; rb.draws++; ra.leaguePoints += 1; rb.leaguePoints += 1; ma.draws++; mb.draws++; }
      }
    }
  }
  const ranked = [...rows.values()]
    .map((r) => ({ ...r, averageScore: r.totalScore / r.played }))
    .sort((x, y) => y.leaguePoints - x.leaguePoints || y.averageScore - x.averageScore);
  return { ranked, matrix, seeds, duels, pairs: (bots.length * (bots.length - 1)) / 2 };
}
