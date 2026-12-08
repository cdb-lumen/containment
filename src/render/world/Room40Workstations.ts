import {markKitFallback} from './surfaceDepthLayers';
import type {Group} from 'three';
import {IncidentPieces} from './Inc13StoryIncidents';

/** Work surfaces and possessions sit inside authored equipment or partition footprints. */
export function addRoom40Workstation(root: Group, id: string): void {
  const pieces = new IncidentPieces();
  switch (id) {
    case 'coolant-plant':
      // Flanged expansion vessel and the wrench kept on its base.
      pieces.box(0, 11.5, 0, 100, 23, 41, 0x384e54);
      pieces.box(0, 25, 0, 102, 3, 43, 0x567377);
      pieces.rod([-40, 42, -5], [40, 42, -5], 17, 0x55777a);
      for (const x of [-36, 36]) pieces.rod([x - 3, 42, -5], [x + 3, 42, -5], 19, 0x819797);
      pieces.box(0, 49, 12, 26, 8, 1, 0x947c50);
      for (const x of [-8, 0, 8]) pieces.box(x, 49, 12.7, 2, 4, .6, 0x423e31);
      pieces.rod([19, 27, 17], [32, 27, 17], 1.5, 0x9caaa6);
      markKitFallback(pieces.finish(root, 'return-expansion-vessel', 680, 625));
      break;

  }
}
