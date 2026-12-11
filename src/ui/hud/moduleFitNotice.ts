import type {DepthGame} from '../../DepthGame';
import type {HandlingId} from '../../game/roguelike/handlingVariants';

const notices = new WeakMap<DepthGame, Map<HandlingId, string>>();

export function noteModuleFit(game: DepthGame, id: HandlingId, message: string): void {
    const pending = notices.get(game) ?? new Map<HandlingId, string>();
    pending.set(id, message);
    notices.set(game, pending);
}

export function takeModuleFits(game: DepthGame): ReadonlyMap<HandlingId, string> | undefined {
    const pending = notices.get(game);
    notices.delete(game);
    return pending;
}
