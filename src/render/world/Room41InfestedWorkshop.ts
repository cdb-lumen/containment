import {Matrix4} from 'three';
import type {OriginalKitInstance} from './OriginalShipKitAssets';

const assets = [
  'wall-vice-bench',
  'loading-bay-arbor-press',
  'parts-trolley',
  'parts-shelf',
  'lathe-tool-bench',
  'wall-tool-board',
  'infested-lathe-carriage',
  'stranded-tool-cart',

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

export const room41InfestedWorkshopTraffic = [[0, 440, 956, 105], [951, 604, 329, 73], [350, 168, 82, 273]] as const;

export const room41InfestedWorkshopMark = [54, 391, 'LATHE', false] as const;
