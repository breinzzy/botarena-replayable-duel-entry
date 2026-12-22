// BotArena engine: the sealed-bid delivery-order duel, exactly as the brief lays it out.
// 30 orders (size 1-5, ceiling 8-28), 24 capacity each, cost 3/unit, lowest valid bid wins,
// equal bids go to the fixed seat priority (Seat A), the sequence is played twice with the
// seats swapped, and the higher total wins. Same seed + same bots = same duel log, always.

export const DUEL_RULES = {
  ordersPerDuel: 30,
  orderSizeMin: 1,
  orderSizeMax: 5,
  ceilingMin: 8,
  ceilingMax: 28,
  startCapacity: 24,
  costPerUnit: 3,
  tiePrioritySeat: 'A',
  legs: 2, // the same order sequence, seats swapped for leg 2
};

/** mulberry32: tiny deterministic PRNG; the only randomness BotArena ever uses. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 30 delivery orders of a duel, generated from the seed alone. */
export function generateOrders(seed) {
  const rand = mulberry32(seed);
  const orders = [];
  for (let i = 0; i < DUEL_RULES.ordersPerDuel; i++) {
    const size = DUEL_RULES.orderSizeMin + Math.floor(rand() * (DUEL_RULES.orderSizeMax - DUEL_RULES.orderSizeMin + 1));
    const ceiling = DUEL_RULES.ceilingMin + Math.floor(rand() * (DUEL_RULES.ceilingMax - DUEL_RULES.ceilingMin + 1));
    orders.push({ index: i, size, ceiling, cost: size * DUEL_RULES.costPerUnit });
  }
  return orders;
}

/** A bid counts only above cost, at or under the ceiling, with capacity to serve the order. */
export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling && capacityLeft >= order.size;
}

/** Why a submitted bid did not count, in words a replay can show. */
export function invalidBidReason(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return 'passed';
  if (!Number.isInteger(bid)) return 'not an integer bid';
  if (capacityLeft < order.size) return `only ${capacityLeft} capacity left for a size-${order.size} order`;
  if (bid <= order.cost) return `bid ${bid} is not above cost ${order.cost}`;
  if (bid > order.ceiling) return `bid ${bid} is over the ceiling ${order.ceiling}`;
  return 'valid';
}

/** One deterministic dice value per bot per order, so seeded bots stay replayable. */
export function diceFor(seed, leg, orderIndex, botId) {
  let h = (seed >>> 0) ^ Math.imul(leg + 1, 0x9e3779b1) ^ Math.imul(orderIndex + 1, 0x85ebca6b);
  for (let i = 0; i < botId.length; i++) h = Math.imul(h ^ botId.charCodeAt(i), 0x27d4eb2f);
  return mulberry32(h >>> 0)();
}

/**
 * Play one leg: botSeatA holds Seat A (tie priority), botSeatB holds Seat B.
 * Each bot sees the order size, the ceiling and its own remaining capacity,
 * then returns a hidden integer bid or null to pass. Bids reveal together.
 */
export function runLeg(orders, botSeatA, botSeatB, seed, leg) {
  const seats = [
    { seat: 'A', bot: botSeatA, capacity: DUEL_RULES.startCapacity, score: 0, ordersWon: 0 },
    { seat: 'B', bot: botSeatB, capacity: DUEL_RULES.startCapacity, score: 0, ordersWon: 0 },
  ];
  const history = [];
  const entries = orders.map((order) => {
    const bids = seats.map((s) => {
      const visibleState = {
        seed, leg, orderIndex: order.index, ordersLeft: DUEL_RULES.ordersPerDuel - order.index,
        orderSize: order.size, priceCeiling: order.ceiling, costPerUnit: DUEL_RULES.costPerUnit,
        cost: order.cost, myCapacity: s.capacity, myScore: s.score, seat: s.seat,
        dice: diceFor(seed, leg, order.index, s.bot.id), history: history.slice(),
      };
      const raw = s.bot.bid(visibleState);
      return raw === undefined ? null : raw;
    });
    const valid = seats.map((s, i) => isValidBid(bids[i], order, s.capacity));
    let winnerSeat = null;
    if (valid[0] && valid[1]) winnerSeat = bids[0] <= bids[1] ? 'A' : 'B'; // tie -> Seat A priority
    else if (valid[0]) winnerSeat = 'A';
    else if (valid[1]) winnerSeat = 'B';
    let earned = 0;
    if (winnerSeat) {
      const w = seats[winnerSeat === 'A' ? 0 : 1];
      earned = bids[winnerSeat === 'A' ? 0 : 1] - order.cost;
      w.capacity -= order.size;
      w.score += earned;
      w.ordersWon += 1;
    }
    const entry = {
      leg, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      bidA: bids[0], bidB: bids[1], validA: valid[0], validB: valid[1],
      winnerSeat, earned,
      capacityA: seats[0].capacity, capacityB: seats[1].capacity,
      scoreA: seats[0].score, scoreB: seats[1].score,
    };
    entry.why = explainOrder(entry, botSeatA, botSeatB);
    history.push(entry);
    return entry;
  });
  return {
    leg, seatA: botSeatA.id, seatB: botSeatB.id, entries,
    scoreA: seats[0].score, scoreB: seats[1].score,
    capacityA: seats[0].capacity, capacityB: seats[1].capacity,
    ordersWonA: seats[0].ordersWon, ordersWonB: seats[1].ordersWon,
  };
}

/** The replay sentence for one order: who won, by what rule, and what it paid. */
export function explainOrder(entry, botSeatA, botSeatB) {
  const name = { A: botSeatA.name, B: botSeatB.name };
  const bid = { A: entry.bidA, B: entry.bidB };
  const valid = { A: entry.validA, B: entry.validB };
  if (!entry.winnerSeat) {
    const whyA = invalidBidReason(entry.bidA, entry, entry.capacityA + 0);
    const whyB = invalidBidReason(entry.bidB, entry, entry.capacityB + 0);
    if (entry.ceiling <= entry.cost) return `No valid bid exists: ceiling ${entry.ceiling} never beats cost ${entry.cost}. Order goes to nobody.`;
    return `No valid bid (${name.A} ${whyA}; ${name.B} ${whyB}). Order goes to nobody, capacity untouched.`;
  }
  const w = entry.winnerSeat;
  const l = w === 'A' ? 'B' : 'A';
  const pay = `${name[w]} earns ${bid[w]} − cost ${entry.cost} = +${entry.earned}, spends ${entry.size} capacity.`;
  if (valid[l] && bid[w] === bid[l]) return `Equal bids at ${bid[w]}: fixed Seat A priority decides. ${pay}`;
  if (valid[l]) return `${name[w]} bid ${bid[w]}, under ${name[l]}'s ${bid[l]}: lowest valid bid wins. ${pay}`;
  return `Only ${name[w]} bid validly (${bid[w]}); ${name[l]} ${invalidBidReason(bid[l], entry, l === 'A' ? entry.capacityA : entry.capacityB)}. ${pay}`;
}

/** A full duel: the same 30 orders twice, seats swapped, higher total wins. */
export function runDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const leg1 = runLeg(orders, botA, botB, seed, 1);
  const leg2 = runLeg(orders, botB, botA, seed, 2); // seats swapped: botB holds Seat A priority
  const totalA = leg1.scoreA + leg2.scoreB;
  const totalB = leg1.scoreB + leg2.scoreA;
  const log = {
    format: 'botarena-duel-log/v1', seed, botA: botA.id, botB: botB.id,
    rules: { ...DUEL_RULES }, orders, legs: [leg1, leg2],
    totalA, totalB, winner: totalA > totalB ? botA.id : totalB > totalA ? botB.id : null,
  };
  log.hash = hashDuelLog(log);
  return log;
}

/** Short hash of the canonical duel log: the replay fingerprint shown on screen. */
export function hashDuelLog(log) {
  const canonical = JSON.stringify([
    log.seed, log.botA, log.botB,
    log.legs.map((leg) => leg.entries.map((e) => [e.size, e.ceiling, e.bidA, e.bidB, e.winnerSeat, e.earned])),
    log.totalA, log.totalB,
  ]);
  let h1 = 0xdeadbeef ^ canonical.length;
  let h2 = 0x41c6ce57 ^ canonical.length;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}
