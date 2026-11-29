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

export const room41ServiceShaftLandingTraffic = [[112, 90, 104, 646], [164, 74, 1036, 90], [164, 711, 1036, 99]] as const;

export const room41ServiceShaftLandingMark = [284, 401, 'LIFT', true] as const;
