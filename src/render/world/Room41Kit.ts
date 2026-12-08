import {room41ContainmentAnnulus, room41ContainmentAnnulusTraffic, room41ContainmentAnnulusMark} from './Room41ContainmentAnnulus';
import {room41DiagnosticGallery, room41DiagnosticGalleryTraffic, room41DiagnosticGalleryMark} from './Room41DiagnosticGallery';
import {room41InfestedWorkshop, room41InfestedWorkshopTraffic, room41InfestedWorkshopMark} from './Room41InfestedWorkshop';
import {room41OverloadFloor, room41OverloadFloorTraffic, room41OverloadFloorMark} from './Room41OverloadFloor';
import {room41RelayRacks, room41RelayRacksTraffic, room41RelayRacksMark} from './Room41RelayRacks';
import {room41SafetyInterlockStation, room41SafetyInterlockStationTraffic, room41SafetyInterlockStationMark} from './Room41SafetyInterlockStation';
import {room41ServiceShaftLanding, room41ServiceShaftLandingTraffic, room41ServiceShaftLandingMark} from './Room41ServiceShaftLanding';
import {room41TransmissionChamber, room41TransmissionChamberTraffic, room41TransmissionChamberMark} from './Room41TransmissionChamber';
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

// Re-skin only the furnishing boxes represented by a new native-footprint asset.
const replacedFurnishings: Readonly<Partial<Record<string, readonly (readonly [number, number])[]>>> = {
  'infested-workshop': [[22.75, 340], [11.55, 500], [416, 179.55]],
  'diagnostic-gallery': [[217.6, 260], [17.6, 400]],
  'safety-interlock-station': [[19.55, 384], [19.55, 480], [14.11, 576]],
  'containment-annulus': [[19.55, 392], [19.55, 520], [14.11, 616]],
  'overload-floor': [[54.11, 424], [59.55, 520], [51.55, 648]],
};

export function room41ReplacesFurnishing(room: RoomTemplate, x: number, z: number): boolean {
  return replacedFurnishings[room.id]?.some(([px, pz]) =>
    Math.abs(x - px) < 1 && Math.abs(z - pz) < 1) ?? false;
}

export function addRoom41Kit(room: RoomTemplate, instances: OriginalKitInstance[]): void {
  const kit = kits[room.id];
  if (!kit) return;
  const replace = instances.findIndex(instance => instance.asset === 'relay-monolith-spine');
  if (replace !== -1) instances.splice(replace, 1);
  for (let i = instances.length - 1; i >= 0; i--) {
    const instance = instances[i];
    const asset = instance.asset;
    const isLatheShell = room.id === 'infested-workshop'
      && asset === 'brood-consumed-shell'
      && Math.abs(instance.matrix.elements[12] * 32 - 650) < 20;
    if ((room.id === 'infested-workshop' && (asset === 'swallowed-workbay' || asset === 'engulfed-milling-machine' || asset === 'engulfed-repair-bench' || isLatheShell)) ||
        (room.id === 'transmission-chamber' && asset === 'uplink-tracking-dish')) {
      instances.splice(i, 1);
    }
  }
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

export const room41Marks: Readonly<Partial<Record<string, readonly [number, number, string, boolean]>>> = {
  'relay-racks': room41RelayRacksMark,
  'transmission-chamber': room41TransmissionChamberMark,
  'diagnostic-gallery': room41DiagnosticGalleryMark,
  'safety-interlock-station': room41SafetyInterlockStationMark,
  'service-shaft-landing': room41ServiceShaftLandingMark,
  'infested-workshop': room41InfestedWorkshopMark,
  'containment-annulus': room41ContainmentAnnulusMark,
  'overload-floor': room41OverloadFloorMark,
};
