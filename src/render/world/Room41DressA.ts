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
