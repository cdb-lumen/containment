import {AUGMENT_BOONS, conflictingAugment, type AugmentId} from '../../game/abilities/augmentCatalog';
import type {AbilityDefinition, AbilityId, RigId} from '../../game/abilities/contract';
import {MUTATION_CATALOG, type BoonFamily} from '../../game/roguelike/mutationCatalog';
import {escapeHtml} from './initialTemplates';

/* ------------------------------------------------------------------------- *
 * Deep-Space Tactical Blueprint vocabulary (viewBox 0 0 200 84).
 * Every glyph faces +x in local space; scenes rotate them toward the action.
 * Presentation attributes are fallbacks only: stylesheet classes win.
 * ------------------------------------------------------------------------- */

const ICE = '#cdefff';
const FLAME = '#ff8a3d';
const FLAME_CORE = '#ffd47e';
const TOXIN = '#a6e86c';
const HEALTH = '#8fe3a6';
const ARMOR = '#9ccbe6';

/** Armoured operator seen from above: pauldrons, helmet ridge, visor and a forward barrel. */
const marine = (x = 38, y = 42, angle = 0, ghost = false) => `<g class="vignette-marine${ghost ? ' vignette-ghost' : ''}" fill="#e8fbff" stroke="#e8fbff" transform="translate(${x} ${y}) rotate(${angle}) scale(1.3)">`
  + '<path stroke="#06121a" stroke-width=".7" d="M2.6 1.1H14.2L15 1.9 14.2 2.7H2.6Z"/>'
  + '<path stroke="#06121a" stroke-width=".7" d="M3.4-3.6C1.4-5.6-3.8-5.8-5.8-3.8L-6.8 0-5.8 3.8C-3.8 5.8 1.4 5.6 3.4 3.6L4.6 0Z"/>'
  + '<path stroke="#06121a" stroke-width=".7" d="M1.8-4.4C1.8-8.2-4.6-8.8-6.4-5.8-5.6-4.6-3-4 1.8-4.4Z"/>'
  + '<path stroke="#06121a" stroke-width=".7" d="M1.8 4.4C1.8 8.2-4.6 8.8-6.4 5.8-5.6 4.6-3 4 1.8 4.4Z"/>'
  + '<circle stroke="#06121a" stroke-width=".7" cx=".4" cy="0" r="2.9"/>'
  + '<path fill="none" stroke="#06121a" stroke-width=".8" d="M-2.2 0H.2"/>'
  + '<path class="vignette-visor" fill="none" stroke="#5fe0f2" stroke-width="1.1" d="M1.7-2A2.6 2.6 0 0 1 1.7 2"/>'
  + '</g>';

/** Crimson claw-diamond hostile; `face` is the heading in degrees (default toward the left). */
const enemy = (x: number, y: number, face = 180) => `<g transform="translate(${x} ${y}) rotate(${face})"><g transform="scale(1.2)"><path class="vignette-enemy" fill="#ff6f57" stroke="#2a0b07" stroke-width=".7" d="M1.6-3.4 8-6.2 5.4-1.6 6 0 5.4 1.6 8 6.2 1.6 3.4 0 4.6-6.2 0 0-4.6Z"/><path fill="#2a0b07" stroke="none" d="M-3.2 0 0-1.8 2.2 0 0 1.8Z"/></g></g>`;
const enemies = (...points: ([number, number] | [number, number, number])[]) => points.map(([x, y, face]) => enemy(x, y, face)).join('');
/** A defeated hostile: dimmed glyph with a strike mark. */
const fallen = (x: number, y: number) => `<g class="vignette-ghost">${enemy(x, y)}</g><path class="vignette-hostile" stroke="#ff6f57" stroke-width="1.4" d="M${x-5} ${y-5}l10 10m0-10-10 10"/>`;

/** Faceted ice casing drawn over a hostile. */
const frozen = (x: number, y: number, r = 8.5) => {
  const h = r * .58;
  return `<path class="vignette-freeze" stroke="${ICE}" stroke-width="1.2" fill="rgba(205,239,255,.16)" d="M${x} ${y-r}L${x+r*.86} ${y-h*.86}V${y+h*.86}L${x} ${y+r}L${x-r*.86} ${y+h*.86}V${y-h*.86}Z"/><path class="vignette-freeze" stroke="${ICE}" stroke-width=".6" opacity=".7" d="M${x} ${y-r}V${y-2}M${x+r*.86} ${y+h*.86}L${x+2} ${y+1}M${x-r*.86} ${y+h*.86}L${x-2} ${y+1}"/>`;
};
/** Small loose ice shard (fragment or chill marker). */
const shard = (x: number, y: number, s = 2.4) => `<path class="vignette-freeze" stroke="${ICE}" stroke-width=".8" fill="rgba(205,239,255,.5)" d="M${x} ${y-s*1.4}L${x+s*.7} ${y}L${x} ${y+s*1.4}L${x-s*.7} ${y}Z"/>`;
/** Chill stack pips under a target. */
const chillPips = (x: number, y: number, n: number, of = 3) => Array.from({length: of}, (_, i) => `<rect class="vignette-freeze" x="${x - of*2.6 + i*5.2}" y="${y}" width="3.8" height="2.4" rx=".6" stroke="${ICE}" stroke-width=".6" fill="${i < n ? ICE : 'none'}"/>`).join('');

/** Dual-tone flame tongue anchored at its base. */
const flame = (x: number, y: number, s = 1) => `<g class="vignette-flame" transform="translate(${x} ${y}) scale(${s})" stroke="none"><path fill="${FLAME}" d="M0 6.5C-4.6 5.6-6 1.6-3.6-3.2L-2.2-.6C-1.6-4.2.2-6.8 1.4-9.4 2.4-5.6 6.2-2.6 5.2 2.2 4.6 5 2.6 6.5 0 6.5Z"/><path class="vignette-flame-core" fill="${FLAME_CORE}" d="M.2 5.2C-1.8 4.8-2.4 2.6-1.2.2L-.2 1.6C.2-.6 1-2 1.6-3.4 2.6-1.4 3.6.6 3 2.8 2.6 4.4 1.6 5.2.2 5.2Z"/></g>`;
/** Toxin droplet. */
const toxin = (x: number, y: number) => `<path class="vignette-toxin" stroke="none" fill="${TOXIN}" d="M${x} ${y-4.4}C${x+1.4} ${y-2} ${x+3} ${y-.4} ${x+3} ${y+1.4}A3 3 0 0 1 ${x-3} ${y+1.4}C${x-3} ${y-.4} ${x-1.4} ${y-2} ${x} ${y-4.4}Z"/>`;

/** Straight vector with a solid head; tail at (x, y), pointing along `angle`. */
const arrow = (x: number, y: number, angle = 0, length = 18) => `<g class="vignette-arrow" transform="translate(${x} ${y}) rotate(${angle})"><path d="M0 0H${length-4}"/><path fill="currentColor" stroke="none" d="M${length-5.6}-3.4 ${length} 0 ${length-5.6} 3.4Z"/></g>`;
/** Hostile vector (incoming fire, enemy threat). */
const hostileArrow = (x: number, y: number, angle = 180, length = 18) => `<g class="vignette-hostile" stroke="#ff6f57" transform="translate(${x} ${y}) rotate(${angle})"><path stroke-dasharray="3 2.4" d="M0 0H${length-4}"/><path fill="#ff6f57" stroke="none" d="M${length-5}-3 ${length} 0 ${length-5} 3Z"/></g>`;
/** Muzzle tracer with a hot head. */
const tracer = (x1: number, y1: number, x2: number, y2: number, width = 1.6) => `<path class="vignette-tracer" stroke-width="${width}" d="M${x1} ${y1}L${x2} ${y2}"/><circle fill="currentColor" stroke="none" cx="${x2}" cy="${y2}" r="${width*.9}"/>`;
/** Impact flash: an eight-point spark. */
const impact = (x: number, y: number, r = 6) => `<path class="vignette-impact" stroke-width="1.2" d="M${x-r} ${y}h${r*.55}m${r*.9} 0h${r*.55}M${x} ${y-r}v${r*.55}m0 ${r*.9}v${r*.55}M${x-r*.7} ${y-r*.7}l${r*.36} ${r*.36}m${r*.68} ${r*.68}l${r*.36} ${r*.36}M${x+r*.7} ${y-r*.7}l-${r*.36} ${r*.36}m-${r*.68} ${r*.68}l-${r*.36} ${r*.36}"/>`;
/** Radial burst ring. */
const burst = (x: number, y: number, r: number) => `<circle class="shape-fill" stroke-width=".8" stroke-opacity=".5" cx="${x}" cy="${y}" r="${r}"/><circle cx="${x}" cy="${y}" r="${r}" stroke-dasharray="2.4 2.6"/>${impact(x, y, r*.45)}`;
/** Jagged arc discharge between two points. */
const bolt = (x1: number, y1: number, x2: number, y2: number, jitter = 3.2) => {
  const dx = x2-x1, dy = y2-y1, len = Math.hypot(dx, dy) || 1, nx = -dy/len, ny = dx/len;
  const p = (t: number, o: number) => `${(x1+dx*t+nx*o).toFixed(1)} ${(y1+dy*t+ny*o).toFixed(1)}`;
  return `<path class="vignette-arc" stroke-width="1.4" d="M${x1} ${y1}L${p(.28, jitter)}L${p(.45, -jitter*.8)}L${p(.7, jitter*.9)}L${x2} ${y2}"/>`;
};
/** Tesla pylon: diamond capacitor on a tripod. */
const pylonAt = (x: number, y: number) => `<g class="vignette-pylon" transform="translate(${x} ${y})"><path fill="currentColor" fill-opacity=".35" stroke="none" d="M0-11 6.6-2 0 7-6.6-2Z"/><path d="M0-11 6.6-2 0 7-6.6-2ZM-6.6-2H6.6M0 7V14M-6 16 0 13 6 16"/><circle cx="0" cy="-2" r="1.6" fill="currentColor" stroke="none"/></g>`;
/** Faceted ice-wall block, left edge at x, centred on y. */
const iceWall = (x: number, y: number, w = 48) => `<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M${x} ${y+5}L${x+6} ${y-6}L${x+w*.3} ${y-2}L${x+w*.45} ${y-8}L${x+w*.68} ${y-3}L${x+w*.82} ${y-7}L${x+w} ${y+1}V${y+7}H${x}Z"/><path stroke-width="1.1" d="M${x} ${y+5}L${x+6} ${y-6}L${x+w*.3} ${y-2}L${x+w*.45} ${y-8}L${x+w*.68} ${y-3}L${x+w*.82} ${y-7}L${x+w} ${y+1}V${y+7}H${x}ZM${x+6} ${y-6}L${x+w*.22} ${y+7}M${x+w*.45} ${y-8}L${x+w*.5} ${y+7}M${x+w*.82} ${y-7}L${x+w*.76} ${y+7}"/>`;
/** Hard cover line: a plated barricade segment. */
const wall = (x1: number, y1: number, x2: number, y2: number, ghost = false) => `<path class="vignette-wall${ghost ? ' vignette-ghost' : ''}" d="M${x1} ${y1}L${x2} ${y2}"/>`;
/** Small medical cross (health). */
const medCross = (x: number, y: number, s = 1) => `<path class="vignette-health" fill="${HEALTH}" stroke="#06121a" stroke-width=".6" transform="translate(${x} ${y}) scale(${s})" d="M-1.8-5.4H1.8V-1.8H5.4V1.8H1.8V5.4H-1.8V1.8H-5.4V-1.8H-1.8Z"/>`;
/** Armour plate (shield chevron). */
const armorPlate = (x: number, y: number, s = 1) => `<g class="vignette-armor" transform="translate(${x} ${y}) scale(${s})"><path fill="rgba(156,203,230,.22)" stroke="${ARMOR}" stroke-width="1.1" d="M0-7 6-4.6V.6C6 4 3.4 6.2 0 7.4-3.4 6.2-6 4-6 .6V-4.6Z"/><path fill="none" stroke="${ARMOR}" stroke-width=".8" d="M-3-1.4 0 1.4 3-1.4"/></g>`;
/** Magazine with stacked rounds; `spent` rounds draw hollow. */
const magazine = (x: number, y: number, rounds = 4, spent = 0, hot = -1) => `<g class="vignette-magazine" transform="translate(${x} ${y})"><path d="M-5-12H5V12H-5Z"/>${Array.from({length: rounds}, (_, i) => `<rect x="-3.2" y="${-10 + i*5.4}" width="6.4" height="3.6" rx="1" stroke-width=".7" fill="${i === hot ? FLAME_CORE : i < spent ? 'none' : 'currentColor'}" stroke="${i === hot ? FLAME : 'currentColor'}"/>`).join('')}</g>`;
/** Circular reload/cycle arrow. */
const cycle = (x: number, y: number, r = 7) => `<g class="vignette-cycle" transform="translate(${x} ${y})"><path d="M${r} 0A${r} ${r} 0 1 1 ${r*.5} ${-r*.87}"/><path fill="currentColor" stroke="none" d="M${r*.5-3.4} ${-r*.87-3}L${r*.5+2} ${-r*.87}L${r*.5-2} ${-r*.87+3.6}Z"/></g>`;
/** Hit counter: n cells, the `mark`-th one emphasised. */
const counter = (x: number, y: number, n: number, mark = n) => Array.from({length: n}, (_, i) => `<rect x="${x + i*8}" y="${y}" width="6" height="6" rx="1.4" stroke-width=".9" ${i+1 === mark ? 'fill="currentColor"' : i+1 < mark ? 'fill="color-mix(in srgb, currentColor 30%, transparent)"' : ''}/>`).join('');
/** Cooldown dial with a lit sector. */
const dial = (x: number, y: number, r: number, fraction: number) => {
  const a = -Math.PI/2 + fraction*Math.PI*2;
  const ex = (x + Math.cos(a)*r).toFixed(1), ey = (y + Math.sin(a)*r).toFixed(1);
  return `<circle cx="${x}" cy="${y}" r="${r}"/><path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M${x} ${y}V${y-r}A${r} ${r} 0 ${fraction > .5 ? 1 : 0} 1 ${ex} ${ey}Z"/><path d="M${x} ${y}V${y-r+2}"/>`;
};
/** Small grenade. */
const grenadeAt = (x: number, y: number) => `<g transform="translate(${x} ${y})"><circle class="shape-fill" stroke-width=".8" stroke-opacity=".5" r="5"/><circle r="5"/><path d="M-2-5V-7.4H2.6V-4.6M2.6-7.4 5.4-6M-5 0H5"/></g>`;
/** Weapon silhouette (side profile) for swap and crossfire stories. */
const rifle = (x: number, y: number) => `<path class="vignette-weapon" stroke-width="1.2" transform="translate(${x} ${y})" d="M-10-2H8V1H-2L-4 5H-7L-6 1H-10ZM8-1H13"/>`;
const shotgun = (x: number, y: number) => `<path class="vignette-weapon" stroke-width="1.2" transform="translate(${x} ${y})" d="M-11-2.4H9V.6H-1L-4 5H-7L-6 .6H-11ZM9-2.4H14M9 .6H14"/>`;
/** Health bar over a hostile. */
const healthBar = (x: number, y: number, fraction: number) => `<rect x="${x-8}" y="${y}" width="16" height="3" rx="1" stroke-width=".7"/><rect x="${x-8}" y="${y}" width="${(16*fraction).toFixed(1)}" height="3" rx="1" fill="#ff6f57" stroke="none"/>`;
const label = (x: number, y: number, text: string, anchor = 'middle') => `<text class="vignette-label" x="${x}" y="${y}" text-anchor="${anchor}" font-size="8.5" font-weight="600" fill="currentColor" stroke="none">${escapeHtml(text)}</text>`;
/** Numbered chain marker. */
const chainNo = (x: number, y: number, n: number) => `<circle class="vignette-badge-bg" cx="${x}" cy="${y}" r="5.2" fill="#0a1a24" stroke-width=".8"/><text class="vignette-badge" x="${x}" y="${y+3.2}" text-anchor="middle" font-size="8.5" font-weight="700" fill="currentColor" stroke="none">${n}</text>`;

/** Corner chip naming the upgrade. */
function badge(text: string, kind: 'upgrade' | 'transform' = 'upgrade'): string {
  const width = Math.round(text.length * 6.1 + 12);
  const x = 194 - width;
  return `<g class="vignette-chip" data-kind="${kind}"><rect class="vignette-badge-bg" x="${x}" y="6" width="${width}" height="13" rx="${kind === 'transform' ? 6.5 : 3}" fill="#0a1a24" fill-opacity=".92" stroke="currentColor" stroke-width=".8"/><text class="vignette-badge" x="${x + width/2}" y="15.4" text-anchor="middle" font-size="9" font-weight="700" letter-spacing=".4" fill="currentColor" stroke="none">${escapeHtml(text)}</text></g>`;
}

/* ------------------------------------------------------------------------- *
 * Frame
 * ------------------------------------------------------------------------- */

type Vignette = {label: string; drawing: string};

const FRAME = '<rect class="vignette-plate" x="2" y="2" width="196" height="80" rx="5" fill="rgba(5,13,19,.55)" stroke="rgba(159,232,255,.16)" stroke-width=".8"/>'
  + '<path class="vignette-datum" stroke="rgba(159,232,255,.22)" stroke-width=".6" d="M25 2.5v2.5M50 2.5v3.6M75 2.5v2.5M100 2.5v4.6M125 2.5v2.5M150 2.5v3.6M175 2.5v2.5M25 81.5v-2.5M50 81.5v-3.6M75 81.5v-2.5M100 81.5v-4.6M125 81.5v-2.5M150 81.5v-3.6M175 81.5v-2.5M2.5 22h2.5M2.5 42h4.6M2.5 62h2.5M197.5 22h-2.5M197.5 42h-4.6M197.5 62h-2.5M97 42h6M100 39v6"/>'
  + '<path class="vignette-corners" stroke="rgba(159,232,255,.55)" stroke-width="1.1" d="M3 13V3H13M187 3H197V13M197 71V81H187M13 81H3V71"/>';

/** Boon card art sits on a slightly inset stage so the corner chip never covers the action. */
const stage = (drawing: string) => `<g class="vignette-stage" transform="translate(12 10) scale(.88)">${drawing}</g>`;

function renderVignette(scene: Vignette, data = ''): string {
  // Callers may pass an extra class; fold it into the root class list instead of duplicating the attribute.
  const extra = /class="([^"]*)"/.exec(data);
  const attributes = extra ? data.replace(extra[0], '').trim() : data;
  const classes = `ability-shape ability-vignette${extra ? ` ${extra[1]}` : ''}`;
  return `<svg class="${classes}" ${attributes} viewBox="0 0 200 84" role="img" aria-label="${escapeHtml(scene.label)}"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${FRAME}${scene.drawing}</g></svg>`;
}

/* ------------------------------------------------------------------------- *
 * Ability scenes
 * ------------------------------------------------------------------------- */

const novaTargets = `${enemies([80,28,-30],[122,54,150],[88,62,30])}${frozen(80,28)}${frozen(122,54)}${frozen(88,62)}`;
const slamCore = (cx: number) => `<circle class="shape-fill" stroke-width=".8" stroke-opacity=".5" cx="${cx}" cy="42" r="24"/><circle cx="${cx}" cy="42" r="24" stroke-width="1.1"/><path stroke-width="1" d="M${cx+7} 42h7l3-3M${cx-7} 42h-6l-3 3M${cx} 35v-6l-3-3M${cx} 49v6l3 3"/>`;
const bulwarkWall = (x: number, ghost = false) => `${wall(x, 14, x, 70, ghost)}<path class="vignette-plating${ghost ? ' vignette-ghost' : ''}" stroke-width=".8" d="M${x-5} 22h10M${x-5} 36h10M${x-5} 48h10M${x-5} 62h10"/>`;
const pool = (cx: number, cy: number, rx: number, ry: number) => `<ellipse class="shape-fill" stroke-width=".8" stroke-opacity=".5" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" stroke-dasharray="3 2.6" stroke-width="1"/>`;
const chain4 = `${bolt(36,48,62,30)}${bolt(70,30,96,52)}${bolt(108,52,134,28)}${bolt(146,28,168,50)}`;
const overloadTargets = enemies([66,28],[102,54],[140,26],[172,52]);
const overloadNumbers = `${chainNo(66,15,1)}${chainNo(102,70,2)}${chainNo(140,13,3)}${chainNo(172,69,4)}`;

const scenes: Readonly<Record<AbilityId, Vignette>> = {
  evade: {label: 'Dash clear of danger', drawing:
    `<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M38 35H118L124 42 118 49H38Z"/><path stroke-width=".9" stroke-dasharray="6 4" d="M44 38H108M50 46H112"/>${marine(34,42,0,true)}${marine(130)}${arrow(146,42,0,18)}`},
  ram: {label: 'Dash through the swarm; shove enemies sideways', drawing:
    `<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M38 35H118L124 42 118 49H38Z"/><path stroke-width=".9" stroke-dasharray="6 4" d="M44 38H108M50 46H112"/>${marine(34,42,0,true)}${enemies([84,25,-90],[94,59,90])}${arrow(84,19,-90,11)}${arrow(94,65,90,11)}${marine(130)}${arrow(146,42,0,18)}`},
  'seismic-slam': {label: 'Launch nearby enemies outward into walls', drawing:
    `${slamCore(98)}<circle cx="98" cy="42" r="31" stroke-dasharray="2 4" stroke-width=".9"/>${marine(98,42,-90)}${enemies([72,27,30],[128,30,150],[80,60,-30])}${arrow(66,23,215,12)}${arrow(135,27,-20,16)}${arrow(74,64,135,11)}${wall(162,14,162,70)}${impact(156,23,5)}`},
  bulwark: {label: 'Block the swarm and hostile shots; fire through the barricade', drawing:
    `${marine(40)}${bulwarkWall(92)}${enemies([142,24],[150,58])}${hostileArrow(132,24,180,34)}${hostileArrow(140,58,180,42)}${impact(98,24,4)}${impact(98,58,4)}${arrow(56,42,0,76)}`},
  railbreaker: {label: 'Pierce the line; hurl targets sideways into walls', drawing:
    `${wall(70,10,154,10)}${wall(108,74,180,74)}<path stroke-width="5" stroke-opacity=".3" d="M46 42H176"/><path stroke-width="1.8" d="M46 42H172"/>${arrow(168,42,0,14)}${marine(32)}${enemies([88,40],[124,44],[158,42])}${arrow(88,33,-90,15)}${arrow(124,51,90,15)}${arrow(158,35,-90,17)}`},
  'frost-trail': {label: 'Dash away; leave a frost lane that chills pursuers', drawing:
    `<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M36 33H132V51H36Z"/><path stroke-width=".8" stroke-dasharray="3 5" d="M42 42H126"/>${shard(50,37)}${shard(78,47)}${shard(112,37)}${marine(34,42,0,true)}${enemies([64,36],[98,50])}${frozen(64,36)}${frozen(98,50)}${marine(140)}${arrow(154,42,0,18)}`},
  'cryo-nova': {label: 'Instant cold pulse; freeze enemies already chilled', drawing:
    `<circle class="shape-fill" stroke-width=".8" stroke-opacity=".5" cx="100" cy="42" r="27"/><circle cx="100" cy="42" r="27" stroke-width="1.2"/><circle cx="100" cy="42" r="32" stroke-dasharray="1.6 4" stroke-width=".9"/><path stroke-width="1.1" d="M100 7v6M100 71v6M65 42h6M129 42h6"/>${marine(100,42,-90)}${novaTargets}`},
  glacier: {label: 'Place an ice wall; its fragments chill enemies when it breaks', drawing:
    `${marine(38,58,-12)}<path stroke-width=".9" stroke-dasharray="3 3" d="M54 55 88 47"/>${iceWall(90,42,48)}${shard(146,34)}${shard(154,46)}<path stroke-width=".9" d="M140 38 160 28M142 46 164 44"/>${enemies([166,24,200],[174,44])}${frozen(166,24,7.5)}`},
  whiteout: {label: 'A moving blizzard; repeated freezes and shattering kills', drawing:
    `<ellipse class="shape-fill" stroke-width=".8" stroke-opacity=".5" cx="100" cy="42" rx="54" ry="28"/><path stroke-width="1.1" d="M60 32Q98 4 138 30"/><path fill="currentColor" stroke="none" d="M134 24 140 32 131 33Z"/><path stroke-width="1.1" d="M140 52Q102 80 62 54"/><path fill="currentColor" stroke="none" d="M66 60 60 52 69 51Z"/>${marine(100)}${enemies([74,34],[128,52])}${frozen(74,34)}${shard(122,46)}${shard(134,46)}${shard(128,58)}${shard(122,58)}${arrow(160,42,0,20)}`},
  afterburn: {label: 'Dash forward; ignite enemies in the burning exhaust lane', drawing:
    `<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M36 34H132V50H36Z"/>${flame(50,43,.8)}${flame(74,43,.9)}${flame(100,43)}${marine(34,42,0,true)}${enemies([62,27],[102,59])}${flame(62,17,.7)}${flame(102,49,.7)}${marine(140)}${arrow(154,42,0,18)}`},
  flashfire: {label: 'Ignite a wide cone in front of you', drawing:
    `${marine(38)}<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M52 42 136 12Q156 42 136 72Z"/><path stroke-width="1.1" d="M52 42 136 12Q156 42 136 72Z"/><path stroke-width=".8" stroke-dasharray="2 4" d="M52 42H146"/>${enemies([92,32],[114,54],[134,38])}${flame(92,22,.75)}${flame(114,44,.75)}${flame(134,28,.75)}`},
  'napalm-charge': {label: 'Lob a canister; deny ground with a lasting fire pool', drawing:
    `${marine(34,56,-30)}<path stroke-width="1.1" stroke-dasharray="3 3" d="M48 49Q82-4 118 36"/><path fill="currentColor" stroke="none" d="M112 31 120 38 110 39Z"/><rect x="77" y="17" width="7" height="5" rx="1.4" transform="rotate(-20 80 19)"/>${pool(136,52,34,18)}${enemies([120,50],[154,58])}${flame(130,48,.85)}${flame(148,52,.85)}${flame(138,60,.7)}`},
  meltdown: {label: 'Carry a fire aura; ignite shots and burst enemies on kills', drawing:
    `<circle class="shape-fill" stroke-width=".8" stroke-opacity=".5" cx="88" cy="42" r="26"/><circle cx="88" cy="42" r="26" stroke-dasharray="3 3"/>${flame(70,28,.75)}${flame(70,60,.75)}${flame(108,62,.75)}${marine(88)}${enemies([110,28])}${flame(110,18,.65)}${tracer(104,43,146,43)}${enemies([158,43])}${burst(158,43,11)}`},
  'static-step': {label: 'Dash, then discharge into nearby enemies on arrival', drawing:
    `<path stroke-width=".9" stroke-dasharray="4 4" d="M36 42H104"/>${marine(30,42,0,true)}<circle cx="114" cy="42" r="11" stroke-dasharray="2 3" stroke-width=".9"/>${marine(114)}${enemies([150,22],[160,44],[146,64])}${bolt(122,36,144,24)}${bolt(124,42,152,44)}${bolt(122,48,140,62)}`},
  overload: {label: 'Chain hops between enemies, briefly stunning each target', drawing:
    `${marine(28,48,-30)}${overloadTargets}${chain4}${overloadNumbers}`},
  'tesla-pylon': {label: 'Deploy a pylon; arcs strike nearby enemies and a live link guards your lane', drawing:
    `${marine(36,56,-14)}<path stroke-width=".9" stroke-dasharray="2 3" d="M50 52 120 38"/>${bolt(54,51,118,39,2.4)}${enemies([84,46,-100])}${impact(84,46,7)}${pylonAt(128,38)}${enemies([162,20],[166,58])}${bolt(134,34,156,22)}${bolt(134,42,158,56)}`},
  overclock: {label: 'Time dilation slows enemies and projectiles; your fire stays fast', drawing:
    `${marine(44)}${tracer(60,38,88,38,1.4)}${tracer(60,46,92,46,1.4)}<circle cx="110" cy="42" r="20"/><path stroke-width=".9" d="M110 24v3M110 57v3M92 42h3M125 42h3"/><path stroke-width="1.6" d="M110 29V42L119 48"/>${enemies([158,26],[164,60])}<g class="vignette-ghost">${enemies([168,26],[174,60])}</g>${hostileArrow(150,30,200,12)}<path stroke-width=".8" stroke-dasharray="1 3" d="M176 26h8M182 60h8"/>`},
};

/** Authored tactical stories share one instrument well, marine silhouette and enemy scale. */
export function abilityVignette(ability: AbilityDefinition): string {
  return renderVignette(scenes[ability.id], `data-ability="${ability.id}" data-shape="${ability.shape.kind}"`);
}

/* ------------------------------------------------------------------------- *
 * Transformative augments
 * ------------------------------------------------------------------------- */

type Transformation = {target: string; lost?: string; before: Vignette; after: Vignette};

const frozenKill = `${marine(30)}${tracer(46,43,78,42,1.4)}${fallen(88,42)}${frozen(88,42,9)}`;
const shardTargets = enemies([132,20],[156,42],[132,64]);
const fireZone = `<circle class="shape-fill" stroke-width=".8" stroke-opacity=".5" cx="64" cy="42" r="25"/><circle cx="64" cy="42" r="25" stroke-dasharray="3 3"/>${enemies([66,44])}${flame(66,34,.75)}${flame(50,52,.6)}${flame(78,58,.6)}${enemies([126,24],[140,58])}`;
const pylonPair = `${pylonAt(90,38)}${enemies([128,22])}${bolt(96,33,120,24)}`;
const pylonLink = `${bolt(96,42,138,50,2.4)}${marine(150,52,180)}`;
const iceAttack = `${marine(46)}${enemies([156,34],[156,50])}`;

const transformations: Partial<Record<AugmentId, Transformation>> = {
  'siege-plow': {
    target: 'Bulwark',
    lost: 'Stationary cover.',
    before: scenes.bulwark,
    after: {
      label: 'Bulwark moves forward from its original position and launches enemies in its path',
      drawing: `${marine(40)}${bulwarkWall(88,true)}${arrow(96,42,0,22)}${bulwarkWall(124)}${enemies([136,24],[140,58])}${arrow(146,24,0,18)}${arrow(150,58,0,18)}<path stroke-width=".8" stroke-dasharray="2 3" d="M92 14h30M92 70h30"/>`,
    },
  },
  'fault-line': {
    target: 'Seismic Slam',
    before: scenes['seismic-slam'],
    after: {
      label: 'Slam still launches nearby enemies; a fissure along aim repeatedly staggers enemies in the lane',
      drawing: `<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M68 34H176V50H68Z"/><path stroke-width="1.4" d="M70 42l12 2 8-5 12 6 10-4 12 3 12-4 14 3 10-2 10 1"/>${slamCore(62)}${marine(62,42,0)}${enemies([46,22,30],[54,64,-30])}${arrow(40,18,215,11)}${arrow(48,68,145,10)}${enemies([124,42],[156,44])}<path stroke-width="1" d="M118 33l3-4 3 3 3-4M150 35l3-4 3 3 3-4"/>${wall(182,14,182,70)}`,
    },
  },
  'shard-harvest': {
    target: 'Frozen kills',
    before: {label: 'A frozen enemy dies; the nearby enemies are untouched', drawing: frozenKill + shardTargets},
    after: {
      label: 'The frozen kill fires shards that damage and chill the three nearest visible enemies',
      drawing: `${frozenKill}${shardTargets}<path stroke-width="1" d="M97 38 122 24M98 42H144M97 46 122 60"/>${shard(112,30)}${shard(124,42)}${shard(112,54)}${chillPips(132,28,1)}${chillPips(156,50,1)}${chillPips(132,72,1)}`,
    },
  },
  'ice-road': {
    target: 'Glacier',
    lost: 'Projectile-blocking walls and manual shatter.',
    before: {
      label: 'The incoming volley stops at the wall, which the marine can shatter manually',
      drawing: `${iceAttack}${hostileArrow(146,34,180,40)}${hostileArrow(146,50,180,40)}<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M96 20l7 7-5 8 7 8-6 9 5 10H92V20Z"/><path stroke-width="1.1" d="M96 20l7 7-5 8 7 8-6 9 5 10H92V20Z"/>${impact(110,34,4)}${impact(110,50,4)}`,
    },
    after: {
      label: 'The marine moves faster along a traversable ice road that chills enemies standing on it',
      drawing: `<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M32 28H172V56H32Z"/><path stroke-width=".9" d="M32 28H172M32 56H172"/><path stroke-width=".8" stroke-dasharray="6 6" d="M38 42H168"/>${shard(120,32,2)}${shard(140,52,2)}${iceAttack}${hostileArrow(146,34,180,74)}${hostileArrow(146,50,180,74)}<path stroke-width="1.4" d="M66 37l5 5-5 5M74 37l5 5-5 5M82 37l5 5-5 5"/>`,
    },
  },
  'ember-relay': {
    target: 'Fire zones',
    before: {label: 'The fire zone ignites an enemy inside its edge', drawing: fireZone},
    after: {
      label: 'An enemy inside the fire zone relays a spark to the nearest visible non-burning enemy outside',
      drawing: `${fireZone}${bolt(72,40,118,26,2.6)}${flame(126,14,.7)}<circle cx="126" cy="24" r="9" stroke-dasharray="2 2.4" stroke-width=".9"/>`,
    },
  },
  'meltdown-core': {
    target: 'Meltdown',
    lost: 'The full 8-second aura and its sustained bonuses.',
    before: scenes.meltdown,
    after: {
      label: 'A short fuse follows the marine, then a larger burst damages and ignites nearby enemies',
      drawing: `<circle class="shape-fill" stroke-width=".8" stroke-opacity=".5" cx="92" cy="42" r="36"/><circle cx="92" cy="42" r="36" stroke-width="1.2"/><circle cx="92" cy="42" r="15" stroke-dasharray="3 3"/><path stroke-width="1.1" d="M92 2v6M92 76v6M52 42h6M126 42h6M64 14l4 4M120 14l-4 4M64 70l4-4M120 70l-4-4"/>${marine(92)}${enemies([118,26],[64,58,0])}${flame(118,16,.7)}${flame(64,48,.7)}${enemies([160,42])}${label(92,66,'2 s fuse')}`,
    },
  },
  'pilgrim-pylon': {
    target: 'Tesla Pylon',
    lost: 'A pylon that stays where you placed it.',
    before: {
      label: 'The pylon stays at its placement, arcs to a nearby enemy and links to the marine',
      drawing: `${pylonPair}${pylonLink}`,
    },
    after: {
      label: 'The pylon follows behind the marine while retaining its arc and live link',
      drawing: `<g class="vignette-ghost">${pylonAt(48,38)}</g>${arrow(58,40,0,20)}${pylonPair}${pylonLink}${arrow(162,52,0,18)}`,
    },
  },
  'live-wire': {
    target: 'Overload',
    lost: 'Chain jumps between targets, including the extra jumps from Forked Overload.',
    before: scenes.overload,
    after: {
      label: 'One enemy anchors a tether to the marine; enemies crossing the line take repeated damage and shock',
      drawing: `<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M40 44 172 48V56L40 52Z"/>${marine(28,48)}${bolt(42,48,164,52,2.2)}${enemies([66,30],[102,50],[140,26],[172,52])}<circle cx="172" cy="52" r="10" stroke-dasharray="2 3"/>${impact(102,50,8)}<path stroke-width="1" d="M98 38l3-4 3 3 3-4"/>`,
    },
  },
};

export function transformationPreview(id: string, upgraded = false): string {
  const transformation = transformations[id as AugmentId];
  const partner = conflictingAugment(id);
  if (!transformation || !partner) return '';
  let after = transformation.after;
  if (id === 'shard-harvest' && upgraded) {
    after = {
      label: 'The frozen kill fires shards that damage and chill the five nearest visible enemies',
      drawing: after.drawing + enemies([112,14],[112,70]) + '<path stroke-width="1" d="M96 35 107 18M96 49 107 66"/>',
    };
  }
  const loss = transformation.lost
    ? `${transformation.lost} Also locks out ${AUGMENT_BOONS[partner].name}.`
    : `Access to ${AUGMENT_BOONS[partner].name}.`;
  return `<span class="transformation-preview"><b class="transformation-title">Transforms: ${transformation.target}</b><span class="reward-combat-preview"><span><small>Before</small>${renderVignette(transformation.before)}</span><b aria-hidden="true">→</b><span><small>After</small>${renderVignette(after)}</span></span><span class="transformation-loss"><b>Gives up</b> ${loss}</span></span>`;
}

/** The shared comparison column shows each displaced ability once. */
export function supplyTransformation(id: AugmentId, phase: 'before' | 'after', twin = false): string {
  const change = id === 'ice-road' && twin ? TWIN_ICE_ROAD : transformations[id];
  if (!change) return '';
  return `<span class="supply-transformation"><small>${phase === 'before' ? change.target : 'After'}</small>${renderVignette(change[phase])}</span>`;
}
/** Ice Road on a build that already holds Twin Glacier: two walls become two runways side by side. */
const TWIN_ICE_ROAD = {
  target: 'Twin Glacier',
  before: {
    label: 'The incoming volley stops at two parallel walls, which the marine can shatter manually',
    drawing: `${iceAttack}${hostileArrow(146,34,180,40)}${hostileArrow(146,50,180,40)}${[92,108].map(x=>`<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M${x+4} 20l7 7-5 8 7 8-6 9 5 10H${x}V20Z"/><path stroke-width="1.1" d="M${x+4} 20l7 7-5 8 7 8-6 9 5 10H${x}V20Z"/>`).join('')}${impact(126,34,4)}${impact(126,50,4)}`,
  },
  after: {
    label: 'The marine moves faster along two traversable ice roads, side by side, that chill enemies standing on them',
    drawing: `<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M32 18H172V36H32ZM32 48H172V66H32Z"/><path stroke-width=".9" d="M32 18H172M32 36H172M32 48H172M32 66H172"/><path stroke-width=".8" stroke-dasharray="6 6" d="M38 27H168M38 57H168"/>${shard(120,24,2)}${shard(140,60,2)}${iceAttack}${hostileArrow(146,34,180,74)}${hostileArrow(146,50,180,74)}<path stroke-width="1.4" d="M66 22l5 5-5 5M74 22l5 5-5 5M82 22l5 5-5 5"/>`,
  },
};

/* ------------------------------------------------------------------------- *
 * Boon schematics: one upgraded diagram per draft card
 * ------------------------------------------------------------------------- */

type Schematic = {badge: string; drawing: string};

/** Rig-coloured dash wake for the rig-agnostic dash augments. */
function dashWake(rig: RigId, x1: number, x2: number, y: number): string {
  const lane = `<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M${x1} ${y-7}H${x2}V${y+7}H${x1}Z"/>`;
  switch (rig) {
    case 'cryo': return `${lane}${shard(x1+14,y-2)}${shard(x1+(x2-x1)/2,y+2)}${shard(x2-12,y-2)}`;
    case 'pyro': return `${lane}${flame(x1+14,y+1,.6)}${flame(x1+(x2-x1)/2,y+1,.7)}${flame(x2-12,y+1,.6)}`;
    case 'arc': return `<path stroke-width=".9" stroke-dasharray="4 4" d="M${x1} ${y}H${x2}"/>${bolt(x1+8,y-4,x2-6,y-4,2)}`;
    default: return `${lane}<path stroke-width=".9" stroke-dasharray="6 4" d="M${x1+6} ${y-3}H${x2-6}M${x1+10} ${y+3}H${x2-2}"/>`;
  }
}

const augmentSchematics: Partial<Record<AugmentId, (rig: RigId) => Schematic>> = {
  afterquake: () => ({badge: '+1 LAUNCH', drawing:
    `${slamCore(92)}<circle cx="92" cy="42" r="32" stroke-dasharray="3 3" stroke-width="1.3"/><circle cx="92" cy="42" r="37" stroke-dasharray="1.4 4" stroke-width=".9"/>${label(134,76,'+0.45 s','start')}${marine(92,42,-90)}${enemies([66,27,30],[120,30,150],[74,60,-30],[124,58,150])}${arrow(130,30,-20,12)}${arrow(134,58,20,12)}${wall(170,14,170,70)}`}),
  'reinforced-bulwark': () => ({badge: '+35% · BLAST', drawing:
    `${marine(36)}${bulwarkWall(88)}${tracer(50,42,144,42,2.4)}<circle cx="88" cy="42" r="20" stroke-dasharray="3 3" stroke-width="1"/><path class="vignette-impact" stroke-width="1.2" d="M88 22v6M88 56v6"/>${enemies([154,42],[118,22],[118,62])}${arrow(164,42,0,16)}${impact(112,26,6)}${impact(112,58,6)}`}),
  'spreading-nova': () => ({badge: 'PULL · +R', drawing:
    `<circle class="shape-fill" stroke-width=".8" stroke-opacity=".5" cx="100" cy="42" r="36"/><circle cx="100" cy="42" r="36" stroke-width="1.2"/><circle cx="100" cy="42" r="24" stroke-dasharray="3 3" stroke-width=".9"/>${arrow(146,42,180,14)}${arrow(54,42,0,14)}${arrow(100,10,90,10)}${arrow(100,74,-90,10)}${marine(100,42,-90)}${enemies([84,30,-30],[116,52,150])}${frozen(84,30)}${frozen(116,52)}`}),
  'twin-glacier': () => ({badge: '×2 WALLS', drawing:
    `${marine(34,42)}<path stroke-width=".9" stroke-dasharray="3 3" d="M50 42H120"/><circle cx="107" cy="42" r="2.2" fill="currentColor" stroke="none"/><path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M86 16l6 6-4 9 6 10-5 10 5 11v6h-8V16ZM120 16l6 6-4 9 6 10-5 10 5 11v6h-8V16Z"/><path stroke-width="1.1" d="M86 16l6 6-4 9 6 10-5 10 5 11v6h-8V16ZM86 28l6-6M86 45l8-4M86 60l8-8M120 16l6 6-4 9 6 10-5 10 5 11v6h-8V16ZM120 28l6-6M120 45l8-4M120 60l8-8"/>${enemies([164,28],[170,56])}${hostileArrow(156,28,180,24)}${hostileArrow(162,56,180,30)}${impact(130,28,4)}${impact(130,56,4)}${label(107,77,'±1.25 m')}`}),
  'scorched-fan': () => ({badge: '+FIRE POOL', drawing:
    `${marine(30)}<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M44 42 116 16Q132 42 116 68Z"/><path stroke-width="1" d="M44 42 116 16Q132 42 116 68Z"/>${enemies([84,34])}${flame(84,24,.7)}${pool(150,42,30,18)}${enemies([146,40],[164,50])}${flame(140,48,.8)}${flame(156,38,.8)}${flame(164,58,.65)}<path stroke-width=".8" stroke-dasharray="2 3" d="M44 42H120"/>`}),
  'napalm-triplet': () => ({badge: '×3 POOLS', drawing:
    `${marine(30,42)}<path stroke-width="1" stroke-dasharray="3 3" d="M44 38Q80 4 112 18M44 42Q86 26 128 42M44 46Q80 80 112 66"/>${pool(128,20,22,11)}${pool(144,42,22,11)}${pool(128,64,22,11)}${flame(124,20,.6)}${flame(144,42,.6)}${flame(128,64,.6)}${enemies([140,20],[158,42],[142,64])}`}),
  'forked-overload': () => ({badge: '+2 · YANK', drawing:
    `${marine(22,46,-20)}${enemies([68,42],[110,20],[118,64],[154,28],[158,56])}${bolt(30,44,62,42,2.2)}${bolt(74,38,104,22,2)}${bolt(74,46,112,62,2)}${bolt(116,22,148,28,2)}${bolt(124,62,152,56,2)}${arrow(104,24,155,16)}${arrow(112,60,-155,16)}<circle cx="68" cy="42" r="11" stroke-dasharray="2.4 2.4"/>${chainNo(68,18,1)}${chainNo(158,70,8)}`}),
  'twin-pylon': () => ({badge: '×2 PYLONS', drawing:
    `${marine(34,56,-14)}${pylonAt(118,28)}${pylonAt(118,58)}<path stroke-width=".9" stroke-dasharray="2 3" d="M118 40V48"/>${bolt(48,52,110,30,2.2)}${bolt(48,56,110,58,2.2)}${enemies([156,20],[162,44],[154,68])}${bolt(124,24,148,20)}${bolt(124,30,154,42)}${bolt(124,56,146,66)}`}),
  'reserve-thruster': rig => ({badge: '+1 CHARGE', drawing:
    `${dashWake(rig,40,118,36)}${marine(34,36,0,true)}${marine(126,36)}${arrow(140,36,0,18)}<g transform="translate(66 60)"><rect x="0" y="0" width="16" height="10" rx="2.4" fill="currentColor"/><rect x="22" y="0" width="16" height="10" rx="2.4" fill="currentColor"/><rect x="44" y="0" width="16" height="10" rx="2.4" stroke-dasharray="2.4 1.8" fill="color-mix(in srgb, currentColor 30%, transparent)"/><path stroke-width="1.4" d="M52 2.4v5.2M49.4 5h5.2"/></g>${label(30,68,'DASH','start')}`}),
  'tactical-salvage': () => ({badge: '−0.35s CD', drawing:
    `${marine(32)}${tracer(48,43,84,42,1.4)}${fallen(94,42)}${enemies([122,26])}${fallen(122,26)}<path stroke-width="1" stroke-dasharray="3 3" d="M102 46Q130 64 144 52M128 30Q144 32 148 38"/>${dial(160,46,16,.72)}${arrow(148,66,-30,10)}${label(160,74,'TACTICAL')}`}),
  'drive-dynamo': () => ({badge: '+30% CHARGE', drawing:
    `${marine(32,34)}${tracer(48,35,84,30,1.4)}${tracer(48,35,86,44,1.4)}${enemies([94,28],[96,46])}${impact(94,28,5)}${impact(96,46,5)}<path stroke-width="1" stroke-dasharray="3 3" d="M104 36Q126 36 130 50"/><rect x="24" y="58" width="152" height="12" rx="3"/><rect x="26" y="60" width="78" height="8" rx="2" fill="currentColor" stroke="none"/><rect x="104" y="60" width="38" height="8" rx="2" fill="color-mix(in srgb, currentColor 40%, transparent)" stroke-dasharray="2 2" stroke-width=".8"/>${label(24,79,'OVERDRIVE','start')}`}),
  'slide-loader': rig => ({badge: 'DASH: RELOAD', drawing:
    `${dashWake(rig,42,112,40)}${marine(36,40,0,true)}${marine(120,40)}${arrow(134,40,0,14)}${magazine(166,44,4)}${cycle(166,44,17)}${label(78,66,'instant reload')}`}),
  'impact-thruster': rig => ({badge: '32 BLAST', drawing:
    `${dashWake(rig,30,96,42)}${marine(26,42,0,true)}${burst(110,42,26)}${marine(110)}${enemies([144,24],[150,58])}${arrow(150,24,-20,16)}${arrow(156,58,20,16)}`}),
  'blitz-reset': rig => ({badge: '+1 DASH · +40%', drawing:
    `${slamCore(42)}${marine(42)}${label(42,74,'Q / TACTICAL')}${arrow(70,42,0,22)}${dashWake(rig,94,148,42)}${marine(154)}${arrow(168,42,0,18)}${label(144,74,'+40% SPD')}`}),
  'gravity-anchor': () => ({badge: 'PULL · STUN', drawing:
    `${marine(32)}<circle cx="116" cy="42" r="28" stroke-dasharray="3 3" class="shape-fill" stroke-width="1"/>${pylonAt(116,42)}${enemies([164,20],[168,62],[74,20],[74,64])}${arrow(158,24,155,18)}${arrow(162,58,-155,18)}${arrow(80,24,35,16)}${arrow(80,60,-35,16)}`}),
};

const weaponSchematics: Readonly<Record<string, Schematic>> = {
  /* Kinetic */
  breacher: {badge: '+42 SLAM', drawing:
    `${marine(30)}${shotgun(30,32)}${tracer(46,40,84,36)}${tracer(46,43,86,43)}${tracer(46,46,84,50)}${enemies([96,43])}${arrow(106,43,0,40)}${wall(160,14,160,70)}${enemies([152,43])}${impact(158,43,10)}`},
  'heavy-pellets': {badge: '+35% DMG', drawing:
    `${marine(34)}${shotgun(34,30)}<path stroke-width=".8" stroke-dasharray="2 3" d="M50 40 112 28M50 43H116M50 46 112 58"/><g fill="currentColor" stroke="none"><circle cx="88" cy="33" r="3.2"/><circle cx="96" cy="43" r="3.2"/><circle cx="88" cy="53" r="3.2"/><circle cx="76" cy="38" r="2.6"/><circle cx="76" cy="48" r="2.6"/></g>${enemies([128,43])}${impact(128,43,11)}${arrow(140,43,0,22)}`},
  'chain-reaction': {badge: '×3 CHAIN', drawing:
    `${marine(26)}${tracer(42,43,62,43)}${enemies([72,43])}${arrow(80,43,0,24)}${enemies([112,32])}${impact(110,40,5)}${arrow(120,32,-10,18)}${enemies([150,28])}${impact(148,32,4)}${arrow(158,28,30,12)}${enemies([176,44])}`},
  'volatile-remains': {badge: '24 · LAUNCH', drawing:
    `${marine(28)}${tracer(44,43,84,43)}${burst(100,43,26)}${fallen(100,43)}${enemies([82,24,-45],[122,24,-135],[132,48,180],[112,68,135])}${arrow(138,48,0,16)}${arrow(126,20,-30,14)}`},
  'piercing-rounds': {badge: '+1 · +35%', drawing:
    `${marine(28)}${rifle(28,32)}<path stroke-width="1.8" d="M44 43H164"/>${arrow(160,43,0,16)}${enemies([92,43],[132,43])}${impact(92,43,6)}${impact(132,43,12)}${label(132,64,'2nd +35%')}`},
  'pressure-point': {badge: '5TH +24', drawing:
    `${marine(28)}${tracer(44,43,116,43)}${enemies([128,43])}${impact(128,43,12)}${counter(60,62,5,5)}${label(80,58,'hit 1 → 5')}`},
  'seismic-impact': {badge: '+28 WAVE', drawing:
    `${marine(26)}${tracer(42,43,64,43)}${enemies([74,43])}${arrow(82,43,0,36)}${wall(130,10,130,74)}<circle cx="124" cy="43" r="18" stroke-dasharray="3 3"/><circle cx="124" cy="43" r="30" stroke-dasharray="1.6 4" stroke-width=".9"/>${impact(124,43,8)}${enemies([150,26],[156,58],[106,24,-60],[106,64,60])}`},
  'ricochet-rounds': {badge: 'WALL BOUNCE', drawing:
    `${marine(28)}${tracer(44,46,104,16)}${wall(80,12,140,12)}<path stroke-width="1.3" stroke-dasharray="3 2.4" d="M104 16 148 48"/><path fill="currentColor" stroke="none" d="M142 48 150 50 147 42Z"/>${enemies([158,52])}${impact(158,52,7)}${impact(104,16,5)}`},
  'concussion-rounds': {badge: 'PUSH', drawing:
    `${marine(28)}${tracer(44,43,78,43)}${enemies([88,43])}<path stroke-width="1" d="M96 34q8 9 0 18M102 30q12 13 0 26"/>${arrow(108,43,0,30)}<g class="vignette-ghost">${enemies([148,43])}</g>`},
  executioner: {badge: '+24 · <30%', drawing:
    `${marine(28)}${tracer(44,43,104,43,2.2)}${enemies([116,43])}${healthBar(116,30,.26)}${impact(116,43,12)}<path class="vignette-ghost" stroke-width=".8" d="M108 26V29M131.2 26V29"/>${label(116,66,'below 30%')}`},
  'first-impact': {badge: '+18 FIRST', drawing:
    `${marine(28)}${tracer(44,43,94,43)}${enemies([104,43])}${impact(104,43,10)}${chainNo(104,26,1)}<g class="vignette-ghost">${enemies([150,28],[156,58])}</g>${label(150,72,'once per enemy')}`},
  crossfire: {badge: '+30 · STUN', drawing:
    `${marine(30)}${rifle(30,26)}${shotgun(30,60)}<path stroke-width="1" d="M18 32Q10 43 18 54"/><path fill="currentColor" stroke="none" d="M15 51 19 57 21 50Z"/>${tracer(46,40,110,40,1.2)}<path stroke-width="2.2" stroke-dasharray="1 3" d="M46 46H110"/>${enemies([122,43])}${impact(122,43,12)}`},
  fragmentation: {badge: 'CONE · 26', drawing:
    `${marine(26)}${tracer(42,43,78,43)}${fallen(88,43)}${impact(88,43,8)}<path stroke-width="1.2" d="M94 40 144 20M96 43H156M94 46 144 66"/>${shard(116,31)}${shard(126,43)}${shard(116,55)}${enemies([148,18],[164,43],[148,68])}${arrow(168,43,0,12)}`},
  'bull-rush': {badge: '+40% LAUNCH', drawing:
    `<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M24 36H76V50H24Z"/>${marine(26,43,0,true)}${marine(82,43)}${tracer(98,43,134,43,2.6)}${enemies([146,43])}${impact(146,43,10)}${arrow(156,43,0,20)}`},
  'implosion-grenade': {badge: 'PULL · +1', drawing:
    `${marine(26)}${grenadeAt(110,42)}<circle cx="110" cy="42" r="28" stroke-dasharray="3 3"/>${enemies([78,24],[144,24],[144,60],[78,60])}${arrow(84,28,35,14)}${arrow(138,28,145,14)}${arrow(138,56,-145,14)}${arrow(84,56,-35,14)}`},

  /* Cryo */
  cryogenic: {badge: '3× FREEZE', drawing:
    `${marine(30)}${tracer(46,43,96,43)}${enemies([108,43])}${frozen(108,43,11)}${chillPips(108,58,3)}${label(108,74,'0.5 s freeze')}`},
  shattershot: {badge: '26 + 22 AOE', drawing:
    `${marine(30)}${tracer(46,43,92,43)}${enemies([104,43])}${chillPips(104,30,3)}${burst(104,43,22)}${shard(88,30)}${shard(122,28)}${shard(124,58)}${shard(86,58)}${enemies([132,52,200],[78,26,-30])}`},
  permafrost: {badge: '3.5 s CHILL', drawing:
    `${marine(30)}${tracer(46,43,88,43)}${enemies([100,43])}${frozen(100,43)}${chillPips(100,56,3)}${dial(150,43,18,.875)}${label(150,74,'2 s → 3.5 s')}`},
  'cold-snap': {badge: 'RELOAD → CHILL', drawing:
    `${marine(40)}${magazine(40,64,4,0)}${cycle(40,42,15)}<path stroke-width="1" stroke-dasharray="3 3" d="M56 38 112 22M58 43H130M56 48 112 64"/>${enemies([122,22],[140,43],[122,64])}${frozen(122,22)}${frozen(140,43)}${frozen(122,64)}<g class="vignette-ghost">${enemies([176,30])}</g>`},
  'frost-armor': {badge: '+3 ARMOR', drawing:
    `${marine(40)}${tracer(56,43,104,43)}${fallen(118,43)}${frozen(118,43,9)}<path stroke-width="1" stroke-dasharray="3 3" d="M116 30Q84 10 56 28"/><path fill="currentColor" stroke="none" d="M57 22 52 30 60 31Z"/>${armorPlate(40,22,1.2)}`},
  'absolute-zero': {badge: 'FREEZE +18', drawing:
    `${marine(30)}${tracer(46,43,100,43)}${enemies([118,43])}${frozen(118,43,13)}${chillPips(118,62,3)}${shard(100,26)}${shard(138,26)}${shard(140,58)}`},
  'ice-lance': {badge: 'PIERCE LANCE', drawing:
    `${marine(28)}${tracer(44,43,82,43)}${enemies([92,43])}${frozen(92,43)}<path stroke="${ICE}" stroke-width="2.4" d="M100 43H164"/><path fill="${ICE}" stroke="${ICE}" stroke-width=".6" d="M162 39 172 43 162 47Z"/>${enemies([128,43],[154,43])}${impact(128,43,5)}${impact(154,43,5)}`},
  frostbite: {badge: '5 / 0.5 s', drawing:
    `${marine(30)}${enemies([110,43])}${frozen(110,43,10)}${chillPips(110,58,3)}<g class="vignette-hostile" stroke="#ff6f57" stroke-width="1"><path d="M122 30v-6M130 36v-6M138 30v-6"/></g><path stroke-width=".9" stroke-dasharray="2 3" d="M46 43H96"/>`},
  'thermal-shock': {badge: '40 STEAM', drawing:
    `${marine(28)}${tracer(44,43,84,43)}${burst(104,43,24)}${enemies([104,43])}${frozen(104,43)}${flame(104,26,.7)}${enemies([140,28,200],[138,60,160])}${arrow(146,24,-20,14)}${arrow(144,62,20,14)}`},
  'glacial-wake': {badge: 'FROST FIELD', drawing:
    `${marine(28)}<path stroke-width=".9" stroke-dasharray="4 3" d="M42 43H70"/><ellipse class="shape-fill" stroke-width=".8" stroke-opacity=".5" cx="108" cy="46" rx="32" ry="16"/><ellipse cx="108" cy="46" rx="32" ry="16" stroke-dasharray="2.4 3"/>${shard(94,46,2)}${shard(122,50,2)}${enemies([114,42],[132,54])}${frozen(114,42,7.5)}${frozen(132,54,7.5)}`},
  'cryo-conductor': {badge: '+12 ARC', drawing:
    `${marine(26)}${tracer(42,43,70,43)}${enemies([80,43])}${bolt(88,40,124,26)}${enemies([132,26])}${frozen(132,26)}${bolt(138,30,162,54)}${enemies([170,56])}${chillPips(170,68,1)}`},

  /* Reactor */
  scavenger: {badge: 'CONTACT · ×3', drawing:
    `${marine(26)}${enemies([88,43])}${flame(88,31,.8)}${bolt(96,43,124,43,1.5)}${enemies([132,43])}${flame(132,31,.7)}<path stroke-width="1" stroke-dasharray="3 2.4" d="M138 38 164 22M138 48 164 64"/>${enemies([170,22],[170,64])}${flame(170,12,.5)}`},
  'blood-price': {badge: '+35% · RISK', drawing:
    `${marine(40)}${tracer(56,36,138,30,2.6)}${enemies([150,30])}${impact(150,30,10)}${enemies([150,60])}${hostileArrow(140,60,190,84)}${impact(54,47,5)}${label(118,78,'+20% incoming')}`},
  'hot-reload': {badge: '+50% NEXT', drawing:
    `${marine(30)}${cycle(30,43,14)}${magazine(70,43,4,0,0)}<path stroke="${FLAME}" stroke-width="3" d="M84 43H140"/><circle cx="140" cy="43" r="3" fill="${FLAME_CORE}" stroke="none"/>${enemies([156,43])}${impact(156,43,12)}`},
  'last-shell': {badge: '+60% LAST', drawing:
    `${marine(30)}${shotgun(30,30)}${magazine(70,43,4,3,3)}<path stroke="${FLAME}" stroke-width="3" d="M84 43H140"/>${enemies([156,43])}${impact(156,43,12)}`},
  'magnetic-feed': {badge: 'SWAP +50%', drawing:
    `${marine(30)}${rifle(70,28)}${shotgun(70,58)}<path stroke-width="1.1" d="M88 32Q98 43 88 54"/><path fill="currentColor" stroke="none" d="M85 51 89 57 91 50Z"/><path stroke="${FLAME}" stroke-width="3" d="M100 43H146"/>${enemies([160,43])}${impact(160,43,12)}`},
  'field-medic': {badge: '+25% HEAL', drawing:
    `${marine(40)}${medCross(80,43,1.6)}${arrow(92,43,0,20)}<rect x="118" y="24" width="12" height="38" rx="2"/><rect x="119.5" y="34" width="9" height="26.5" rx="1.2" fill="${HEALTH}" stroke="none"/><rect x="119.5" y="26" width="9" height="8" rx="1.2" fill="${HEALTH}" fill-opacity=".45" stroke="none"/>${arrow(134,30,0,14)}${armorPlate(162,30,1.4)}${label(160,62,'overflow')}`},
  'arc-filament': {badge: 'ROD BOLT · 22', drawing:
    `${marine(24,48)}${tracer(40,46,74,28)}${enemies([82,24],[164,54])}<circle cx="164" cy="54" r="10" stroke-dasharray="2 2.4"/>${bolt(88,26,158,52,2.6)}${enemies([122,38])}${impact(122,38,7)}${impact(164,54,6)}`},
  'conductive-shell': {badge: '×2 · +40%', drawing:
    `${marine(26)}${tracer(42,43,84,43)}${enemies([94,43])}${bolt(102,40,140,20)}${bolt(102,46,140,64)}${enemies([150,20],[150,64])}${impact(150,20,6)}${impact(150,64,6)}`},
  incendiary: {badge: 'BURN + POOL', drawing:
    `${marine(30)}${tracer(46,43,84,43)}${fallen(98,43)}${pool(122,48,28,14)}${flame(114,44,.9)}${flame(130,48,.8)}${enemies([138,44])}`},
  'rapid-cycle': {badge: '+15% RATE', drawing:
    `${marine(30)}${tracer(46,36,140,36,1.2)}${tracer(46,43,128,43,1.2)}${tracer(46,50,116,50,1.2)}<path stroke-width=".8" stroke-dasharray="1 3" d="M50 30H90M50 56H86"/>${enemies([154,43])}${cycle(170,22,8)}`},
  'leech-rounds': {badge: '4TH KILL +4', drawing:
    `${marine(40)}${tracer(56,43,112,43)}${fallen(124,43)}<path stroke-width="1" stroke-dasharray="3 3" d="M120 32Q86 10 56 28"/>${medCross(48,22,1.1)}${counter(96,62,4,4)}`},
  'emergency-plating': {badge: '+20 ARMOR', drawing:
    `${marine(70)}<circle cx="70" cy="42" r="18" stroke="${ARMOR}" stroke-width="1.6"/><circle cx="70" cy="42" r="23" stroke="${ARMOR}" stroke-dasharray="2 3" stroke-width=".9"/>${armorPlate(96,22,1.1)}${enemies([140,42])}${hostileArrow(128,42,180,28)}${impact(90,42,5)}<rect x="40" y="70" width="60" height="5" rx="1.4" stroke-width=".8"/><rect x="40" y="70" width="16" height="5" rx="1.4" fill="#ff6f57" stroke="none"/>${label(104,75,'< 30 HP','start')}`},
  'caustic-rounds': {badge: '30 POISON', drawing:
    `${marine(30)}${tracer(46,43,104,43)}${enemies([118,43])}${toxin(110,30)}${toxin(124,28)}${toxin(118,58)}<path stroke="${TOXIN}" stroke-width=".9" stroke-dasharray="2 3" d="M106 43a12 12 0 1 0 24 0a12 12 0 1 0-24 0"/>${label(118,76,'3 s')}`},
  'toxic-bloom': {badge: 'BLOOM ×3', drawing:
    `${marine(26)}<circle cx="100" cy="43" r="26" fill="rgba(166,232,108,.14)" stroke="${TOXIN}" stroke-dasharray="3 3"/>${fallen(100,43)}${toxin(88,30)}${toxin(112,30)}${toxin(100,62)}${enemies([132,26],[136,58],[70,62,0])}${toxin(140,18)}${toxin(144,50)}${toxin(62,54)}`},
  combustion: {badge: '34 · SHOVE', drawing:
    `${marine(28)}${tracer(44,43,88,43)}${burst(110,43,22)}${enemies([110,43])}${flame(110,31,.8)}${enemies([146,26,200],[148,60,160])}${arrow(152,24,-20,12)}${arrow(154,62,20,12)}`},
  'ball-lightning': {badge: '44 SHOCK ORB', drawing:
    `${marine(24)}${tracer(40,43,102,43)}<circle class="shape-fill" stroke-width=".8" stroke-opacity=".5" cx="112" cy="43" r="10"/><circle cx="112" cy="43" r="10"/>${bolt(108,39,116,47,1.4)}<circle cx="112" cy="43" r="22" stroke-dasharray="2.4 3" stroke-width=".9"/>${enemies([148,22],[152,58],[82,22])}`},
  aftershock: {badge: 'DASH MINE', drawing:
    `${marine(34,42,0,true)}<path stroke-width=".9" stroke-dasharray="4 3" d="M48 42H106"/>${marine(118)}${burst(46,42,22)}<circle cx="46" cy="42" r="4" fill="currentColor" stroke="none"/>${enemies([70,22],[68,62])}${arrow(76,18,-25,12)}${arrow(74,66,25,12)}`},
  'reactor-cascade': {badge: '36 CASCADE', drawing:
    `${marine(26)}<path stroke="${FLAME}" stroke-width="3" d="M42 43H90"/>${fallen(102,43)}${burst(102,43,30)}${enemies([126,22,200],[134,56,160],[80,64,30])}${bolt(102,43,126,22,2)}${bolt(102,43,134,56,2)}`},

  /* Recovery */
  'breach-harvest': {badge: '+4 ARMOR', drawing:
    `${marine(34)}${tracer(50,43,82,43)}${fallen(94,43)}${wall(118,16,118,70)}${impact(112,43,8)}<path stroke-width="1" stroke-dasharray="3 3" d="M92 30Q66 12 42 26"/>${armorPlate(34,20,1.2)}${label(144,46,'≤ 4.5 m / slam','start')}`},
  'phase-drain': {badge: '+5 ARMOR', drawing:
    `<path class="shape-fill" stroke-width=".8" stroke-opacity=".5" d="M36 35H122V51H36Z"/>${marine(34,43,0,true)}${enemies([76,43],[102,43])}${marine(136)}${armorPlate(136,20,1.2)}<path stroke-width="1" stroke-dasharray="3 3" d="M78 30Q106 14 130 22"/>`},
  'adrenaline-surge': {badge: '+6 · +35% SPD', drawing:
    `${marine(36)}${tracer(52,43,100,43)}${enemies([114,43])}${impact(114,43,10)}<path stroke-width="1" d="M108 26l4-4 4 3 4-4"/>${armorPlate(36,20,1.1)}${arrow(18,54,180,14)}${label(114,68,'recovery hit')}`},
  'siphon-shells': {badge: '+2 ARMOR', drawing:
    `${marine(40)}${tracer(56,43,114,43)}${enemies([128,43])}${flame(124,30,.6)}${frozen(128,43)}<path stroke-width="1" stroke-dasharray="3 3" d="M126 58Q90 76 56 56"/><path fill="currentColor" stroke="none" d="M61 52 54 54 59 60Z"/>${armorPlate(40,22,1.1)}`},
  'combat-medic': {badge: 'RELOAD +2 HP', drawing:
    `${marine(56)}${cycle(56,42,15)}${magazine(98,42,4)}${arrow(110,42,0,20)}${medCross(144,42,1.6)}${label(144,66,'≤ 12 / room')}`},
  'reactive-barrier': {badge: '20 BLAST', drawing:
    `${burst(96,42,28)}${marine(96)}${enemies([140,42],[86,14,90],[70,66,-45])}${hostileArrow(132,30,200,18)}${impact(108,38,4)}${arrow(126,42,0,8)}`},
  'salvage-engine': {badge: '6TH → GRENADE', drawing:
    `${marine(30)}${grenadeAt(30,62)}<path stroke-width="1" stroke-dasharray="2 3" d="M44 38Q76 10 104 34"/>${burst(112,40,16)}${fallen(112,40)}${counter(80,64,6,6)}<path stroke-width="1" stroke-dasharray="3 3" d="M140 64Q160 40 150 22"/>${grenadeAt(152,16)}`},
  'blood-capacitor': {badge: '+24 NEXT', drawing:
    `${marine(30)}${medCross(30,18,1)}<path stroke="${FLAME}" stroke-width="3" d="M46 43H130"/><circle cx="130" cy="43" r="3" fill="${FLAME_CORE}" stroke="none"/>${enemies([146,43])}${impact(146,43,12)}${arrow(38,18,0,14)}<circle cx="64" cy="18" r="5" fill="${FLAME_CORE}" stroke="${FLAME}"/>`},
  'shock-absorber': {badge: 'FREEZE · LAUNCH', drawing:
    `${marine(60)}${armorPlate(60,22,1.1)}<path stroke="#ff6f57" stroke-width="1.2" d="M56 18l3 3-2 3 3 3"/>${burst(60,44,22)}${enemies([110,24],[118,50],[94,68],[146,36])}${frozen(110,24)}${frozen(118,50)}${arrow(122,20,-15,12)}${arrow(128,50,15,12)}`},
};

/** Mechanic-matched fallback for any boon without an authored schematic. */
const familySchematics: Readonly<Record<BoonFamily, Schematic>> = {
  Kinetic: {badge: 'KINETIC', drawing: `${marine(30)}${tracer(46,43,108,43,2)}${enemies([120,43])}${impact(120,43,10)}${arrow(130,43,0,26)}`},
  Cryo: {badge: 'CRYO', drawing: `${marine(30)}${tracer(46,43,104,43)}${enemies([118,43])}${frozen(118,43)}${chillPips(118,56,2)}${shard(146,32)}${shard(150,54)}`},
  Reactor: {badge: 'REACTOR', drawing: `${marine(30)}${tracer(46,43,104,43)}${enemies([118,43])}${flame(118,31,.8)}${bolt(126,40,160,26)}${enemies([168,26])}`},
  Recovery: {badge: 'RECOVERY', drawing: `${marine(60)}${medCross(100,30,1.4)}${armorPlate(124,30,1.2)}<path stroke-width="1" stroke-dasharray="3 3" d="M96 44Q80 58 68 50"/>`},
};

/**
 * Single upgraded diagram for a boon card face. Standard augments show the
 * augmented ability with a corner chip; transformative augments show their
 * "after" state with a TRANSFORM pill; weapon and passive boons get a
 * dedicated ballistic blueprint.
 */
export function boonSchematic(mutationId: string, rig?: RigId): string {
  const mutation = MUTATION_CATALOG[mutationId as keyof typeof MUTATION_CATALOG];
  const name = mutation?.name ?? mutationId;
  const aria = mutation ? `${mutation.name}: ${mutation.whatChanges ?? mutation.description}` : name;
  const data = `class="boon-blueprint" data-schematic="${escapeHtml(mutationId)}"`;
  const change = transformations[mutationId as AugmentId];
  if (change) {
    return renderVignette({label: aria, drawing: stage(change.after.drawing) + badge('TRANSFORM', 'transform')}, data);
  }
  const augment = augmentSchematics[mutationId as AugmentId];
  if (augment) {
    const {badge: chip, drawing} = augment(rig ?? mutation?.rig ?? 'breacher');
    return renderVignette({label: aria, drawing: stage(drawing) + badge(chip)}, data);
  }
  const authored = weaponSchematics[mutationId];
  const schematic = authored ?? familySchematics[mutation?.family ?? 'Kinetic'];
  return renderVignette({label: aria, drawing: stage(schematic.drawing) + badge(schematic.badge)}, data);
}
