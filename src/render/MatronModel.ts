import * as T from 'three';
import type { AbilityElement } from '../game/abilities/contract';
import { BOSS_BODIES } from '../game/enemies/bossDefinitions';
import { ENEMIES } from '../game/enemies/catalog';
import { afflictionEffects, NO_AFFLICTION } from './afflictions';
import { originalCreatureEmission } from './OriginalCreatureAnatomy';
import { instantiateAsset } from './assets';
import { colliderDebug, type ActorModel } from './models';
import { AuthoredMotionPlayer } from './motion/AuthoredMotion';
import { BroodHitLayer, broodMovingHitBank, preImpactSeconds } from './motion/AuthoredEnemyMotion';
import type { EnemyAttackPhase } from './motion/EnemyMotion';
import { actorSurface } from './vfx/ActorSurface';

const radius = BOSS_BODIES.matron.radius / 32;
const BITE_CONTACT = .38, BITE_END = .68;
type Fit = {scale: number; origin: T.Vector3; height: number};
const fits = new WeakMap<T.BufferGeometry, Fit>();

function fitToFootprint(skin: T.Object3D): Fit {
  const meshes: T.Mesh[] = [];
  skin.traverseVisible(obj => { if (obj instanceof T.Mesh) meshes.push(obj); });
  const key = meshes[0].geometry;
  const cached = fits.get(key);
  if (cached) return cached;
  skin.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(skin, true);
  const center = bounds.getCenter(new T.Vector3());
  center.y = bounds.min.y;
  const p = new T.Vector3();
  let reach = 0;
  for (const mesh of meshes) {
    for (let i = 0; i < mesh.geometry.getAttribute('position').count; i++) {
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
      reach = Math.max(reach, Math.hypot(p.x - center.x, p.z - center.z));
    }
  }
  const scale = radius / reach;
  const fit = {scale, origin: center.multiplyScalar(-scale), height: (bounds.max.y - bounds.min.y) * scale};
  fits.set(key, fit);
  return fit;
}

/** Native clocks drive poses. Bone/socket queries are presentation only. */
export function matronModel(): ActorModel {
  const {root: skin, clips, materials} = instantiateAsset('matron');
  const root = new T.Group(), body = new T.Group();
  root.name = 'alien-carrier';
  root.userData.matron = true;
  root.userData.colliderRadius = radius;
  root.add(body);
  body.add(skin);
  const mixer = new T.AnimationMixer(skin);
  // The shared facade prepares the m10-hit namespace as an additive layer.
  const latest = new Map(clips.map(clip => [clip.name, clip]));
  const takes = [...latest.values()].map(clip => {
    if (!/^hit-(front|left|right)$/.test(clip.name)) return clip;
    const take = clip.clone();
    take.name = 'm10-' + clip.name;
    Object.assign(take, { userData: (clip as T.AnimationClip & {userData?: object}).userData });
    return take;
  });
  const thorax = skin.getObjectByName('mantle') ?? skin.getObjectByName('thorax') ?? skin.getObjectByName('chest');
  if (thorax && !takes.some(clip => clip.name === 'm10-hit-front')) {
    const rest = thorax.quaternion;
    const recoil = rest.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0), .07));
    takes.push(new T.AnimationClip('m10-hit-front', 10/60, [
      new T.QuaternionKeyframeTrack(thorax.name+'.quaternion',[0,2/60,10/60],[...rest,...recoil,...rest])
    ]));
  }
  const bank = broodMovingHitBank(takes, skin);
  const player = new AuthoredMotionPlayer(mixer, bank, undefined, skin, true);
  const hits = new BroodHitLayer(player, bank);
  const numberExtra = (name:string, key:string) => {
    const value = (latest.get(name) as (T.AnimationClip & {userData?:Record<string,number>})|undefined)?.userData?.[key];
    return value !== undefined && Number.isFinite(value) && value > 0 ? value : undefined;
  };
  const idleDuration = player.duration('idle') || 1;
  const walkDuration = player.duration('walk') || 1;
  const deathDuration = player.duration('death') || 1;
  const castDuration = player.duration('attack') || 1;
  // The authored brood charge releases at frame 30 of 36, whatever the clip length.
  const attack = latest.get('attack') as (T.AnimationClip & {userData?:{m10Events?:{release?:number}}})|undefined;
  const castRelease = Math.min(castDuration, attack?.userData?.m10Events?.release ?? castDuration * (30/36));
  const deflateDuration = player.duration('brood-deflate');
  const deathHandoff = Math.min(deathDuration, numberExtra('death','m10RagdollHandoff') ?? deathDuration);
  const fit = fitToFootprint(skin);
  skin.scale.setScalar(fit.scale);
  skin.position.copy(fit.origin);
  let strideMetres = ENEMIES.carrier.speed / 32 * walkDuration;
  // The authored walk bank carries its stride; the rig's own node extras are the fallback.
  const authoredStride = numberExtra('walk','m10StrideMetres');
  const walkStride = numberExtra('walk','strideMetres');
  if (authoredStride !== undefined) strideMetres = authoredStride * fit.scale;
  else if (walkStride !== undefined) strideMetres = walkStride * fit.scale;
  else skin.traverse(node => {
    const stride = node.userData.strideMetres;
    if (Number.isFinite(stride) && stride > 0) strideMetres = stride * fit.scale;
  });
  const setColliderDebug = colliderDebug(root, radius);
  const surface = actorSurface(materials);
  const vents = originalCreatureEmission(materials);
  const effects = afflictionEffects(root, radius * 2, fit.height);
  const broodSocket = skin.getObjectByName('socket_brood') ?? skin.getObjectByName('brood_socket');
  const jawSocket = skin.getObjectByName('socket_attack') ?? skin.getObjectByName('jaw_socket');
  const shadowReceivers: T.Mesh[] = [];
  skin.traverse(node => { if (node instanceof T.Mesh && node.receiveShadow) shadowReceivers.push(node); });
  let presentedStrike = false;
  const biteDuration = player.duration('bite');
  const biteImpact = player.graph.clip('bite')?.userData?.m10ImpactSeconds;
  const biteContact = biteDuration && typeof biteImpact === 'number' && biteImpact >= 0 && biteImpact <= biteDuration ? biteImpact / biteDuration : BITE_CONTACT;
  const biteWarning = biteContact === BITE_CONTACT ? BITE_CONTACT : preImpactSeconds(biteContact * biteDuration) / biteDuration;
  let status = NO_AFFLICTION, phase: EnemyAttackPhase = 'approach', progress = 0;
  let broodMs = 0, castTail = 0, deflate = 0, lastTime: number | undefined, gait = 0, idle = 0, flash = 0, dead = false;
  let deathFinished = false, hitAge = Infinity, hitTake = 'm10-hit-front', turnTake = '', turnAge = 0;
  let marineBearing: number | undefined;
  let contact = 0, element = 0, effectStrength = 1;
  const showContact = (kind: AbilityElement) => {
    element = kind === 'cryo' ? 1 : kind === 'pyro' ? 2 : kind === 'arc' ? 3 : 4;
    contact = .36;
  };
  const reset = () => {
    player.reset();
    root.rotation.set(0, 0, 0);
    root.scale.setScalar(1);
    body.rotation.set(0, 0, 0);
    body.position.set(0, 0, 0);
    body.scale.setScalar(1);
    body.visible = true;
    for (const mesh of shadowReceivers) mesh.castShadow = mesh.receiveShadow = true;
    root.userData.visualStatus = undefined;
    root.userData.motionDeathCue = 'none';
    dead = deathFinished = false;
    broodMs = castTail = deflate = gait = idle = flash = progress = contact = element = 0;
    hitAge = Infinity;turnTake = '';turnAge = 0;
    lastTime = undefined;
    marineBearing = undefined;
    status = NO_AFFLICTION;
    phase = 'approach'; presentedStrike = false;
    effects.reset();
    surface.reset();
    vents.reset();
    setColliderDebug(false);
    player.sample('idle', 0, 0);
  };
  return {
    root, body, limbs: [], height: fit.height + .10, groundedDeath: 'authored',
    setColliderDebug, setStageLight: surface.stage, setFlashIntensity: surface.setFlashIntensity,
    strikeLight: surface.strike,
    strikeSocket(out) {
      const socket = broodMs > 0 ? broodSocket : jawSocket;
      if (!socket) return;
      // A stationary child joint can have a moving parent in the sampled clip.
      // Compose its chain before the warning renderer asks for this frame's tip.
      root.parent?.updateWorldMatrix(true, false);
      root.updateMatrixWorld(true);
      return out.setFromMatrixPosition(socket.matrixWorld);
    },
    setBossState(_stun, remaining, _charge, cooldown = 0, bearing) {
      // A successful release starts a six-second cooldown. An interrupt starts four.
      if (broodMs > 0 && remaining === 0) {
        castTail = cooldown > 4000 ? castDuration - castRelease : 0;
        deflate = cooldown <= 4000 ? deflateDuration : 0;
      }
      broodMs = remaining;
      marineBearing = bearing;
      const load = remaining > 0 ? 1 - remaining / 1000 : 0;
      // Keep vessel contrast as the valve lamps intensify through the cast.
      surface.prime(.22 * load);
      vents.set('matron-vents', 1.5 * load);
    },
    setEmissionRegion(region, strength) { if (region === 'matron-vents') vents.set(region, strength); },
    setAttackState(next, fraction) {
      if (next !== 'strike') presentedStrike = false;
      progress = next === 'windup' && phase === next ? Math.max(progress, fraction) : fraction;
      phase = next;
    },
    setMotionOptions(strength, reduced) { effectStrength = reduced ? 0 : strength; },
    setMotionSeed(seed) { gait = idle = (seed * .618034) % 1; },
    setAffliction(next) { status = next; effects.set(next); surface.cold(!!next.frozen, next.chilled); },
    hit(strength = 1, direction = 0, heavy = false) {
      flash = Math.max(flash, strength);
      if (heavy && strength > 0) {
        const side = Math.sin(direction-(Math.PI/2-root.rotation.y));
        hitTake = side > .4 ? 'm10-hit-left' : side < -.4 ? 'm10-hit-right' : 'm10-hit-front';
        if (!player.has(hitTake)) hitTake = 'm10-hit-front';
        hitAge = 0;
      }
    },
    elementContact: showContact, powerAccent: showContact,
    reactToElement(kind) { showContact(kind === 'ice' ? 'cryo' : kind === 'fire' ? 'pyro' : kind); },
    recoveryStagger() { flash = Math.max(flash, .5); },
    setCrowdRim: surface.reveal,
    animate(time, moving, angle, _recoil, _reload, velocity) {
      const firstFrame = lastTime === undefined;
      const dt = lastTime === undefined ? 0 : T.MathUtils.clamp(time - lastTime, 0, .10);
      lastTime = time;
      if (dead) return;
      flash = Math.max(0, flash - 20 * dt);
      contact = Math.max(0, contact - dt);
      surface.hit(.25*flash);
      surface.contact(element, contact / .36 * effectStrength, 0, 0);
      if (status.frozen) return;
      const travelling = moving > .3 && velocity && Math.hypot(velocity.x, velocity.y) > 2;
      const bearing = phase === 'approach' && !broodMs && travelling ? Math.atan2(velocity.y, velocity.x) : angle;
      // The native brood cast targets the Matron's own position. Plant her
      // feet on the approach heading throughout the cast and its release.
      const casting = broodMs > 0 || castTail > 0 || deflate > 0;
      const heading = casting && !firstFrame ? root.rotation.y :
        Math.PI / 2 - (casting ? marineBearing ?? bearing : bearing);
      const turn = Math.atan2(Math.sin(heading - root.rotation.y), Math.cos(heading - root.rotation.y));
      if (firstFrame) root.rotation.y = heading;
      else root.rotation.y += T.MathUtils.clamp(turn, -4 * dt, 4 * dt);
      if (phase !== 'approach' || casting || travelling) turnTake = '';
      else if (!turnTake && Math.abs(turn)>.87) {
        const take = turn>0?'turn-left':'turn-right';
        if(player.has(take)){turnTake=take;turnAge=0;}
      }
      player.beginBatch();
      player.clearUpper();
      const committed = phase === 'strike' && !presentedStrike;
      if (phase !== 'strike' && broodMs > 0) {
        player.sample('attack', (1 - broodMs / 1000) * castRelease / castDuration, dt);
      } else if (phase !== 'strike' && castTail > 0) {
        castTail = Math.max(0, castTail - dt);
        player.sample('attack', 1 - castTail / castDuration, dt);
      } else if (phase !== 'strike' && deflate > 0) {
        deflate = Math.max(0, deflate - dt);
        player.sample('brood-deflate', 1-deflate/deflateDuration, dt, .075);
      } else if (phase !== 'approach') {
        // Native damage resolves on entry, before the remainder of the bite.
        if (committed) { presentedStrike = true; hits.clear(); player.snapNext(); }
        const t = phase === 'windup' ? biteWarning * progress : phase === 'strike' ? T.MathUtils.lerp(biteContact, Math.max(BITE_END, biteContact), committed ? 0 : progress) : BITE_END + (1 - BITE_END) * progress;
        player.sample(player.has('bite') ? 'bite' : 'attack', t, dt, .075);
      } else if (moving > .3) {
        const speed = velocity ? Math.hypot(velocity.x, velocity.y) : ENEMIES.carrier.speed * moving;
        gait = (gait + dt * speed / (32 * strideMetres)) % 1;
        player.sample('walk', gait, dt);
      } else if (turnTake) {
        turnAge += dt;
        const turnDuration = player.duration(turnTake);
        player.sample(turnTake, turnAge/turnDuration, dt, .075);
        if(turnAge>=turnDuration)turnTake='';
      } else {
        idle = (idle + dt / idleDuration) % 1;
        player.sample('idle', idle, dt, .085);
      }
      hitAge += dt;
      const hitDuration = player.duration(hitTake);
      if (!committed && hitAge < hitDuration) hits.play(hitTake, hitAge / hitDuration, effectStrength, player.isCurrent('walk'));
      player.endBatch();
    },
    freeze() {
      dead = true;
      body.position.z = body.rotation.x = 0;
      player.clearUpper();
      hits.clear();
      effects.reset(!!status.frozen);
      surface.hit(0);
    },
    setDeathAge(seconds) {
      if (!dead || status.frozen || deathFinished) return;
      player.sample('death', Math.min(deathHandoff, seconds) / deathDuration, 1 / 60);
      deathFinished = seconds >= deathHandoff;
      if (deathFinished) {
        root.updateWorldMatrix(true, true);
        const floor = new T.Box3().setFromObject(skin, true).min.y;
        body.position.y += root.position.y - floor;
      }
    },
    dissolve: surface.dissolve, reset,
    stop() { mixer.stopAllAction(); mixer.uncacheRoot(skin); },
  };
}
