import {Matrix4} from 'three';
import type {OriginalKitInstance} from './OriginalShipKitAssets';

const assets = [
  'annulus-pressure-monitors',
  'annulus-valve-locker',
  'ribbed-pressure-jacket',
  'annulus-regulator',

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

export const room41ContainmentAnnulusTraffic = [[0, 463, 555, 111], [450, 218, 699, 86], [450, 754, 699, 86], [1053, 218, 90, 621], [454, 218, 89, 621], [1143, 463, 297, 111]] as const;

export const room41ContainmentAnnulusMark = [193, 408, 'RING', false] as const;
