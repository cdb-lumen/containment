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

export const room41RelayRacksMark = [345, 405, 'A / PATCH', false] as const;

/** Recess the former raised tray and combs into the playable aisle. */
export function paintRoom41RelayTrench(c: CanvasRenderingContext2D): void {
  c.fillStyle = '#252e31';
  c.fillRect(426, 403, 165, 47);
  c.fillRect(385, 457, 57, 36);
  c.strokeStyle = '#3f5553';
  c.lineWidth = 3;
  for (const offset of [-6, 0, 6]) {
    c.beginPath();
    c.moveTo(610, 420 + offset);
    c.lineTo(547, 420 + offset);
    c.lineTo(500, 463 + offset);
    c.lineTo(416, 463 + offset);
    c.stroke();
  }
  c.fillStyle = '#697873';
  for (const y of [404, 446]) c.fillRect(426, y, 165, 3);
  for (let x = 438; x <= 583; x += 17) c.fillRect(x, 407, 4, 39);
  c.fillStyle = '#77745c';
  for (const x of [395, 406, 417, 428]) c.fillRect(x, 466, 5, 18);
}
