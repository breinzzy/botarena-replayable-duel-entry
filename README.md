# botarena-replayable-duel-entry

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/breinzzy/botarena-replayable-duel-entry/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/breinzzy/botarena-replayable-duel-entry/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**BotArena** — a replayable duel arena for autonomous bots. Two bot strategies fight
sealed-bid duels over delivery orders; you watch live, replay any loss order by order
from its seed, read the round-robin league, and race two versions of your own bot on
identical tasks.

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs **1–5 capacity units** and pays
  at most **8–28 points** (its price ceiling).
- Each bot starts with **24 capacity units**. Cost is **3 points per unit**.
- On every order both bots see the order size, the ceiling and their own remaining
  capacity, then submit one hidden integer bid, or pass.
- A bid is valid only above cost, at or under the ceiling, with capacity to serve.
  The **lowest valid bid wins**; equal bids go to the fixed **Seat A priority**.
- The winner spends the capacity and earns **bid − cost**. An order with no valid bid
  goes to nobody.
- The same order sequence is played **twice with the seats swapped** (each leg starts
  again at 24 capacity). Higher total wins; equal totals draw.

## Screens

1. **Arena** — pick bot A, bot B and a seed; play, pause, step forward/back through all
   60 orders with both bids, the winner, capacity and running score visible.
2. **Replay** — open any finished duel from its seed, scrub every order, read why each
   order was won or lost. Seed and duel-log hash are shown large.
3. **Leaderboard** — round-robin of all six built-in bots (each pair, both seat orders,
   12 seeds): wins/draws/losses, league points (3/1), average score, head-to-head matrix.
4. **Versions** — TAKTIK v1 vs TAKTIK v2 against the same three opponents on the same
   eight seeds: score difference plus every order whose result changed.
5. **Developer** — the bot interface, JSON export of a full duel log, and import that
   re-runs the duel and verifies the hash before replaying it.

Built-in bots (all deterministic): **SPRINT** (volume), **MARGE** (ceiling−2 margin),
**TAKTIK v2** (capacity-pressure adaptive), **ZUFALL-FIX** (seeded pseudo-random),
**SNIPER** (generous ceilings only), **BANKER** (hoards capacity for size-5 orders).

**Determinism:** the same seed and the same two bots always produce exactly the same
duel log — the replay screen shows the seed and a short hash of the log to prove it.

## Run it

Static files, no network, no build step. Serve the folder and open the app:

```sh
node serve.ts
# then open http://localhost:8080  (the app itself is game/index.html)
```

## The bot interface

A bot is a JavaScript function that receives the visible state and returns an integer
bid, or `null` to pass:

```js
export const myBot = {
  id: 'my-bot', name: 'MY BOT', tagline: 'what it does',
  bid(state) {
    // state: { seed, leg, orderIndex, ordersLeft, orderSize, priceCeiling,
    //          costPerUnit: 3, cost, myCapacity, myScore, seat, dice, history }
    if (state.myCapacity < state.orderSize) return null; // pass
    const bid = Math.min(state.cost + 5, state.priceCeiling);
    return bid > state.cost ? bid : null;
  },
};
```

## Add a bot

Add your bot object to `BUILT_IN_BOTS` in `game/src/bots-sprint-marge-taktik-zufall.js`
and it joins the arena, replay, league and version screens automatically. Keep it
deterministic: use `state.dice` (seeded per order) instead of `Math.random()`, or your
duels will not replay.

Source layout: `game/src/engine-sealed-bid-duel.js` (rules + hash),
`bots-sprint-marge-taktik-zufall.js`, `leaderboard-round-robin.js`,
`version-comparison-diff.js`, `developer-bot-interface.js` (export/import),
`arena-ui.js` (the five screens). `main.ts` hands `game/`, `screenshots/` and
`dossier.json` to the grader.

---

<sub>Entered on [make.fun](https://make.fun/?ref=rp1x5e31&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
