import {room41ContainmentAnnulus, room41ContainmentAnnulusTraffic} from './Room41ContainmentAnnulus';
import {room41DiagnosticGallery, room41DiagnosticGalleryTraffic} from './Room41DiagnosticGallery';
import {room41InfestedWorkshop, room41InfestedWorkshopTraffic} from './Room41InfestedWorkshop';
import {room41OverloadFloor, room41OverloadFloorTraffic} from './Room41OverloadFloor';
import {room41RelayRacks, room41RelayRacksTraffic} from './Room41RelayRacks';
import {room41SafetyInterlockStation, room41SafetyInterlockStationTraffic} from './Room41SafetyInterlockStation';
import {room41ServiceShaftLanding, room41ServiceShaftLandingTraffic} from './Room41ServiceShaftLanding';
import {room41TransmissionChamber, room41TransmissionChamberTraffic} from './Room41TransmissionChamber';
import type {RoomTemplate} from '../../game/roguelike/types';
import type {OriginalKitInstance} from './OriginalShipKitAssets';

const kits: Readonly<Partial<Record<string, () => OriginalKitInstance[]>>> = {
  'containment-annulus': room41ContainmentAnnulus,
  'diagnostic-gallery': room41DiagnosticGallery,
  'infested-workshop': room41InfestedWorkshop,
  'overload-floor': room41OverloadFloor,
  'relay-racks': room41RelayRacks,
  'safety-interlock-station': room41SafetyInterlockStation,
  'service-shaft-landing': room41ServiceShaftLanding,
  'transmission-chamber': room41TransmissionChamber,
};

export function addRoom41Kit(room: RoomTemplate, instances: OriginalKitInstance[]): void {
  const kit = kits[room.id];
  if (!kit) return;
  const replace = instances.findIndex(instance => instance.asset === 'relay-monolith-spine');
  if (replace !== -1) instances.splice(replace, 1);
  instances.push(...kit());
}

export const room41Traffic: Readonly<Partial<Record<string, readonly (readonly [number, number, number, number])[]>>> = {
  'relay-racks': room41RelayRacksTraffic,
  'transmission-chamber': room41TransmissionChamberTraffic,
  'diagnostic-gallery': room41DiagnosticGalleryTraffic,
  'safety-interlock-station': room41SafetyInterlockStationTraffic,
  'service-shaft-landing': room41ServiceShaftLandingTraffic,
  'infested-workshop': room41InfestedWorkshopTraffic,
  'containment-annulus': room41ContainmentAnnulusTraffic,
  'overload-floor': room41OverloadFloorTraffic,
};
