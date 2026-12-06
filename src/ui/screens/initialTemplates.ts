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

/** Self-contained front door, with one native action per menu row. */
export function titleScreen(game: DepthGame, settings: string, settingsOpen: boolean, creditsOpen: boolean, controlsOpen = false, continuation?: ContinueSummary | null): string {
  const drawer = settingsOpen || creditsOpen || controlsOpen;
  return `<main class="title-screen screen-enter ${drawer?'drawer-open':''}" data-menu-presentation="rendered">${titleKeyArt()}
    <div class="title-copy"><div class="edition"><i></i> COLONY VESSEL / EMERGENCY WAKE</div><h1 aria-label="Containment Depth"><span class="title-seal" aria-hidden="true"><i></i><i></i><i></i></span><span class="title-word">CONTAINMENT</span><span class="title-depth"><i></i><b>DEPTH</b><i></i></span></h1><p class="premise">A silent ship. A single human signal.<br>Restore the uplink. Warn New Earth.</p>
    <nav class="menu-buttons" aria-label="Main menu"><button class="primary menu-start" id="start"><span class="menu-index">01</span><span><small>BEGIN EXPEDITION</small>Wake up</span>${arrow()}</button>${game.canContinue?`<button class="secondary menu-continue" id="continue"><span class="menu-index">02</span><span><b>Continue expedition</b><small>${continuation?`${escapeHtml(continuation.rig)} · Sector ${serial(continuation.sector)} / ${continuation.total} · ${continuation.boons} boons`:'Last saved choice or room boundary'}</small></span>${arrow()}</button>`:''}<div class="title-utilities"><button id="settings" class="menu-utility" aria-expanded="${settingsOpen}">${icon('settings')}<span>Settings</span></button><button id="controls" class="menu-utility" aria-expanded="${controlsOpen}">${icon('loadout')}<span>Controls</span></button><button id="menu-credits" class="menu-utility" aria-expanded="${creditsOpen}">${icon('check')}<span>Credits</span></button></div></nav>
    <div class="title-version"><span class="systems-dot"></span> SHIP SYSTEMS / AWAITING OPERATOR <span>BUILD ${version} · KEYBOARD & MOUSE</span></div></div>
    ${settingsOpen?`<aside class="title-drawer configuration-drawer" aria-label="Settings"><div class="drawer-heading"><div>${tag('SHIP SYSTEMS')}<h2>Configuration</h2></div><button id="close-drawer" class="secondary">Close</button></div>${settings}</aside>`:''}
    ${controlsOpen?`<aside class="title-drawer controls-drawer" aria-label="Controls"><div class="drawer-heading"><div>${tag('OPERATOR REFERENCE')}<h2>Keyboard & mouse</h2></div><button id="close-drawer" class="secondary">Close</button></div>${controlsScreen()}</aside>`:''}
    ${creditsOpen?`<aside class="title-drawer credits-drawer" aria-label="Credits"><div class="drawer-heading"><div>${tag('ORIGINAL EXPEDITION')}<h2>Transmission credits</h2></div><button id="close-credits" class="secondary">Close</button></div><p>Containment / Depth</p><p>An original desktop action expedition.</p><p>Marine, arsenal, ship set and rendered interface art: original Containment artwork, MIT. Key art staged from the K10 Crown–keel marine and E9 ship kit. Retained character animation attribution remains in the model credits.</p><p>Typography: Barlow and Barlow Condensed by Jeremy Tribby, licensed under SIL Open Font License 1.1.</p><a href="${import.meta.env.BASE_URL}fonts/OFL.txt" target="_blank" rel="noopener">Font license <span aria-hidden="true">↗</span></a><br><a href="${import.meta.env.BASE_URL}asset-credits.html" target="_blank" rel="noopener">Model & animation credits <span aria-hidden="true">↗</span></a><br><a href="${import.meta.env.BASE_URL}audio-credits.html" target="_blank" rel="noopener">Audio credits <span aria-hidden="true">↗</span></a></aside>`:''}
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
  return `<div class="controls-reference"><section class="keyboard-diagram">${tag('LEFT HAND / MOVE & SYSTEMS')}<div class="keyboard-drawing" role="img" aria-label="Keyboard controls. Escape pauses, 1 to 5 select weapons, Q tactical, W A S D move, E medkit, R reload, F power, G grenade, Shift dash, V overdrive, Space aim-assisted fire.">${drawn}</div></section><section class="mouse-reference">${tag('RIGHT HAND / AIM & FIRE')}<div class="mouse-diagram"><svg viewBox="0 0 120 160" role="img" aria-label="Mouse. Move to aim, left button to fire."><path d="M26 66V45a34 34 0 0 1 68 0v55a34 34 0 0 1-68 0Z"/><path d="M60 12v54H26M60 66h34"/><rect x="54" y="30" width="12" height="23" rx="6"/><path class="mouse-left" d="M30 61V45a30 30 0 0 1 25-30v46Z"/></svg><div><b>Move mouse <span>Aim</span></b><b>Left button <span>Fire weapon</span></b></div></div><dl class="menu-controls"><div><dt><kbd>Tab</kbd></dt><dd>Navigate menu controls</dd></div><div><dt><kbd>Enter</kbd> <kbd>Space</kbd></dt><dd>Activate focused control</dd></div><div><dt><kbd>Esc</kbd></dt><dd>Pause / resume</dd></div></dl></section></div><p class="screen-footnote controls-footnote">Letter and number shortcuts use physical US keyboard positions on every layout. Weapon reserves replenish during combat and refill between rooms. Overdrive charge persists between rooms.</p>`;
}

export function systemScreen(title: string, message: string, action?: {id: string; label: string}): string {
  return `<section class="panel system-panel" role="status">${icon('warning')}${tag('SHIP SYSTEMS')}<h2>${escapeHtml(title)}</h2><p>${escapeHtml(message)}</p>${action?`<button class="primary" id="${escapeHtml(action.id)}">${escapeHtml(action.label)}</button>`:''}</section>`;
}
