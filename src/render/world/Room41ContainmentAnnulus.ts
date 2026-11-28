import {Matrix4} from 'three';
import type {OriginalKitInstance} from './OriginalShipKitAssets';

const assets = [
  'containment-annulus-housing-0',
  'containment-annulus-housing-1',
  'segmented-containment-collar',
];

export function room41ContainmentAnnulus(): OriginalKitInstance[] {
  return assets.map(asset => ({
    pack: 'p11-room41-containment-annulus', asset, matrix: new Matrix4(),
    purpose: 'Room 41 / ' + asset, cutaway: true, castShadow: false,
  }));
}
