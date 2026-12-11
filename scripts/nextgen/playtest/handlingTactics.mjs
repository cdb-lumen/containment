// Bot tactics for Amplifier handling forms (docs/nextgen/02-DIVISION-PROTOCOL.md, "Handling variants").
// The policy asks these hooks at fixed points; each Division file answers only for its own cards and returns undefined otherwise,
// so a build with no forms behaves exactly as before. `s` is the perceived bot state (s.build.handlingVariants holds the forms).
import * as ordnanceCryo from './handling/ordnanceCryo.mjs';
import * as thermalGrid from './handling/thermalGrid.mjs';

import * as logistics from './handling/logistics.mjs';
import {tuning} from './handling/context.mjs';

const MODULES = [ordnanceCryo, thermalGrid, logistics];
const first = (hook, ...args) => {
  for (const module of MODULES) {
    const answer = module[hook]?.(...args);
    if (answer !== undefined) return answer;
  }
  return undefined;
};
export const formOf = (s, id) => s.build?.handlingVariants?.[id];

/** A deliberate dash endpoint (a point or an enemy to dash toward), asked after the Logistics dash. */
export const handlingDash = s => first('dash', s);
/** A replacement aim target ({x, y} point or an enemy) for the current shot or throw, or undefined to keep `target`. */
export const handlingAim = (s, target) => {
  const followUps = [];
  if (formOf(s, 'phase-drain') === 'b' && s.supportReturnMark?.remainingMs > 0) {
    // Follow up only when the mark is no farther than the shot the bot would take anyway: chasing a farther mark
    // through nearer attackers cost a third more damage per room for the same armor (round-28 forced-B cohorts).
    const near = e => !target || target.x === undefined || Math.hypot(s.player.x-e.x,s.player.y-e.y) <= Math.hypot(s.player.x-target.x,s.player.y-target.y) + 40;
    followUps.push({mark:s.supportReturnMark, target:s.supportReturnMark.id, eligible:near});
  }
  if (formOf(s, 'adrenaline-surge') === 'a') {
    const range = tuning(s, 'adrenaline-surge')?.range ?? 0;
    for (const mark of s.supportRiposteMarks ?? []) {
      if (!mark.clear) continue;
      followUps.push({mark, target:mark.id, eligible:e => Math.hypot(s.player.x-e.x,s.player.y-e.y)<=range});
    }
  }
  if (followUps.length && formOf(s, 'shattershot') === 'a' && s.focusBreakMark) {
    followUps.push({mark:s.focusBreakMark, target:s.focusBreakMark.target, eligible:e => e.chilled});
  }
  let next, deadline = Infinity;
  for (const followUp of followUps) {
    if (!followUp?.mark) continue;
    const {mark, eligible} = followUp;
    if (!(mark.remainingMs > 0 && mark.remainingMs < deadline)) continue;
    const enemy = s.enemies.find(e => e.id === followUp.target && e.visible && e.clear &&
      !e.arrivalProtected && e.vulnerable !== false && eligible(e));
    if (enemy) { next = enemy; deadline = mark.remainingMs; }
  }
  return next ?? first('aim', s, target);
};
/** A weapon to hold instead of `desired` (for example a deliberate swap), or undefined. */
export const handlingWeapon = (s, desired, target) => first('weapon', s, desired, target);
/** A movement candidate from s.candidates (must be legal) instead of `movement`, or undefined. */
export const handlingMove = (s, movement) => first('move', s, movement);
/** May add or remove action keys in place (for example 'g' for a grenade with a lined-up file). Returns nothing. */
export const handlingKeys = (s, keys) => { for (const module of MODULES) module.keys?.(s, keys); };

const hashText = text => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
/** The form the bot takes when it claims Amplifier `id`: forced by --forms, else the Division file's choice, else a stable
 *  per-seed coin so cohorts see both forms. */
export function chooseHandlingForm(id, build, seed, forced) {
  if (forced === 'a' || forced === 'b') return forced;
  const chosen = first('choose', id, build);
  if (chosen === 'a' || chosen === 'b') return chosen;
  return (hashText(`${seed >>> 0}:${id}`) & 1) ? 'b' : 'a';
}

/** The bot's Module decision. `handling` is game.moduleHandling(key) plus the Cache `depth` and the target's current `targetLevel`.
 *  Exchange: keep the level of a fresh early target, else take the named Amplifier in its usual form.
 *  Refit: --forms forces that form (a switch when the held form differs). Otherwise a stable coin per (seed, card, Module depth)
 *  switches about half of refits; a legacy card (no form) either adopts its usual form or stays Original. */
export function chooseModuleDecision(handling, build, seed, forced) {
  if (!handling) return undefined;
  if (handling.kind === 'exchange') {
    if (handling.targetLevel < 2 && handling.depth < 13) return 'level';
    return chooseHandlingForm(handling.amplifier, build, seed, forced);
  }
  if (handling.canKeep === false && handling.current) return handling.current === 'a' ? 'b' : 'a';
  if (handling.canKeep === false) return chooseHandlingForm(handling.amplifier, build, seed, forced);
  if (forced === 'a' || forced === 'b') return forced;
  // A high FNV bit: the low bit only tracks the parity of the text's characters.
  const change = (hashText(`${seed >>> 0}:${handling.amplifier}:${handling.depth}:refit`) >>> 16) & 1;
  if (handling.current === null) return change ? chooseHandlingForm(handling.amplifier, build, seed) : 'original';
  return change ? (handling.current === 'a' ? 'b' : 'a') : handling.current;
}
