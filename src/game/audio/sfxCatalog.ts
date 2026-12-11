import { COMBAT_SFX_CLIPS, ELEMENTAL_SFX_MAP, IMPACT_SFX_MAP } from './catalogs/combatSfx';
import { ABILITY_SFX_CLIPS, resolveAbilityLoopSfx, resolveAbilitySfx, rigAbilityIds, rigClipIds } from './catalogs/abilitySfx';
import { ALERT_SFX_MAP, CREATURE_ALERT_SFX_CLIPS, resolveEnemySfx } from './catalogs/creatureAndAlertSfx';
import { ENVIRONMENT_SFX_MAP, ENVIRONMENT_UI_SFX_CLIPS, UI_SFX_MAP } from './catalogs/environmentAndUiSfx';
import type { SfxClipSpec } from './sfxCatalogTypes';

export type { DspPreset, SfxClipSpec, SfxTier } from './sfxCatalogTypes';
export {
  IMPACT_SFX_MAP,
  ELEMENTAL_SFX_MAP,
  resolveAbilitySfx,
  resolveAbilityLoopSfx,
  rigAbilityIds, rigClipIds,
  resolveEnemySfx,
  ALERT_SFX_MAP,
  UI_SFX_MAP,
  ENVIRONMENT_SFX_MAP,
};

/** Master catalog of all ElevenLabs-authored SFX and ship room ambiences. */
export const ALL_SFX_CLIPS: readonly SfxClipSpec[] = Object.freeze([
  ...COMBAT_SFX_CLIPS,
  ...ABILITY_SFX_CLIPS,
  ...CREATURE_ALERT_SFX_CLIPS,
  ...ENVIRONMENT_UI_SFX_CLIPS,
]);

const byId = new Map<string, SfxClipSpec>();
for (const clip of ALL_SFX_CLIPS) {
  if (byId.has(clip.id)) throw new Error(`Duplicate SFX clip id: ${clip.id}`);
  byId.set(clip.id, clip);
}

export const SFX_BY_ID: ReadonlyMap<string, SfxClipSpec> = byId;

/** Startup UI cues warmed immediately during unlock so menus are instant. */
export const STARTUP_UI_CLIP_IDS: readonly string[] = Object.freeze(
  ENVIRONMENT_UI_SFX_CLIPS.filter((clip) => clip.bus === 'ui').map((clip) => clip.id),
);

/** Core combat, contact, enemy, alert and heartbeat clips warmed before first combat frame. */
export const COMBAT_CORE_CLIP_IDS: readonly string[] = Object.freeze([
  ...COMBAT_SFX_CLIPS.map((clip) => clip.id),
  ...CREATURE_ALERT_SFX_CLIPS.map((clip) => clip.id),
  'system-heartbeat',
]);
