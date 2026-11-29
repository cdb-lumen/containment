import type {RigId} from '../../game/abilities/contract';

export const RIG_FANTASIES: Readonly<Record<RigId, string>> = {
  breacher: 'BECOME THE BREACH.',
  cryo: 'STILL. SHATTER. SURVIVE.',
  pyro: 'LEAVE NOTHING STANDING.',
  arc: 'COMMAND THE CURRENT.',
};

const equipment: Readonly<Record<RigId, string>> = {
  breacher: 'Gold impact shoulder, forearm shield and twin hydraulic cylinders',
  cryo: 'Ice-blue shoulder fins, twin coolant vessels and a wrist hose',
  pyro: 'Orange heat shield, transverse fuel drum and twin exhaust stacks',
  arc: 'Violet capacitor mast, stacked insulators and a discharge cable',
};
const base = `${import.meta.env.BASE_URL}assets/ui/studio/`;

/** Portraits use the live marine model and the selected rig's paint. */
export function marinePortrait(rig: RigId, className = ''): string {
  return `<picture class="marine-portrait ${className}"><img src="${base}portrait-${rig}.png" width="640" height="640" alt="${rig} marine. ${equipment[rig]}." loading="lazy" decoding="async"></picture>`;
}

/** Large selected-rig portrait; the four renders share the same three-quarter camera. */
export function rigPortrait(rig: RigId): string {
  return `<figure class="rig-portrait" data-portrait="${rig}">${marinePortrait(rig,'rig-portrait-image')}<figcaption><span>SALVAGE SUIT / ${rig.toUpperCase()}</span><span>LINK ESTABLISHED</span></figcaption></figure>`;
}
