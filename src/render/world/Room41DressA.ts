import type {Group} from 'three';
import type {RoomTemplate} from '../../game/roguelike/types';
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
    purpose: 'Room 41 / ' + asset, cutaway: true, castShadow: true,
  }));
}

export function room41KeepInstanceA(id: string, instance: OriginalKitInstance): boolean {
  const room = rooms.get(id);
  if (room?.incident?.retire.includes(instance.asset)) return false;
  return instance.asset !== 'security-scanner-gate' ||
    !room?.retiredScanners?.some(x => Math.abs(x - instance.matrix.elements[12] * 32) < 2);
}

/** 2D canvas floor traffic overlays are retired so the PBR tiled deck reads cleanly. */
export function addRoom41DeckA(_root: Group, _template: RoomTemplate): void {
  // Intentionally clean no-op: keep export intact for callers while preserving E10 PBR decking.
}
