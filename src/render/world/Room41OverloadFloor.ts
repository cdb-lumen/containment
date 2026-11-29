import {Matrix4} from 'three';
import type {OriginalKitInstance} from './OriginalShipKitAssets';

const assets = [
  'overload-isolator',
  'overload-breakers',
  'wall-feed-return',
  'feed-isolation-bank',
  'buckled-feed-breakers',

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

export const room41OverloadFloorTraffic = [[41, 468, 448, 102], [445, 268, 480, 87], [445, 660, 480, 74], [909, 468, 331, 102]] as const;

export const room41OverloadFloorMark = [314, 365, 'FEED', false] as const;
