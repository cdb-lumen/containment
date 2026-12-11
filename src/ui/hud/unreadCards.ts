import type {DepthGame} from '../../DepthGame';

/** The HUD tells the debrief which first payoffs of new cards the run ended before the player could read (a payment in the frame
 *  the marine died, or a name cut off in its hold). Presentation only, keyed by game so a disposed HUD leaves nothing behind. */
const providers = new WeakMap<DepthGame, () => readonly string[]>();

export function provideUnreadCards(game: DepthGame, read: () => readonly string[]): void { providers.set(game, read); }
export function forgetUnreadCards(game: DepthGame): void { providers.delete(game); }
export function unreadCards(game: DepthGame): readonly string[] { return providers.get(game)?.() ?? []; }
