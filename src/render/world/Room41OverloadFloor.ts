import {Matrix4} from 'three';
import type {OriginalKitInstance} from './OriginalShipKitAssets';

const assets = [
  'overload-floor-housing-0',
  'overload-floor-housing-1',
  'reaction-feed-crown',
];

export function room41OverloadFloor(): OriginalKitInstance[] {
  return assets.map(asset => ({
    pack: 'p11-room41-overload-floor', asset, matrix: new Matrix4(),
    purpose: 'Room 41 / ' + asset, cutaway: true, castShadow: false,
  }));
}
