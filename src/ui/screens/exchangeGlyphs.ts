import type {EnemyId} from '../../game/enemies/types';

/**
 * Top-down replay silhouettes. Every glyph faces +x in local space so the
 * caller's rotation is the attack heading; the forward chevron marks the threat.
 */
type Silhouette = {
  color: string;
  /** Filled carapace pieces, drawn back to front. */
  body: string[];
  /** Stroked limbs in the family colour (legs, tails). */
  limbs?: string;
  /** Dark armour seams and plate edges. */
  plates: string;
  /** Darkened detail fills (vents, pods, eye clusters). */
  detail?: string;
};

const enemies: Record<EnemyId, Silhouette> = {
  crawler: {
    color: '#9dbf74',
    body: [
      'M6-5C12-12 19-12 22-6L16-7.2C13.4-6.4 11.2-4.6 9.6-3Z',
      'M6 5C12 12 19 12 22 6L16 7.2C13.4 6.4 11.2 4.6 9.6 3Z',
      'M11 0C11-5 5-8.4-3-8.4C-10.4-8.4-15-4.6-15 0S-10.4 8.4-3 8.4C5 8.4 11 5 11 0Z',
    ],
    limbs: 'M0-8-4-14M-6-8-11-13M-11-6-17-9M0 8-4 14M-6 8-11 13M-11 6-17 9',
    plates: 'M-11-3.4C-6-5 0-5 5-3.4M-11 3.4C-6 5 0 5 5 3.4M5-3.4C8-1.6 8 1.6 5 3.4',
    detail: 'M7.4-1.6a1.2 1.2 0 1 0 0.1 0M7.4 1.6a1.2 1.2 0 1 0 0.1 0',
  },
  stalker: {
    color: '#af91cb',
    body: [
      'M5-3.4-8-17-4.4-16 9-4Z',
      'M5 3.4-8 17-4.4 16 9 4Z',
      'M20 0 9-4.6-4-4-17-1.6-22 0-17 1.6-4 4 9 4.6Z',
    ],
    limbs: 'M-17 0-25-3',
    plates: 'M9-4.6 12 0 9 4.6M-4-4-1 0-4 4M-12-2.4-12 2.4',
    detail: 'M14.6-1.4 17 0 14.6 1.4Z',
  },
  brute: {
    color: '#98bb8d',
    body: [
      'M8-8 20-15 17-9 12-3.6Z',
      'M8 8 20 15 17 9 12 3.6Z',
      'M14 0C14-10 6-16-4-16C-13-16-19-9-19 0S-13 16-4 16C6 16 14 10 14 0Z',
    ],
    plates: 'M-12-14C-7-7-7 7-12 14M-2-15.6C3-9 3 9-2 15.6M6-11C10-6 10 6 6 11M-18-4H-8M-18 4H-8',
    detail: 'M9.6-2.2a1.5 1.5 0 1 0 0.1 0M9.6 2.2a1.5 1.5 0 1 0 0.1 0',
  },
  spitter: {
    color: '#b4c76e',
    body: [
      'M9-3.4H19.6L21-2V2L19.6 3.4H9Z',
      'M12 0C12-7.4 6-11.6-2-11.6C-12-11.6-18-6.4-18 0S-12 11.6-2 11.6C6 11.6 12 7.4 12 0Z',
    ],
    plates: 'M-8-10.6C-4-4-4 4-8 10.6M2-11.4C5-6 5 6 2 11.4M9-3.4V3.4',
    detail: 'M-14-4.4a1.9 1.9 0 1 0 0.1 0M-14 4.4a1.9 1.9 0 1 0 0.1 0M-11.6 0a1.7 1.7 0 1 0 0.1 0M19.6-1.4H22V1.4H19.6Z',
  },
  carrier: {
    color: '#c99c82',
    body: [
      'M17 0 10-10-6-14-17-7-17 7-6 14 10 10Z',
    ],
    limbs: 'M8-10 14-15M8 10 14 15',
    plates: 'M10-10 13 0 10 10M-6-14-3 0-6 14M-17-7H-6M-17 7H-6M-3 0H13',
    detail: 'M-12-1.8a2.6 2.6 0 1 0 0.1 0M-9.6-8.4a2.2 2.2 0 1 0 0.1 0M-9.6 4.8a2.2 2.2 0 1 0 0.1 0M2-6.4a2 2 0 1 0 0.1 0M2 3.6a2 2 0 1 0 0.1 0',
  },
  queen: {
    color: '#d4a2ab',
    body: [
      'M12-7 22-14 19-5Z',
      'M12 7 22 14 19 5Z',
      'M4-10 7-19 11-9Z',
      'M4 10 7 19 11 9Z',
      'M21 0 11-10-6-13-20-7-24 0-20 7-6 13 11 10Z',
    ],
    plates: 'M11-10 15 0 11 10M-6-13-2 0-6 13M-20-7-15 0-20 7M-2 0H15',
    detail: 'M15.8-2.4 18.6 0 15.8 2.4Z',
  },
};

export function exchangeEnemy(family: EnemyId, x: number, y: number, angle: number, scale = 1): string {
  const {color, body, limbs, plates, detail} = enemies[family];
  return `<g class="exchange-glyph exchange-enemy" data-family="${family}" transform="translate(${x} ${y}) rotate(${angle*180/Math.PI}) scale(${scale})">
    ${limbs ? `<path class="exchange-limb" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" d="${limbs}"/>` : ''}
    ${body.map(d => `<path fill="${color}" d="${d}"/>`).join('')}
    <path class="exchange-plate" fill="none" stroke="#0a151a" stroke-width="1.1" stroke-opacity="0.55" stroke-linecap="round" d="${plates}"/>
    ${detail ? `<path class="exchange-detail" fill="#0a151a" fill-opacity="0.72" stroke="none" d="${detail}"/>` : ''}
    <path class="exchange-enemy-mark" fill="none" stroke="${color}" d="M25-5 30 0 25 5"/>
  </g>`;
}

export function exchangeMarine(x: number, y: number, angle: number, ghost = false, scale = 1): string {
  return `<g class="exchange-glyph exchange-marine${ghost?' exchange-ghost':''}" transform="translate(${x} ${y}) rotate(${angle*180/Math.PI}) scale(${scale})">
    <path class="exchange-cannon" d="M1 5.4H17.4L18.6 6.6V9.4L17.4 10.6H1Z"/>
    <path class="exchange-torso" d="M6-6C2-9.6-6-9.6-9.6-6.4L-11 0-9.6 6.4C-6 9.6 2 9.6 6 6L8.4 0Z"/>
    <path class="exchange-pauldron" d="M3-7.4C3-13.4-7.6-14.6-10.6-9.6C-9.4-7.6-5-6.6 3-7.4Z"/>
    <path class="exchange-pauldron" d="M3 7.4C3 13.4-7.6 14.6-10.6 9.6C-9.4 7.6-5 6.6 3 7.4Z"/>
    <circle class="exchange-helmet" cx="0.6" cy="0" r="4.8"/>
    <path class="exchange-ridge" fill="none" stroke-width="1.2" d="M-3.6 0H0.4"/>
    <path class="exchange-visor" d="M2.6-3.4A4.4 4.4 0 0 1 2.6 3.4"/>
  </g>`;
}
