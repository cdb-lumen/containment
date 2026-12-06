/** Emit the native WebGL studio review plan for the V5 arachnids (stalker, carrier, matron, pod).
 *
 *   node tools/assets/actor-remodel/v5-arachnids-astra/studio-plan.mjs [--size=1440x810] [--only=<regex>] > plan.json
 *   node scripts/nextgen/studio.mjs plan.json --out=<dir>
 *
 * Every shot frames its first subject, so both the 1440x810 and 480x270 passes show the same crop.
 */
const option = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const [width, height] = (option('size') ?? '1440x810').split('x').map(Number);
const only = option('only') ? new RegExp(option('only')) : null;
const portrait = [5.2, 2.2, 1.05], game = [.33, 1, .72], rear = [-4.7, 2.5, -1.35], side = [5, 1.6, .4], top = [.02, 1, .08];
const shots = {};
const add = (name, direction, subject, settings = {}) => {
  if (only && !only.test(name)) return;
  shots[name] = {width, height, format:'png', span: 3, view: 'gameplay', cameraDirection: direction, frameSubject: true,
    subjectHeight: .84, subjects: [subject], ...settings};
};
for (const family of ['stalker', 'carrier']) {
  for (const rank of ['base', 'elite']) {
    const core = {kind: 'enemy', family, elite: rank === 'elite', aim: 1.17, settleFrames: 90};
    add(`${family}-${rank}-portrait`, portrait, {...core, pose: 'idle'});
    add(`${family}-${rank}-game`, game, {...core, pose: 'idle'});
    if (rank === 'base') {
      add(`${family}-${rank}-rear`, rear, {...core, pose: 'walk'});
      add(`${family}-${rank}-side`, side, {...core, pose: 'idle'});
      add(`${family}-${rank}-top`, top, {...core, pose: 'idle'});
      add(`${family}-${rank}-load`, portrait, {...core, pose: 'windup', frame: .72});
      add(`${family}-${rank}-attack`, portrait, {...core, pose: 'attack', frame: .72});
    }
  }
}
const matron = {kind: 'enemy', family: 'carrier', champion: 'matron', aim: 1.17};
add('matron-portrait', portrait, {...matron, pose: 'idle'});
add('matron-game', game, {...matron, pose: 'idle'});
add('matron-side', side, {...matron, pose: 'idle'});
add('matron-top', top, {...matron, pose: 'idle'});
add('matron-stride', portrait, {...matron, pose: 'walk'});
add('matron-rear', rear, {...matron, pose: 'walk'});
add('matron-birth', rear, {...matron, pose: 'attack'});          // brood cast, 68% through the native countdown
add('matron-birth-front', portrait, {...matron, pose: 'attack'});
add('matron-brace', portrait, {...matron, pose: 'windup', frame: .9}); // bite telegraph: braced, mandibles open
add('matron-bite', portrait, {...matron, pose: 'melee', frame: .5});
for (const [pose, remaining, view] of [['sealed', 2400, portrait], ['sealed-game', 2400, game], ['swelling', 900, portrait],
  ['opening', 250, portrait], ['open', 1, [3,4.2,3.8]], ['open-game', 1, game], ['open-rear', 1, rear], ['open-top', 1, top]]) {
  add('pod-' + pose, view, {kind: 'pod', hatchRemainingMs: remaining}, {subjectHeight: .8});
}
const deck = {room:'coolant-plant', roomLighting:true, origin:[430/32,480/32], subjectHeight:.70};
for (const family of ['stalker','carrier']) {
  add(family+'-room',game,{kind:'enemy',family,aim:1.17,pose:'attack',frame:.45},deck);
}
add('matron-room',game,{...matron,pose:'attack'},deck);
add('pod-room',game,{kind:'pod',hatchRemainingMs:1},deck);
console.log(JSON.stringify(shots, null, 1));
