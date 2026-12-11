import { HANDLING } from '../../game/roguelike/handlingVariants';
import type { BuildState } from '../../game/roguelike/types';
import { RETURN_ROUND_GUNS, RETURN_ROUND_MOVES, RETURN_ROUND_PATH, stationCard, type StationCardId } from '../../game/roguelike/stations';

export const gunneryToolHint = 'Part of five Gunnery Cross-links.';
export const gunneryToolGlyph = 'loadout';

export function stationMove(id: StationCardId, build: BuildState): string {
  if (id === 'spotter-sight') return stationCard(id)!.definition.action + ' Resistant marks use a diamond and do not stagger.';
  if (id === 'return-round') {
    const form = build.handlingVariants?.['piercing-rounds'] ?? 'original';
    return `${RETURN_ROUND_GUNS}: ${RETURN_ROUND_MOVES[form]}. ${RETURN_ROUND_PATH}`;
  }
  return producerActions[id] ?? stationCard(id)!.definition.action;
}

const producerActions: Partial<Record<StationCardId, string>> = {
  'ice-stitch': 'Shoot a mark chilled by Cryogenics to send ice back through enemies toward your gun.',
  'pilot-light': 'Shoot an unlit foe near a mark burned by Thermal to ignite it and scorch enemies between.',
  switchyard: 'Shoot a mark shocked by Power Grid from afar to arc to foes on either side.',
};

const stationFaces: Partial<Record<StationCardId, string>> = {
  'spotter-sight': 'Swap guns, hit to mark a survivor, then hit again to stagger.',
  'bank-warrant': 'Bank a Wall Bank shot into the mark to throw it sideways or stagger it.',
};

export function stationFace(id: StationCardId, build: BuildState): string {
  if (id !== 'return-round') return stationFaces[id] ?? stationMove(id, build);
  const form = build.handlingVariants?.['piercing-rounds'] ?? 'original';
  return `${RETURN_ROUND_GUNS}. ${RETURN_ROUND_MOVES[form]} for a return shot.`;
}

const repeatMoves: Partial<Record<StationCardId, string>> = {
  'cold-crossing': 'chilling pursuers, dashing past them, then walking back onto the pad',
  'ice-stitch': 'shoot a mark chilled by Cryogenics through a line of enemies',
  'bank-warrant': 'Wall Bank by shooting the wall beside the mark',
  'pilot-light': 'shoot an unlit foe beside a mark burned by Thermal',
  switchyard: 'back up and shoot a mark shocked by Power Grid',
};

export type ReturnFit = 'original' | 'a' | 'b';

export function isReturnFit(value: unknown): value is ReturnFit {
  return value === 'original' || value === 'a' || value === 'b';
}

export function returnFitName(form: ReturnFit): string {
  return form === 'original' ? 'Original Piercing Rounds' : HANDLING['piercing-rounds'][form].name;
}

export function stationRepeatMove(id: StationCardId, build: BuildState): string | undefined {
  if (id !== 'return-round') return repeatMoves[id];
  const form = build.handlingVariants?.['piercing-rounds'] ?? 'original';
  return `${returnFitName(form)} by ${returnInputs[form]}`;
}

export const returnInputs: Record<ReturnFit, string> = {
  original: 'shooting through the mark into the foe behind it',
  a: 'killing the mark and hitting the foe behind it',
  b: 'hitting the mark, stepping sideways and hitting it again',
};
