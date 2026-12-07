import * as T from 'three';
import type { AbilityElement } from '../game/abilities/contract';
import { BOSS_BODIES } from '../game/enemies/bossDefinitions';
import { ENEMIES } from '../game/enemies/catalog';
import { afflictionEffects, NO_AFFLICTION } from './afflictions';
import { originalCreatureEmission } from './OriginalCreatureAnatomy';
import { instantiateAsset } from './assets';
import { colliderDebug, type ActorModel } from './models';
import { AuthoredMotionPlayer } from './motion/AuthoredMotion';
import type { EnemyAttackPhase } from './motion/EnemyMotion';
import { actorSurface } from './vfx/ActorSurface';

const radius = BOSS_BODIES.matron.radius / 32;
const BITE_CONTACT = .38, BITE_END = .68, BITE_LUNGE = .02;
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
  const player = new AuthoredMotionPlayer(mixer, clips, undefined, skin, true);
  const idleDuration = player.duration('idle') || 1;
  const walkDuration = player.duration('walk') || 1;
  const deathDuration = player.duration('death') || 1;
  const castDuration = player.duration('attack') || 1;
  // The authored brood charge releases at frame 30 of 36, whatever the clip length.
  const castRelease = castDuration * (30 / 36);
  player.sample('idle', 0, 0);
  const fit = fitToFootprint(skin);
  skin.scale.setScalar(fit.scale);
  skin.position.copy(fit.origin);
  let strideMetres = ENEMIES.carrier.speed / 32 * walkDuration;
  // The authored walk bank carries its stride; the rig's own node extras are the fallback.
  const walkStride = ([...clips].reverse().find(clip => clip.name === 'walk') as (T.AnimationClip & {userData?: {strideMetres?: number}}) | undefined)?.userData?.strideMetres;
  if (walkStride !== undefined && Number.isFinite(walkStride) && walkStride > 0) strideMetres = walkStride * fit.scale;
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
  let status = NO_AFFLICTION, phase: EnemyAttackPhase = 'approach', progress = 0;
  let broodMs = 0, castTail = 0, lastTime: number | undefined, gait = 0, idle = 0, flash = 0, dead = false;
  let deathFinished = false;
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
    broodMs = castTail = gait = idle = flash = progress = contact = element = 0;
    lastTime = undefined;
    marineBearing = undefined;
    status = NO_AFFLICTION;
    phase = 'approach';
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
      if (broodMs > 0 && remaining === 0) castTail = cooldown > 4000 ? castDuration - castRelease : 0;
      broodMs = remaining;
      marineBearing = bearing;
      const load = remaining > 0 ? 1 - remaining / 1000 : 0;
      // Keep vessel contrast as the valve lamps intensify through the cast.
      surface.prime(.22 * load);
      vents.set('matron-vents', 1.5 * load);
    },
    setEmissionRegion(region, strength) { if (region === 'matron-vents') vents.set(region, strength); },
    setAttackState(next, fraction) { phase = next; progress = fraction; },
    setMotionOptions(strength, reduced) { effectStrength = reduced ? 0 : strength; },
    setMotionSeed(seed) { gait = idle = (seed * .618034) % 1; },
    setAffliction(next) { status = next; effects.set(next); surface.cold(!!next.frozen, next.chilled); },
    hit(strength = 1) { flash = Math.max(flash, strength); },
    elementContact: showContact, powerAccent: showContact,
    reactToElement(kind) { showContact(kind === 'ice' ? 'cryo' : kind === 'fire' ? 'pyro' : kind); },
    recoveryStagger() { flash = Math.max(flash, .5); },
    setCrowdRim: surface.reveal,
    animate(time, moving, angle, _recoil, _reload, velocity) {
      const firstFrame = lastTime === undefined;
      const dt = lastTime === undefined ? 0 : T.MathUtils.clamp(time - lastTime, 0, .10);
      lastTime = time;
      if (dead) return;
      flash = Math.max(0, flash - 5 * dt);
      contact = Math.max(0, contact - dt);
      surface.hit(flash);
      surface.contact(element, contact / .36 * effectStrength, 0, 0);
      if (status.frozen) return;
      const travelling = moving > .3 && velocity && Math.hypot(velocity.x, velocity.y) > 2;
      const bearing = phase === 'approach' && !broodMs && travelling ? Math.atan2(velocity.y, velocity.x) : angle;
      // The native brood cast targets the Matron's own position. Plant her
      // feet on the approach heading throughout the cast and its release.
      const casting = broodMs > 0 || castTail > 0;
      const heading = casting && !firstFrame ? root.rotation.y :
        Math.PI / 2 - (casting ? marineBearing ?? bearing : bearing);
      const turn = Math.atan2(Math.sin(heading - root.rotation.y), Math.cos(heading - root.rotation.y));
      if (firstFrame || phase !== 'approach' || broodMs > 0) root.rotation.y = heading;
      else root.rotation.y += T.MathUtils.clamp(turn, -6 * dt, 6 * dt);
      let lunge = 0;
      if (broodMs > 0) {
        player.sample('attack', (1 - broodMs / 1000) * castRelease / castDuration, dt);
      } else if (castTail > 0) {
        castTail = Math.max(0, castTail - dt);
        player.sample('attack', 1 - castTail / castDuration, dt);
      } else if (phase !== 'approach') {
        // The jaws start closing on strike entry and hold through strike end.
        const t = phase === 'windup' ? BITE_CONTACT * progress : phase === 'strike' ? BITE_CONTACT + (BITE_END - BITE_CONTACT) * progress : BITE_END + (1 - BITE_END) * progress;
        player.sample(player.has('bite') ? 'bite' : 'attack', t, dt, .025);
        // Presentation only: the thorax drives through the strike, then settles back.
        lunge = phase === 'strike' ? T.MathUtils.smoothstep(progress, 0, .45) : phase === 'recovery' ? 1 - T.MathUtils.smoothstep(progress, 0, 1) : 0;
      } else if (moving > .3) {
        const speed = velocity ? Math.hypot(velocity.x, velocity.y) : ENEMIES.carrier.speed * moving;
        gait = (gait + dt * speed / (32 * strideMetres)) % 1;
        player.sample('walk', gait, dt);
      } else {
        idle = (idle + dt / idleDuration) % 1;
        player.sample('idle', idle, dt);
      }
      // The skin faces +Z in body space: a bite drives the thorax forward and tips it down.
      body.position.z = BITE_LUNGE * lunge * effectStrength;
      body.rotation.x = .05 * lunge * effectStrength;
    },
    freeze() {
      dead = true;
      body.position.z = body.rotation.x = 0;
      effects.reset(!!status.frozen);
      surface.hit(0);
    },
    setDeathAge(seconds) {
      if (!dead || status.frozen || deathFinished) return;
      player.sample('death', Math.min(1, seconds / deathDuration), 1 / 60);
      deathFinished = seconds >= deathDuration;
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
