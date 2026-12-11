import type {ServiceId} from '../../game/roguelike/economy';
import {studioImage} from '../studioArt';
import '../styles/requisition.css';

type StudioService = Exclude<ServiceId, 'route-ammo' | 'rig-return' | 'final-fitting'>;

/** Route ammunition shares the ammo crate render; a rig return reads as an upgrade bench. */
function studioSubject(service: ServiceId): StudioService {
  if (service === 'route-ammo') return 'ammo';
  if (service === 'rig-return' || service === 'final-fitting') return 'upgrade';
  return service;
}

/** Cel-shaded studio renders (public/assets/ui/studio/service-*.webp) replace the flat vector kits. */
export function serviceArt(service: ServiceId): string {
  return studioImage(`service-${studioSubject(service)}`, 'service-illustration', 560, 238);
}
