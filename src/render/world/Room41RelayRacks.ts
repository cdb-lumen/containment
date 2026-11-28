import {Matrix4} from 'three';
import type {OriginalKitInstance} from './OriginalShipKitAssets';

const assets = [
  'relay-racks-housing-0',
  'relay-racks-housing-1',
  'relay-racks-housing-2',
  'relay-racks-housing-3',
  'fibre-spine',
  'relay-racks-housing-5',
];

export function room41RelayRacks(): OriginalKitInstance[] {
  return assets.map(asset => ({
    pack: 'p11-room41-relay-racks', asset, matrix: new Matrix4(),
    purpose: 'Room 41 / ' + asset, cutaway: true, castShadow: false,
  }));
}

export const room41RelayRacksTraffic = [[3, 447, 580, 106], [706, 448, 570, 104], [530, 210, 250, 82], [530, 710, 250, 82]] as const;

export const room41RelayRacksMark = [120, 317, 'A / PATCH', false] as const;
