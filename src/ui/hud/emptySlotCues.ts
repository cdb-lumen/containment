import type {DepthGame} from '../../DepthGame';

/** The HUD owns denial timing, while the screen manager supplies the UI audio sink. */
export const emptySlotCues = new WeakMap<DepthGame, () => void>();
