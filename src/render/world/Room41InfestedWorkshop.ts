import {Matrix4} from 'three';
import type {OriginalKitInstance} from './OriginalShipKitAssets';

const assets = [
  'long-bed-lathe',
  'infested-workshop-housing-1',
  'infested-workshop-housing-2',
  'infested-workshop-housing-3',
  'infested-workshop-housing-4',
  'infested-workshop-housing-5',
];

export function room41InfestedWorkshop(): OriginalKitInstance[] {
  return assets.map(asset => ({
    pack: 'p11-room41-infested-workshop', asset, matrix: new Matrix4(),
    purpose: 'Room 41 / ' + asset, cutaway: true, castShadow: false,
  }));
}
