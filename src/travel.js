/** The one rule for moving a player across the map: address, map pin, friend or joining a game. */
/** Why this trip is not allowed, or ''. `trip`: { x, z, name, driving }. `guards` come from game.guards.teleport. */
export function refusal(player, guards, trip) {
  for (const f of guards) { const why = f(trip); if (why) return why; }
  return trip.driving && player.driving && player.car.stolen ? 'Bring this car to a garage bay first, or go on foot' : '';
}
