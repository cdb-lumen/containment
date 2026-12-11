// Production ability fixtures. Setup runs in the page through the supported debug hook.
const kits = [
  ['breacher', ['ram', 'seismic-slam', 'bulwark', 'railbreaker']],
  ['cryo', ['frost-trail', 'cryo-nova', 'glacier', 'whiteout']],
  ['pyro', ['afterburn', 'flashfire', 'napalm-charge', 'meltdown']],
  ['arc', ['static-step', 'overload', 'tesla-pylon', 'overclock']],
];
const slots = ['dash', 'tactical', 'power', 'overdrive'];

/** Exercise real opt-in rig selection and a single native ability in legal authored space. */
async function stageAbility({ rig, slot, id, nativeInput = false, kit13 = false, phase = 'effect' }) {
  const d = window.__containmentDebug, g = d.game;
  await d.gotoRoom('awakening-bay',{rig,seed:1729});
  g.skipStory(); d.invulnerable(true); g.enemies.reset();
  Object.assign(g.player, { x: 320, y: 440, angle: -Math.PI / 2, vx: 0, vy: 0 });
  d.setInput({ x: 0, y: 0, fire: false, angle: -Math.PI / 2, autoAim: false });
  d.step(3800); // Settle the native camera and expire draft/checkpoint toasts before staging targets.
  g.enemies.reset(); d.refresh(); // Retire rendered actors before reset IDs are reused.
  // Bulwark erupts under enemies in its path, so its pack stands on the barricade line (70 ahead of the marine).
  const positions = kit13 && id === 'ram' ? [[374, 424]] : id === 'bulwark' ? [[320, 364], [384, 368], [256, 368]] : [[320, 280], [350, 260], [290, 230]];
  for (const [x, y] of positions) {
    if (!d.canStand(x, y, 28) || !d.clearShot(x, y) || !d.spawn('brute', x, y)) throw Error(`Illegal ability target ${x},${y}`);
  }
  g.setAimPoint({ x: 320, y: 220 });
  if (nativeInput) { d.fillOverdrive(); d.refresh(); return; }
  if (kit13 && id === 'flashfire') {
    for (const enemy of g.targets()) g.mutations.applyAbilityStatus(enemy, 'burn', 1);
  }
  if (kit13 && id === 'ram') {
    g.useAbility('power');
    g.player.angle = 0;
    g.abilities.setIntent(1, 0, null);
    d.setInput({ x: 1, y: 0, fire: false, angle: 0, autoAim: false });
  }
  if (slot === 'overdrive') d.fillOverdrive();
  if (!g.useAbility(slot)) throw Error(`Ability denied: ${id}`);
  const windup = g.abilities.snapshot.slots[slot].castRemainingMs;
  const aftermath = kit13 && ['static-step', 'ram'].includes(id) ? 165 : kit13 && id === 'flashfire' ? 130 : id === 'whiteout' ? 2100 : slot === 'dash' ? 440 : id === 'meltdown' ? 1000 : id === 'tesla-pylon' ? 520 : id === 'bulwark' ? 150 : 30;
  d.step(kit13 && phase === 'cast' ? 16 : windup + aftermath);
  if (kit13) {
    if (id === 'glacier' && phase === 'effect') {
      g.useAbility('power');
      d.step(65);
    }
    d.refresh();
    return;
  }
  const s = g.abilities.snapshot;
  if (s.rig !== rig || s.slots[slot].id !== id || g.stats.abilityUses[slot] !== 1) throw Error('Ability receipt mismatch');
  if (!Number.isFinite(g.player.x) || !d.canStand(g.player.x, g.player.y)) throw Error('Ability left the navigable floor');
  if (['bulwark', 'glacier', 'tesla-pylon'].includes(id) && !s.deployables.some(entity => entity.ability === id)) throw Error('Deployable missing');
  if (['frost-trail', 'afterburn', 'napalm-charge', 'whiteout', 'meltdown'].includes(id) && !s.zones.some(zone => zone.ability === id)) throw Error('Lingering zone missing');
  if (id === 'overclock' && (s.hostileTimeScale !== .3 || !s.overdrive.active)) throw Error('Hostile time dilation missing');
  if (s.zones.length > 24 || s.deployables.length > 8) throw Error('Ability entity limit exceeded');
  d.refresh();
}

export const ABILITY_SCENARIOS = kits.flatMap(([rig, abilities]) => abilities.map((id, index) => ({
  id: `ability:${id}`, state: 'playing', room: 'awakening-bay', burst: true, required: ['#ability-bar', `[data-ability="${slots[index]}"] .ability-icon`],
  ability: { id, rig, slot: slots[index] }, setupArgument: { id, rig, slot: slots[index] }, setup: stageAbility,
})));

/** Native Playwright keyboard events use the production InputController, then explicit debug simulation steps. */
export const DESKTOP_ABILITY_SCENARIO = {
  id:'ability:desktop-input',state:'playing',room:'awakening-bay',burst:true,nativeInput:true,
  setupArgument:{rig:'breacher',slot:'dash',id:'ram',nativeInput:true},setup:stageAbility,
  nativeKeys:[['Shift',160],['q',240],['f',20],['v',650]],
};

export const KIT13_ABILITY_SCENARIOS = ABILITY_SCENARIOS
  .filter(scenario => ['ram', 'glacier', 'afterburn', 'flashfire', 'meltdown', 'static-step'].includes(scenario.ability.id))
  .flatMap(scenario => ['cast', 'effect'].map(phase => ({
    ...scenario, id: `kit13-${scenario.ability.id}-${phase}`,
    ability: { ...scenario.ability, uses: scenario.ability.id === 'glacier' && phase === 'effect' ? 2 : 1 },
    setupArgument: { ...scenario.setupArgument, kit13: true, phase },
  })));
