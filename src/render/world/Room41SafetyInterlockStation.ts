import {Matrix4} from 'three';
import type {OriginalKitInstance} from './OriginalShipKitAssets';

const assets = [
  'interlock-lockers',
  'respirator-rack',
  'decontamination-intake',

  'captive-breaker-bank',
  'safety-interlock-station-housing-1',
  'safety-interlock-station-housing-2',
  'safety-interlock-station-housing-3',
];

export function room41SafetyInterlockStation(): OriginalKitInstance[] {
  return assets.map(asset => ({
    pack: 'p11-room41-safety-interlock-station', asset, matrix: new Matrix4(),
    purpose: 'Room 41 / ' + asset, cutaway: true, castShadow: false,
  }));
}

export const room41SafetyInterlockStationTraffic = [[0, 427, 1280, 106], [318, 160, 77, 267], [879, 170, 81, 365]] as const;

export const room41SafetyInterlockStationMark = [165, 330, 'CHECK', false] as const;
