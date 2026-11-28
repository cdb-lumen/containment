import {Matrix4} from 'three';
import type {OriginalKitInstance} from './OriginalShipKitAssets';

const assets = [
  'scanner-bed',
  'diagnostic-trolley',
  'observation-partition',

  'chart-recorder',
  'diagnostic-gallery-housing-1',
  'diagnostic-gallery-housing-2',
  'diagnostic-gallery-housing-3',
  'diagnostic-gallery-housing-4',
  'diagnostic-gallery-housing-5',
  'diagnostic-gallery-housing-6',
];

export function room41DiagnosticGallery(): OriginalKitInstance[] {
  return assets.map(asset => ({
    pack: 'p11-room41-diagnostic-gallery', asset, matrix: new Matrix4(),
    purpose: 'Room 41 / ' + asset, cutaway: true, castShadow: false,
  }));
}

export const room41DiagnosticGalleryTraffic = [[0, 427, 1280, 105], [450, 158, 82, 269], [591, 533, 110, 333]] as const;

export const room41DiagnosticGalleryMark = [126, 291, 'RECORD', false] as const;
