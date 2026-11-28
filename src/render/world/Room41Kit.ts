import {room41ContainmentAnnulus} from './Room41ContainmentAnnulus';
import {room41DiagnosticGallery} from './Room41DiagnosticGallery';
import {room41InfestedWorkshop} from './Room41InfestedWorkshop';
import {room41OverloadFloor} from './Room41OverloadFloor';
import {room41RelayRacks} from './Room41RelayRacks';
import {room41SafetyInterlockStation} from './Room41SafetyInterlockStation';
import {room41ServiceShaftLanding} from './Room41ServiceShaftLanding';
import {room41TransmissionChamber} from './Room41TransmissionChamber';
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
