import type {Group} from 'three';
import type {RoomTemplate} from '../../game/roguelike/types';
import {paintIncidentDeck} from './Inc13DeckPaint';
import {clipFightingDeck} from './FightingDeck';
import {Matrix4} from 'three';
import type {OriginalKitInstance} from './OriginalShipKitAssets';
import {awakeningBay} from './Room41AwakeningBay';
import {passengerVault} from './Room41PassengerVault';
import {residentialGallery} from './Room41ResidentialGallery';
import {communalAtrium} from './Room41CommunalAtrium';
import {crewCheckpoint} from './Room41CrewCheckpoint';
import {armory} from './Room41Armory';
import {freightHold} from './Room41FreightHold';
import {breachedLoadingBay} from './Room41BreachedLoadingBay';

export type Room41Dressing = Readonly<{
  id: 'awakening-bay' | 'passenger-vault' | 'residential-gallery' | 'communal-atrium'
    | 'crew-checkpoint' | 'armory' | 'freight-hold' | 'breached-loading-bay';
  machinery: readonly string[];
  retiredScanners?: readonly number[];
  incident?: Readonly<{trace: string; color: string; retire: readonly string[]}>;
  traffic: Readonly<{
    deck: string; edge: string; lanes: string; trim: string;
    label: string; labelAt: readonly [number, number]; panel?: number;
  }>;
}>;

const rooms = new Map<string, Room41Dressing>([
  awakeningBay, passengerVault, residentialGallery, communalAtrium, crewCheckpoint,
  armory, freightHold, breachedLoadingBay,
].map(room => [room.id, room]));

export function room41KitA(id: string): OriginalKitInstance[] {
  const room = rooms.get(id);
  if (!room) return [];
  return room.machinery.map(asset => ({
    pack: `p11-room41-${room.id}`, asset, matrix: new Matrix4(),
    purpose: 'Room 41 / ' + asset, cutaway: true, castShadow: false,
  }));
}


export function room41KeepInstanceA(id: string, instance: OriginalKitInstance): boolean {
  const room = rooms.get(id);
  if (room?.incident?.retire.includes(instance.asset)) return false;
  return instance.asset !== 'security-scanner-gate' ||
    !room?.retiredScanners?.some(x => Math.abs(x - instance.matrix.elements[12] * 32) < 2);
}

/** One clipped, flush texture combines the traffic path, rail edge and route marks. */
export function addRoom41DeckA(root: Group, template: RoomTemplate): void {
  const room = rooms.get(template.id);
  const traffic = room?.traffic;
  if (!traffic) return;
  const lanes = new Path2D(traffic.lanes);
  const trim = new Path2D(traffic.trim);
  const incident = room.incident;
  const hull = new Path2D();
  for (const ring of [template.boundary, ...template.voids ?? []]) {
    if (!ring?.length) continue;
    hull.moveTo(ring[0].x, ring[0].y);
    for (const p of ring.slice(1)) hull.lineTo(p.x, p.y);
    hull.closePath();
  }
  paintIncidentDeck(root, 'room40-room41-traffic', [0, 0, template.width, template.height], c => {
    c.save();
    clipFightingDeck(c, template);
    c.lineJoin = 'bevel';
    c.strokeStyle = '#262e31';
    c.lineWidth = 94;
    c.stroke(lanes);
    c.strokeStyle = traffic.deck;
    c.lineWidth = 84;
    c.stroke(lanes);
    c.setLineDash([traffic.panel ?? 51, 5]);
    c.lineWidth = 75;
    c.globalAlpha = .34;
    c.strokeStyle = traffic.edge;
    c.stroke(lanes);
    c.globalAlpha = 1;
    c.setLineDash([]);
    c.strokeStyle = traffic.edge;
    c.lineWidth = 4;
    c.stroke(trim);
    c.lineWidth = 10;
    c.stroke(hull);
    if (incident) {
      const trail = new Path2D(incident.trace);
      c.strokeStyle = '#353638';
      c.lineWidth = 20;
      c.stroke(trail);
      c.strokeStyle = incident.color;
      c.lineWidth = template.id === 'armory' ? 8 : 5;
      c.setLineDash(template.id === 'armory' ? [7, 9] : []);
      c.stroke(trail);
      c.setLineDash([]);
    }
    c.font = 'bold 16px monospace';
    c.fillStyle = traffic.edge;
    c.fillText(traffic.label, ...traffic.labelAt);
    c.restore();
  }, .0215, c => {
    c.save();
    clipFightingDeck(c, template);
    c.lineJoin = 'bevel';
    c.strokeStyle = traffic.deck;
    c.lineWidth = 82;
    c.stroke(lanes);
    c.setLineDash([traffic.panel ?? 51, 5]);
    c.strokeStyle = traffic.edge;
    c.globalAlpha = .16;
    c.lineWidth = 70;
    c.stroke(lanes);
    c.globalAlpha = 1;
    c.setLineDash([]);
    c.strokeStyle = traffic.edge;
    c.lineWidth = 4;
    c.stroke(trim);
    c.lineWidth = 8;
    c.stroke(hull);
    c.restore();
  });
}
