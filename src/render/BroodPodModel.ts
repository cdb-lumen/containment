import * as T from 'three';
import {enemyBodyRadius} from '../game/enemies/catalog';
import type {PodStage} from '../game/enemies/EnemySystem';
import {instantiateAsset} from './assets';
import {colliderDebug, type ActorModel} from './models';
import {AuthoredMotionPlayer} from './motion/AuthoredMotion';
import {actorSurface} from './vfx/ActorSurface';

/** The adhesion pads stay on the deck. Only the native hatch replaces the pod with a crawler. */
export function broodPodModel(): ActorModel {
  const source = instantiateAsset('brood-pod');
  const root = new T.Group();
  root.name = 'brood-pod-actor';
  root.userData.broodPod = true;
  const radius = enemyBodyRadius('crawler', false) / 32;
  root.userData.colliderRadius = radius;
  const body = new T.Group();
  root.add(body);
  body.add(source.root);

  const clip = source.clips.find(action => action.name === 'brood-hatch' || action.name === 'hatch');
  if (!clip) throw new Error('The brood pod is missing its hatch animation');
  const clipName = clip.name;
  const duration = clip.duration;
  const mixer = new T.AnimationMixer(source.root);
  const pose = new AuthoredMotionPlayer(mixer, [clip], undefined, source.root, true);
  const surface = actorSurface(source.materials);
  const setColliderDebug = colliderDebug(root, radius);
  let previous = -1;
  function sample(seconds: number) {
    const progress = T.MathUtils.clamp(seconds / duration, 0, 1);
    if (progress !== previous) pose.sample(clipName, progress, 0, 0);
    previous = progress;
  }
  function reset() {
    previous = -1;
    root.position.set(0, 0, 0);
    root.visible = true;
    root.scale.setScalar(1);
    root.rotation.set(0, 0, 0);
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    body.scale.setScalar(1);
    body.visible = true;
    source.root.traverse(node => {
      if (node instanceof T.Bone) node.matrixAutoUpdate = true;
      if (node instanceof T.Mesh) node.castShadow = node.receiveShadow = true;
    });
    pose.reset();
    surface.reset();
    setColliderDebug(false);
    sample(0);
  }
  reset();
  const height = new T.Box3().setFromObject(source.root, true).max.y;
  return {
    root, body, limbs: [], height, reset, setColliderDebug,
    animate() {},
    setPodCountdown(ms, stage: PodStage = 'sealed', remainingFraction = ms / 2400) {
      const openingSeconds = .5;
      const swellingStart = clip.name === 'hatch' ? .35 : clip.duration * .35;
      const openingStart = clip.duration - openingSeconds;
      if (stage === 'opening') sample(clip.duration - ms / 1000);
      else if (stage === 'swelling') {
        const initialMs = remainingFraction > 0 ? ms / remainingFraction : 2400;
        const span = Math.max(1, initialMs * .65 - openingSeconds * 1000);
        const progress = T.MathUtils.clamp((initialMs * .65 - ms) / span, 0, 1);
        sample(T.MathUtils.lerp(swellingStart, openingStart, progress));
      } else sample(clip.name === 'hatch' ? 1 - remainingFraction : 0);
    },
    setStageLight: surface.stage, dissolve: surface.dissolve,
    stop() { mixer.stopAllAction(); mixer.uncacheRoot(source.root); },
  };
}
