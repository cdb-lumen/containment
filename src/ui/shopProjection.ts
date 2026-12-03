import type {DepthGame} from '../DepthGame';
import {CombatSystem} from '../game/combat/CombatSystem';
import {serviceRepairAmounts} from '../game/roguelike/economy';
import {progressionFor} from '../game/roguelike/progression';
import type {RunResources} from '../game/roguelike/types';

export type ShopService = 'heal' | 'armor' | 'ammo';
export type ShopResource = Readonly<{id: string; label: string; current: number; maximum: number; free: number; after: Readonly<Record<ShopService, number>>}>;
export type ShopProjection = Readonly<{credits: number; resources: readonly ShopResource[]; available: Readonly<Record<ShopService, boolean>>}>;

/** Detached public combat actions mirror recovery boons without changing the run.
 * The UI never applies this preview; claimResources remains the sole authority.
 */
export function getShopProjection(game: DepthGame): ShopProjection {
  const combat = game.combat, act = progressionFor(game.node).act;
  const source = combat.getRunResources();
  const preview = new CombatSystem();
  preview.setModifiers(combat.modifiers);
  preview.setBuild(game.expedition.build);
  preview.restoreRunResources(source);
  const caps = preview.mutationResources();
  const {service} = game.expedition.run;
  if (!(service?.nodeId === game.node.id && service.allocationClaimed)) {
    if (game.node.reward === 'healing') {
      preview.restoreHealth(35 + act * 5);
      preview.restoreArmor(15 + act * 5);
    } else if (game.node.reward === 'supplies') {
      preview.collectAmmoPack(false);
      preview.collectAmmoPack(false);
      preview.addGrenades(1);
    }
  }
  const repair = serviceRepairAmounts(game.difficulty);
  const free = preview.getRunResources();
  const paid = {} as Record<ShopService, RunResources>;
  for (const id of ['heal','armor','ammo'] as const) {
    preview.restoreRunResources(free);
    if (id === 'heal') preview.restoreHealth(repair.heal);
    else if (id === 'armor') preview.restoreArmor(repair.armor);
    else preview.refillShopAmmo();
    paid[id] = preview.getRunResources();
  }
  const row = (id: string, label: string, maximum: number, read: (r: RunResources)=>number): ShopResource => ({id,label,maximum,current:read(source),free:read(free),after:{heal:read(paid.heal),armor:read(paid.armor),ammo:read(paid.ammo)}});
  const resources = [row('health','Health',caps.maxHealth,r=>r.health),row('armor','Armor',caps.maxArmor,r=>r.armor),
    ...(['rifle','shotgun','plasma','rocket'] as const).map(id=>row(id,id[0].toUpperCase()+id.slice(1)+' reserve',preview.mutationResources(id).maxReserve,r=>r.ammo[id].reserve)),
    row('grenades','Grenades',6,r=>r.grenades)];
  const available = {heal:game.canPurchaseService('heal'),armor:game.canPurchaseService('armor'),ammo:game.canPurchaseService('ammo')};
  return {credits:source.credits,resources,available};
}
