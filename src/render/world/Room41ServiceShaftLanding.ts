import {Matrix4} from 'three';
import type {OriginalKitInstance} from './OriginalShipKitAssets';

const assets = [
  'hoist-drum',
];

export function room41ServiceShaftLanding(): OriginalKitInstance[] {
  return assets.map(asset => ({
    pack: 'p11-room41-service-shaft-landing', asset, matrix: new Matrix4(),
    purpose: 'Room 41 / ' + asset, cutaway: true, castShadow: false,
  }));
}
