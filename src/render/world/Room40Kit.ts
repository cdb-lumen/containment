import {Matrix4} from 'three';
import type {OriginalKitInstance, OriginalKitPack} from './OriginalShipKitAssets';

const kits: Readonly<Record<string, readonly [OriginalKitPack, string, number]>> = {
  'manual-control-chamber': ['p11-room40-manual', 'authorization-bank', 5],
  'coolant-plant': ['p11-room40-coolant', 'coolant-pump', 6],
  'swarm-junction': ['p11-room40-swarm', 'brood-plenum', 2],
  'shielding-gate': ['p11-room40-shielding', 'shield-machinery', 3],
};

export function room40Kit(id: string): OriginalKitInstance[] {
  const kit = kits[id];
  if (!kit) return [];
  const [pack, asset, count] = kit;
  const instances: OriginalKitInstance[] = Array.from({length: count}, (_, index) => ({
    pack, asset: `${asset}-${index}`, matrix: new Matrix4(), purpose: 'Room 40 / ' + asset,
    cutaway: true, castShadow: false,
  }));
  if (id === 'coolant-plant') instances.push({
    pack, asset: 'ruptured-header-and-pump', matrix: new Matrix4(),
    purpose: 'Room 40 / connected pressure failure', cutaway: true, castShadow: false,
  });
  return instances;
}
