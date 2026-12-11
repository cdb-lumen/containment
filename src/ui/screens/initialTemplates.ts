import {fieldRecordTotals, type FieldRecord} from '../fieldRecord';
import type {DepthGame} from '../../DepthGame';
import {icon} from '../icons';
import {titleKeyArt} from './title/keyArt';
import {version} from '../../../package.json';

/** Initial title/recovery UI stays independent of the run-screen chunk. */
export const escapeHtml = (value: unknown): string => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
const tag=(text:string)=>`<span class="eyebrow">${text}</span>`;
const arrow=()=>icon('arrow','screen-arrow');
const serial=(value:number)=>String(value).padStart(2,'0');

export type ContinueSummary = Readonly<{rig: string; sector: number; total: number; boons: number; phase: string}>;

const drawerHeading=(title:string,close='close-drawer')=>`<div class="drawer-heading"><h2>${title}</h2><button id="${close}" class="secondary">Close</button></div>`;

/** Self-contained front door, with one native action per menu row. */
export function titleScreen(game: DepthGame, settings: string, settingsOpen: boolean, creditsOpen: boolean, controlsOpen = false, continuation?: ContinueSummary | null, fieldRecord?: FieldRecord): string {
  const drawer = settingsOpen || creditsOpen || controlsOpen;
  const base = import.meta.env.BASE_URL;
  return `<main class="title-screen screen-enter ${drawer?'drawer-open':''}" data-menu-presentation="rendered">${titleKeyArt()}
    <div class="title-copy"><h1 aria-label="Containment Depth"><span class="title-seal" aria-hidden="true"><i></i><i></i><i></i></span><span class="title-word">CONTAINMENT</span><span class="title-depth"><i></i><b>DEPTH</b><i></i></span></h1><p class="premise">Restore the uplink. Warn New Earth.</p>
    <nav class="menu-buttons" aria-label="Main menu"><button class="primary menu-start" id="start"><span>Start expedition</span>${arrow()}</button>${game.canContinue?`<button class="secondary menu-continue" id="continue"><span><b>Continue</b><small>${continuation?`${escapeHtml(continuation.rig)} · Sector ${serial(continuation.sector)}/${continuation.total}`:'Last checkpoint'}</small></span>${arrow()}</button>`:''}<div class="title-utilities"><button id="settings" class="menu-utility" aria-expanded="${settingsOpen}">${icon('settings')}<span>Settings</span></button><button id="controls" class="menu-utility" aria-expanded="${controlsOpen}">${icon('keyboard')}<span>Controls</span></button><button id="menu-credits" class="menu-utility" aria-expanded="${creditsOpen}">${icon('credits-info')}<span>Credits</span></button></div></nav>
    ${fieldRecord?.runs?`<p class="title-field-record">${fieldRecordTotals(fieldRecord)} · Deepest sector ${fieldRecord.bestSector}</p>`:''}
    <span class="title-version">v${version}</span></div>
    ${settingsOpen?`<aside class="title-drawer configuration-drawer" aria-label="Settings">${drawerHeading('Settings')}${settings}</aside>`:''}
    ${controlsOpen?`<aside class="title-drawer controls-drawer" aria-label="Controls">${drawerHeading('Controls')}${controlsScreen()}</aside>`:''}
    ${creditsOpen?`<aside class="title-drawer credits-drawer" aria-label="Credits">${drawerHeading('Credits','close-credits')}<p><b>Containment / Depth</b> · Original desktop action expedition (MIT).</p><p>Typography: Barlow &amp; Barlow Condensed (SIL OFL 1.1).</p><div class="credits-links"><a href="${base}fonts/OFL.txt" target="_blank" rel="noopener">Font license <span aria-hidden="true">↗</span></a><a href="${base}asset-credits.html" target="_blank" rel="noopener">Model &amp; animation <span aria-hidden="true">↗</span></a><a href="${base}audio-credits.html" target="_blank" rel="noopener">Audio <span aria-hidden="true">↗</span></a></div></aside>`:''}
  </main>`;
}

export function controlsScreen(): string {
  // Quarter-unit spans reproduce the physical left-hand stagger; unlabeled keys are dimmed context.
  const rows: ReadonlyArray<ReadonlyArray<readonly [string, string, number]>> = [
    [['ESC','Pause',4],['1–5','Weapons',20]],
    [['TAB','',6],['Q','Tactical',4],['W','Move',4],['E','Medkit',4],['R','Reload',4],['T','',4]],
    [['CAPS','',7],['A','Move',4],['S','Move',4],['D','Move',4],['F','Power',4],['G','Grenade',4]],
    [['SHIFT','Dash',9],['Z','',4],['X','',4],['C','',4],['V','Overdrive',4]],
    [['CTRL','',5],['ALT','',5],['SPACE','Aim-assisted fire',18]],
  ];
  const slug=(key:string)=>key==='SHIFT'?'shift':key==='SPACE'?'space':key==='ESC'?'escape':key==='1–5'?'weapons':key.toLowerCase();
  const drawn=rows.map((row,index)=>row.map(([key,label,span])=>label
    ?`<div class="drawn-key key-${slug(key)}" style="--key-span:${span};--key-row:${index+1}"><kbd>${key}</kbd><span>${label}</span></div>`
    :`<div class="drawn-key key-ghost" aria-hidden="true" style="--key-span:${span};--key-row:${index+1}"><kbd>${key}</kbd></div>`).join('')).join('');
  const mouse=`<svg viewBox="0 0 120 160" role="img" aria-label="Mouse. Move to aim, left button to fire.">
    <path class="mouse-aim" d="M16 26Q60 -2 104 26"/><path class="mouse-aim-head" d="m10 20 6 6-8 2M110 20l-6 6 8 2"/>
    <path class="mouse-body" d="M60 34C38 34 28 52 28 76v40c0 22 14 38 32 38s32-16 32-38V76c0-24-10-42-32-42Z"/>
    <path class="mouse-left" d="M58 36C40 37 30 53 30 76v4c9 3 18 4 28 4Z"/>
    <path class="mouse-split" d="M60 36v48M29 80q31 8 62 0"/>
    <rect class="mouse-wheel" x="55" y="50" width="10" height="22" rx="5"/><path class="mouse-wheel-ridge" d="M57 57h6M57 61h6M57 65h6"/>
  </svg>`;
  return `<div class="controls-reference"><section class="keyboard-diagram">${tag('MOVE & SYSTEMS')}<div class="keyboard-drawing" role="img" aria-label="Keyboard controls. Escape pauses, 1 to 5 select weapons, Q tactical, W A S D move, E medkit, R reload, F power, G grenade, Shift dash, V overdrive, Space aim-assisted fire.">${drawn}</div></section><section class="mouse-reference">${tag('AIM & FIRE')}<div class="mouse-diagram">${mouse}<div><b>Move mouse <span>Aim</span></b><b>Left button <span>Fire weapon</span></b></div></div></section><div class="controls-bar"><kbd>Tab</kbd> Navigate · <kbd>Enter / Space</kbd> Confirm · <kbd>Esc</kbd> Pause</div></div>`;
}

export function systemScreen(title: string, message: string, action?: {id: string; label: string}): string {
  return `<section class="panel system-panel" role="status">${icon('warning')}<h2>${escapeHtml(title)}</h2><p>${escapeHtml(message)}</p>${action?`<button class="primary" id="${escapeHtml(action.id)}">${escapeHtml(action.label)}</button>`:''}</section>`;
}
