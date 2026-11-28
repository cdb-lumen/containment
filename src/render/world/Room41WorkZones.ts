import {SHIP_ARCHITECTURE_PLANS} from '../../game/roguelike/shipArchitectureLayouts';
import type {RoomTemplate} from '../../game/roguelike/types';
import {shipInteriorFurnishings} from '../../game/roguelike/shipInteriorFurnishings';
import {sealedFloorServices} from './RoomInteriors';
import {room41ReplacesFurnishing} from './Room41Kit';

type DeckRect = readonly [number, number, number, number];

function grating(c: CanvasRenderingContext2D, [x, y, w, d]: DeckRect, frame: string): void {
  c.fillStyle = frame;
  c.fillRect(x, y, w, d);
  c.fillStyle = '#21282a';
  c.fillRect(x + 4, y + 4, w - 8, d - 8);
  c.fillStyle = '#526063';
  const horizontal = w > d;
  for (let n = 10; n < (horizontal ? w : d) - 5; n += 15) {
    if (horizontal) c.fillRect(x + n, y + 4, 3, d - 8);
    else c.fillRect(x + 4, y + n, w - 8, 3);
  }
}

function outlinedBay(c: CanvasRenderingContext2D, [x, y, w, d]: DeckRect, color: string): void {
  c.strokeStyle = color;
  c.lineWidth = 5;
  c.setLineDash([20, 9]);
  c.strokeRect(x - 7, y - 7, w + 14, d + 14);
  c.setLineDash([]);
}

export function paintRoom41WorkZones(c: CanvasRenderingContext2D, room: RoomTemplate): void {
  switch (room.id) {
    case 'infested-workshop':
      c.fillStyle = '#46443e';
      c.fillRect(37, 320, 340, 334);
      c.strokeStyle = '#25262a';
      c.lineWidth = 4;
      for (let y = 329; y < 648; y += 51) c.strokeRect(39, y, 334, 49);
      for (const [x, y] of [[100, 394], [246, 470], [317, 563]]) {
        const oil = c.createRadialGradient(x, y, 5, x, y, 67);
        oil.addColorStop(0, '#29242d');
        oil.addColorStop(1, 'rgba(41,36,45,0)');
        c.fillStyle = oil;
        c.fillRect(x - 67, y - 67, 134, 134);
      }
      grating(c, [66, 365, 169, 31], '#a18a5c');
      grating(c, [73, 593, 217, 41], '#a18a5c');
      outlinedBay(c, [69, 401, 204, 170], '#a38a51');
      c.fillStyle = '#625b46';
      for (let x = 280; x < 420; x += 37) c.fillRect(x, 383, 19, 48);
      for (const r of [...room.obstacles, ...shipInteriorFurnishings(room).filter(f => room41ReplacesFurnishing(room, f.x, f.z)).flatMap(f => f.colliders)]) {
        outlinedBay(c, [r.x, r.y, r.width, r.height], '#827044');
      }
      const arena = SHIP_ARCHITECTURE_PLANS['infested-workshop']?.arena;
      if (!arena) break;
      c.save();
      c.translate(arena.x, arena.y + 35.2);
      c.rotate(.15);
      c.fillStyle = 'rgba(24,30,30,.5)';
      c.fillRect(-38, -14, 76, 28);
      c.fillStyle = 'rgba(106,111,99,.58)';
      for (const y of [-13, 12]) c.fillRect(-38, y, 76, 2);
      for (const x of [-34, -15, 4, 23]) c.fillRect(x, -10, 13, 20);
      c.restore();
      break;
    case 'transmission-chamber':
      for (const y of [383, 525]) grating(c, [322, y, 525, 27], '#55666e');
      grating(c, [747, 402, 30, 120], '#55666e');
      break;
    case 'diagnostic-gallery':
      c.fillStyle = '#414f50';
      c.fillRect(65, 298, 245, 105);
      outlinedBay(c, [76, 311, 218, 79], '#778f90');
      grating(c, [80, 570, 245, 26], '#647a7a');
      break;
    case 'safety-interlock-station':
      for (const x of [56, 95, 134]) grating(c, [x, 435, 27, 91], '#776b50');
      outlinedBay(c, [54, 432, 117, 96], '#99805a');
      break;
    case 'containment-annulus':
      grating(c, [69, 397, 290, 32], '#536d70');
      grating(c, [70, 610, 293, 32], '#536d70');
      outlinedBay(c, [552, 375, 495, 290], '#70807a');
      break;
    case 'overload-floor':
      grating(c, [112, 355, 230, 63], '#6c5b45');
      grating(c, [116, 621, 235, 68], '#6c5b45');
      outlinedBay(c, [112, 355, 230, 63], '#a18759');
      outlinedBay(c, [116, 621, 235, 68], '#a18759');
      break;
  }
  for (const {x, z, width, depth} of sealedFloorServices(room)) {
    const w = width * 32, d = depth * 32;
    const left = x - w / 2, top = z - d / 2;
    c.fillStyle = '#66675c';
    c.fillRect(left, top, w, d);
    c.fillStyle = '#434944';
    c.fillRect(left + 2, top + 2, w - 4, d - 4);
    c.fillStyle = '#70756a';
    for (const dx of [7, w - 10]) c.fillRect(left + dx, z - 2, 4, 4);
  }
}

/** Low, baked reflectance preserves readable equipment outlines in the violet room. */
export function paintRoom41WorkZoneIllumination(c: CanvasRenderingContext2D, room: RoomTemplate): void {
  if (room.id !== 'infested-workshop') return;
  c.fillStyle = '#74654f';
  c.fillRect(39, 335, 338, 319);
  c.fillStyle = '#8d7954';
  c.fillRect(66, 365, 169, 31);
  c.fillRect(73, 593, 217, 41);
  c.strokeStyle = '#997a47';
  c.lineWidth = 5;
  c.setLineDash([20, 9]);
  c.strokeRect(62, 394, 218, 184);
  c.setLineDash([]);
}
