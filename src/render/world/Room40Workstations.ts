import type {Group} from 'three';
import {IncidentPieces} from './Inc13StoryIncidents';

/** Work surfaces and possessions sit inside authored equipment or partition footprints. */
export function addRoom40Workstation(root: Group, id: string): void {
  const pieces = new IncidentPieces();
  switch (id) {
    case 'manual-control-chamber':
      // Cabinet side desk, folded log and enamel mug.
      pieces.box(0, 20, 0, 94, 40, 45, 0x484944);
      pieces.box(0, 41, 0, 94, 3, 45, 0x7a6852);
      pieces.box(-15, 43, 4, 16, 1, 12, 0x9a8a6e, .16);
      for (let i = 0; i < 3; i++) pieces.box(-15, 44, i * 2 + 1, 10, .4, .5, 0x47483e);
      pieces.rod([12, 42, 0], [12, 50, 0], 3.5, 0x657f81);
      pieces.rod([12, 50.1, 0], [12, 50.3, 0], 2.7, 0x263534);
      pieces.rod([15, 48, 0], [18, 47, 0], .8, 0x657f81);
      pieces.rod([18, 47, 0], [15, 44, 0], .8, 0x657f81);
      pieces.finish(root, 'authorization-shift-log', 310, 246);
      break;
    case 'coolant-plant':
      // Flanged expansion vessel and the wrench kept on its base.
      pieces.box(0, 12, 0, 102, 24, 43, 0x384e54);
      pieces.box(0, 25, 0, 102, 3, 43, 0x567377);
      pieces.rod([-40, 42, -5], [40, 42, -5], 17, 0x55777a);
      for (const x of [-36, 36]) pieces.rod([x - 3, 42, -5], [x + 3, 42, -5], 19, 0x819797);
      pieces.box(0, 49, 12, 26, 8, 1, 0x947c50);
      for (const x of [-8, 0, 8]) pieces.box(x, 49, 12.7, 2, 4, .6, 0x423e31);
      pieces.rod([19, 27, 17], [32, 27, 17], 1.5, 0x9caaa6);
      pieces.finish(root, 'return-expansion-vessel', 680, 625);
      break;
    case 'swarm-junction':
      // Distinct recessed service bank with three deep vent mouths.
      pieces.box(0, 23, 0, 152, 46, 34, 0x3c4947);
      for (const x of [-47, 0, 47]) {
        pieces.box(x, 23, 17.5, 37, 30, 1, 0x242a29);
        for (const y of [13, 19, 25, 31]) pieces.box(x, y, 18.3, 34, 1.5, 1, 0x67746c);
      }
      pieces.box(-46, 40, 17.6, 27, 4, 1, 0x99825f);
      pieces.finish(root, 'north-airway-locker-bank', 265, 318).scale.y = .60;
      break;
    case 'shielding-gate':
      // Laminated leaf parked in its receiver, with calibration tags on the rim.
      pieces.box(0, 29, 0, 119, 58, 177, 0x444b60);
      for (const x of [-41, 0, 41]) pieces.box(x, 58, 0, 12, 6, 173, 0x747789);
      pieces.box(0, 36, -88, 107, 8, 2, 0x8a8394);
      for (const x of [-40, -28, -16]) pieces.box(x, 39, -89.4, 7, 9, 1, 0x968266);
      pieces.finish(root, 'shield-leaf-receiver', 978, 724);
      break;
  }
}
