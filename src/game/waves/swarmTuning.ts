/**
 * Horde-density tuning (swarm spawn redesign, 2026-12-07).
 *
 * One place for every number the swarm redesign introduced, so balance passes
 * are constant swaps. Simulation-only: no DOM, no wall clock, no Math.random.
 *
 * Model: the room is a continuous stream. Most of the new bodies are cheap
 * "fodder" crawlers (low HP, light bite, small rewards) that wash in fast and
 * die in one or two hits; the authored threats (brutes, stalkers, spitters,
 * carriers, guardians, lessons) keep their numbers, tokens and telegraphs.
 */

/** Act index used by every per-act table: 0 = rooms 0-3, 1 = 4-9, 2 = 10-14, 3 = 15+. */
export function swarmAct(position:number):0|1|2|3 {
 return position<4?0:position<10?1:position<15?2:3;
}

/** Concurrent-alive ceiling by act (bodies; a carrier still costs its existing 4 slots). */
export const SWARM_CONCURRENT_CAP=Object.freeze([18,30,40,50] as const);

/** Beat overlap: the next beat may start once at most this many enemies remain. */
export const OVERLAP_ALIVE=Object.freeze([2,5,7,9] as const);
/** Lull after an overlapped beat (ms). Hard-gated beats keep their authored lull. */
export const OVERLAP_LULL_MS=700;
/** Authored lulls are scaled by this factor (2500 -> 1000 ms). */
export const LULL_SCALE=.4;

/** Ordinary crawler "screen" groups (not lessons / priority / guardians) become fodder: authored count x this (x difficulty waves relative to standard). */
export const FODDER_GROUP_MULTIPLIER=Object.freeze([3,4,4.5,5] as const);
/** Every beat after the room's first gains a fodder surge of this many bodies. */
export const FODDER_SURGE=Object.freeze([8,10,14,16] as const);
/** Arrival spacing for fodder inside a beat (ms between bodies). */
export const FODDER_SPACING_MS=130;
/** Surge bodies alternate across this many breaches. */
export const FODDER_SURGE_BREACHES=2;
/** Pause before the first surge body enters a beat (ms). */
export const FODDER_SURGE_DELAY_MS=1800;

/** Fodder stat multipliers applied at spawn (crawler 42 hp -> ~17 hp; 12 dmg -> ~6). */
export const FODDER_HEALTH_SCALE=.4;
/** Combined cap for any extra health scaling stacked on fodder (second-room, depth ramps). */
export const FODDER_MAX_HEALTH_SCALE=.55;
export const FODDER_DAMAGE_SCALE=.35;
export const FODDER_CREDIT_SCALE=.3;
export const FODDER_DROP_SCALE=.35;
/** Fodder bodies render slightly smaller so they read as swarm, not as the lesson crawler. */
export const FODDER_VISUAL_SCALE=.82;
/** Swarm siphon: every N fodder kills restore a little armour, so cutting through the horde sustains the marine. */
export const FODDER_SIPHON_KILLS=5;
export const FODDER_SIPHON_ARMOR=3;

/** Attack admission at density (standard values; story/veteran scale from DIFFICULTIES). */
export const FODDER_MELEE_TOKEN_COST=.25;
export const SWARM_MELEE_TOKEN_BONUS=2;
export const SWARM_WINDUP_BONUS=2;
export const SWARM_BERTH_CAPACITY=8;
export const SWARM_MELEE_START_GAP_MS=150;
export const SWARM_MELEE_FINISH_GAP_MS=300;
