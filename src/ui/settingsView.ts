import {GRAPHICS_OPTION_LABELS} from '../render/graphicsOptions';
import type {AudioPreferences} from '../game/audio/preferences';
import type {UiPreferences} from './settings';
import {graphicsChoices} from './settings';
import './styles/settings.css';

const escape = (text: string): string => text.replace(/[&<>"']/g, character => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[character]!));
const percent = (value: number) => `${Math.round(value * 100)}%`;
/** Short console labels; the hint survives only as a native hover title. */
const playerOptions: Record<string, {label:string;hint:string}> = {
  bloom:{label:'Bloom',hint:'Soft glow around bright lights and energy.'},
  ambientOcclusion:{label:'Contact shadows',hint:'Darkens where objects meet the floor.'},
  lensEffects:{label:'Film grain',hint:'Edge shading, film grain and color fringe.'},
  distortion:{label:'Heat ripples',hint:'Bends the view around heat and explosions.'},
  atmosphere:{label:'Mist',hint:'Environmental particles and light shafts.'},
  dynamicLights:{label:'Combat lights',hint:'Weapons and abilities light nearby surfaces.'},
  shadows:{label:'World shadows',hint:'Lower quality draws simpler shadows.'},
  resolutionScale:{label:'Resolution scale',hint:'Lower values improve speed at reduced detail.'},
  screenShake:{label:'Camera shake',hint:'Shake, recoil and brief camera zooms.'},
  flashIntensity:{label:'Flash intensity',hint:'Brightness of damage and explosion flashes.'},
  stylizedShading:{label:'Stylized shading',hint:'Broad value bands and restrained surface detail.'},
  inkOutlines:{label:'Ink outlines',hint:'Contours help separate actors and ship surfaces.'},
  adaptiveResolution:{label:'Adaptive res',hint:'Adjusts image resolution to keep combat responsive.'},
};
type OptionCopy = Readonly<{label?: string; hint?: string}>;
/** Additive renderer metadata is optional; every new key still has readable copy. */
export function graphicsOptionCopy(key: string, metadata?: OptionCopy): {label: string; hint: string} {
  const copy = playerOptions[key] ?? metadata ?? (GRAPHICS_OPTION_LABELS as unknown as Record<string, OptionCopy>)[key];
  const words = key.replace(/[_-]+/g, ' ').replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
  return {
    label: typeof copy?.label === 'string' && copy.label.trim() ? copy.label : words.replace(/^./, character => character.toUpperCase()),
    hint: typeof copy?.hint === 'string' && copy.hint.trim() ? copy.hint : 'Adjust this rendering effect.',
  };
}

const idFor = (key: string) => `setting-${key.replace('.', '-')}`;
function slider(key: string, label: string, value: number, {minimum = 0, id = idFor(key), hint = ''} = {}): string {
  return `<input id="${id}" data-setting="${key}" type="range" min="${minimum}" max="100" step="1" value="${Math.round(value * 100)}" aria-label="${escape(label)}"${hint ? ` title="${escape(hint)}"` : ''}><output ${key === 'master' ? 'id="volume-value" ' : ''}for="${id}">${percent(value)}</output>`;
}
function choice(key: string, label: string, value: string, choices: readonly (readonly [string, string])[], hint = ''): string {
  const id = idFor(key);
  return `<div class="settings-row"><label for="${id}"${hint ? ` title="${escape(hint)}"` : ''}>${escape(label)}</label><select id="${id}" data-setting="${key}">${choices.map(([option, text]) => `<option value="${escape(option)}"${option === value ? ' selected' : ''}>${escape(text)}</option>`).join('')}</select></div>`;
}
function pill(key: string, label: string, value: boolean, hint = ''): string {
  const id = idFor(key);
  return `<label class="settings-switch" for="${id}"${hint ? ` title="${escape(hint)}"` : ''}><span>${escape(label)}</span><span class="settings-toggle"><input id="${id}" data-setting="${key}" type="checkbox" aria-label="${escape(label)}"${value ? ' checked' : ''}><span class="settings-toggle__track" aria-hidden="true"></span></span></label>`;
}
function graphicsControl(key: string, value: unknown): string {
  const {label, hint} = graphicsOptionCopy(key);
  if (typeof value === 'boolean') return pill(`graphics.${key}`, label, value, hint);
  if (typeof value === 'number') return `<div class="settings-row"><label for="${idFor(`graphics.${key}`)}" title="${escape(hint)}">${escape(label)}</label><div class="settings-range">${slider(`graphics.${key}`, label, value, {minimum: key === 'resolutionScale' ? 50 : 0, hint})}</div></div>`;
  const options = [...new Set([...graphicsChoices(key), ...(typeof value === 'string' ? [value] : [])])];
  return choice(`graphics.${key}`, label, String(value), options.map(option => [option, key === 'inkOutlines' && option === 'silhouette' ? 'Silhouettes' : option.replace(/[_-]/g, ' ').replace(/^./, character => character.toUpperCase())] as const), hint);
}

const COMPACT_ORDER = ['shadows', 'resolutionScale', 'screenShake', 'flashIntensity', 'inkOutlines'];
const SWITCH_ORDER = ['bloom', 'ambientOcclusion', 'lensEffects', 'distortion', 'atmosphere', 'dynamicLights', 'stylizedShading', 'adaptiveResolution'];
const ranked = (order: readonly string[]) => ([a]: [string, unknown], [b]: [string, unknown]) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99);

/** Four primary controls stay visible; every renderer and HUD option sits one native disclosure away. */
export function renderSettings({state, sound, reducedMotion}: {state: UiPreferences; sound: AudioPreferences; reducedMotion: boolean}): string {
  const graphics = Object.entries(state.graphics) as [string, unknown][];
  const compact = graphics.filter(([, value]) => typeof value !== 'boolean').sort(ranked(COMPACT_ORDER)).map(([key, value]) => graphicsControl(key, value));
  compact.push(choice('combatTextDensity', 'Damage numbers', state.combatTextDensity === 'reduced' ? 'reduced' : 'full', [['full', 'Full'], ['reduced', 'Reduced']], 'Reduced hides status chips and small ticks; totals and kills remain.'));
  const switches = graphics.filter(([, value]) => typeof value === 'boolean').sort(ranked(SWITCH_ORDER)).map(([key, value]) => graphicsControl(key, value));
  switches.push(
    pill('radar', 'Threat radar', state.radar, 'Compact tactical room display.'),
    pill('combatText', 'Combat text', state.combatText, 'Damage numbers and status callouts.'),
    pill('hints', 'Hints', state.hints !== false, 'Contextual first-use controls during your first expedition.'),
    pill('masteryHints', 'Mastery hints', state.masteryHints !== false, 'Show each rig’s combat prompt again.'),
  );
  return `<div class="system-settings" data-ui-settings>
    <div class="settings-primary-grid">
      <div class="settings-field"><label for="quality">Graphics quality</label><select id="quality" data-setting="tier" title="High adds visual detail. Low favors speed. Resets advanced graphics."><option value="high"${state.tier === 'high' ? ' selected' : ''}>High</option><option value="low"${state.tier === 'low' ? ' selected' : ''}>Low</option></select></div>
      <div class="settings-field"><label for="master-volume">Master volume</label><div class="settings-range">${slider('master', 'Master volume', sound.master, {id: 'master-volume'})}<button id="sound" type="button" class="secondary settings-mute" aria-label="Mute sound" aria-pressed="${sound.muted}">${sound.muted ? 'Unmute' : 'Mute'}</button></div></div>
      <div class="settings-field"><label for="${idFor('music')}">Music</label><div class="settings-range">${slider('music', 'Music', state.music)}</div></div>
      <div class="settings-field"><label for="${idFor('effects')}">Sound effects</label><div class="settings-range">${slider('effects', 'Sound effects', state.effects)}</div></div>
    </div>
    <details class="settings-advanced"><summary>Advanced graphics &amp; HUD</summary><div class="settings-advanced-body">
      <div class="settings-compact-grid">${compact.join('')}</div>
      <div class="settings-switch-grid">${switches.join('')}</div>
      <div class="settings-advanced-footer"><p class="settings-motion-note" data-reduced-motion${reducedMotion ? '' : ' hidden'}>Reduced motion active · shake and flashes off.</p><a class="settings-credits" href="${import.meta.env.BASE_URL}audio-credits.html" target="_blank" rel="noopener">Audio Credits <span aria-hidden="true">↗</span></a></div>
    </div></details>
  </div>`;
}
