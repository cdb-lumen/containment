import {Matrix4} from 'three';
import type {OriginalKitInstance} from './OriginalShipKitAssets';

const assets = [
  'array-feed-mast',
  'operator-log-station',
  'transmitter-drawers',

  'gimballed-waveguide',
  'transmission-chamber-housing-0',
  'transmission-chamber-housing-1',
  'transmission-chamber-housing-2',
];

export function room41TransmissionChamber(): OriginalKitInstance[] {
  return assets.map(asset => ({
    pack: 'p11-room41-transmission-chamber', asset, matrix: new Matrix4(),
    purpose: 'Room 41 / ' + asset, cutaway: true, castShadow: false,
  }));
}

export const room41TransmissionChamberTraffic = [[0, 390, 1200, 96], [614, 474, 90, 391]] as const;

export const room41TransmissionChamberMark = [495, 374, 'UPLINK', false] as const;
