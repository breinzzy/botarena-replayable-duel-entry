// The built-in reference bots. A bot is one function: bid(visibleState) -> integer bid | null.
// Every bot here is deterministic: same seed, same duel, same bids, every replay.

/** Clamp a wanted margin into a legal bid, or pass when no legal bid exists. */
export function bidForMargin(state, margin) {
  if (state.myCapacity < state.orderSize) return null;
  const bid = Math.min(state.cost + margin, state.priceCeiling);
  return bid > state.cost ? bid : null;
}

/** Sprint: bids cost+1 to win volume, only easing off when capacity runs scarce. */
export function sprintBid(state) {
  const scarce = state.myCapacity < state.ordersLeft * 0.55;
  return bidForMargin(state, (scarce ? 3 : 2) + state.orderSize);
}

/** Marge: bids one under the ceiling and banks fat margins on the orders nobody contests. */
export function margeBid(state) {
  if (state.myCapacity < state.orderSize) return null;
  const bid = state.priceCeiling - 2;
  return bid > state.cost ? bid : null;
}

/** Taktik v1 (last season): a flat cost+4 on everything, blind to capacity and clock. */
export function taktikV1Bid(state) {
  return bidForMargin(state, 4);
}

/**
 * Taktik v2: adapts the margin to capacity pressure. Rich in capacity with few orders
 * left, it dives toward cost+1 to spend the tank; short on capacity, it prices like
 * Marge and lets cheap orders go. The version screen races v1 against this v2.
 */
export function taktikV2Bid(state) {
  const pressure = state.myCapacity / Math.max(1, state.ordersLeft); // capacity per order left
  const headroom = state.priceCeiling - state.cost;
  if (headroom <= 0) return null;
  let share;
  if (pressure >= 1.6) share = 0.12;       // tank full, clock short: win almost everything
  else if (pressure >= 1.0) share = 0.30;
  else if (pressure >= 0.65) share = 0.50;
  else share = 0.75;                       // capacity precious: only paid properly
  share += (3 - state.orderSize) * 0.06; // small orders carry the fattest margin per capacity unit
  if (state.orderSize >= 4 && pressure < 0.8) share += 0.12; // big orders must pay for the tank they drain
  return bidForMargin(state, Math.max(1, Math.round(headroom * Math.min(share, 0.95))));
}

/** Zufall-fix: seeded pseudo-random margin, fixed forever by the duel seed. */
export function zufallFixBid(state) {
  const headroom = state.priceCeiling - state.cost;
  if (headroom <= 0) return null;
  return bidForMargin(state, 1 + Math.floor(state.dice * headroom));
}

/** Sniper: passes on thin orders, strikes cost+2 only where the ceiling is generous. */
export function sniperBid(state) {
  const headroom = state.priceCeiling - state.cost;
  if (headroom < 7 || state.orderSize > 4) return null;
  return bidForMargin(state, 3);
}

/** Banker: hoards capacity for size-4/5 orders, then spends the vault down late. */
export function bankerBid(state) {
  if (state.ordersLeft <= 6) return bidForMargin(state, 2); // endgame: unspent capacity is worthless
  if (state.orderSize >= 4) return bidForMargin(state, 3);
  if (state.orderSize === 3) return bidForMargin(state, 6);
  return bidForMargin(state, Math.max(4, state.priceCeiling - state.cost - 3)); // small orders only at a banker's price
}

/** The six shipped reference bots, in roster order. */
export const BUILT_IN_BOTS = [
  { id: 'sprint', name: 'SPRINT', tagline: 'volume racer, bids low', color: '#ffb02e', bid: sprintBid },
  { id: 'marge', name: 'MARGE', tagline: 'ceiling−2 margin banker', color: '#ff5d8f', bid: margeBid },
  { id: 'taktik', name: 'TAKTIK v2', tagline: 'capacity-pressure adaptive', color: '#2ee6a8', bid: taktikV2Bid },
  { id: 'zufall-fix', name: 'ZUFALL-FIX', tagline: 'seeded pseudo-random', color: '#b78bff', bid: zufallFixBid },
  { id: 'sniper', name: 'SNIPER', tagline: 'only generous ceilings', color: '#4cc9ff', bid: sniperBid },
  { id: 'banker', name: 'BANKER', tagline: 'hoards for size-5 orders', color: '#ffe45e', bid: bankerBid },
];

/** Taktik v1, kept only so the version screen can race it against v2. */
export const TAKTIK_V1 = { id: 'taktik-v1', name: 'TAKTIK v1', tagline: 'flat cost+4, last season', color: '#7d8aa5', bid: taktikV1Bid };

export function botById(id) {
  return BUILT_IN_BOTS.find((b) => b.id === id) || (id === TAKTIK_V1.id ? TAKTIK_V1 : BUILT_IN_BOTS[0]);
}
