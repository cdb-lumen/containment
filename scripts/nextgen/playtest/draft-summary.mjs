export const draftPolicyName = run => ['focused','random'].includes(run.policy) ? run.policy : 'historical';
export const preferredDivisionOf = run => Object.hasOwn(run,'preferredDivision') ? run.preferredDivision : run.rig === 'mixed' ? null : run.rig ?? null;
export const startingModeOf = run => run.startingMode ?? (run.legacy ? 'preset' : 'draft');
export const draftGroup = run => `${draftPolicyName(run)}:${preferredDivisionOf(run) ?? 'mixed'}:${startingModeOf(run)}`;

const mean = values => values.length ? values.reduce((total,x)=>total+x,0)/values.length : null;
const median = values => {
  const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b), mid=Math.floor(sorted.length/2);
  return sorted.length ? (sorted[mid]+sorted[Math.floor((sorted.length-1)/2)])/2 : null;
};

const isStationTool = offer => offer.class === 'support' && (!!offer.station || offer.key === 'spotter-sight');

/** One classification per committed pick, even when offer and form both qualify. */
export function lateDraftPicks(runs) {
  const groups = new Map();
  for (const run of runs) for (const draft of run.drafts??[]) {
    if (draft.depth<13 || draft.depth>17 || !draft.offers.length) continue;
    const row=groups.get(draft.depth)??{depth:draft.depth,spreads:0,offeredAction:0,picks:0,action:0,previousAction:0,newA:0,newB:0,
      adopt:0,switch:0,exchange:0,keep:0,level:0,original:0,stationTool:0,existing:0,other:0};
    row.spreads++;
    row.offeredAction+=Number(!!(draft.offeredExistingMove||draft.offeredHandling||draft.offeredModuleDecision||draft.offers.some(isStationTool)));
    const picked=draft.offers.find(offer=>offer.key===draft.chosenKey);
    if(picked){
      row.picks++;
      const moduleAction=['adopt','switch','exchange'].includes(draft.moduleOutcome);
      const olderAction=!!(draft.pickedExistingMove||draft.form&&picked.class==='amplifier');
      row.previousAction+=Number(olderAction||moduleAction&&draft.moduleSubjectClass!=='support');
      row.action+=Number(olderAction||!!draft.form||moduleAction||isStationTool(picked));
      const key=draft.moduleOutcome??(draft.form==='a'?'newA':draft.form==='b'?'newB':
        isStationTool(picked)?'stationTool':draft.pickedExistingMove?'existing':picked.class==='support'?'original':'other');
      row[key]++;
    }
    groups.set(draft.depth,row);
  }
  return [...groups.values()].sort((a,b)=>a.depth-b.depth);
}

export function summarizeDrafts(runs) {
  const cards = new Map(), pickedTiers=[], overclocks=[];
  for(const run of runs){
    let overclockCount=0;
    for(const draft of run.drafts??[]){
      for(const offer of draft.offers){
        const row=cards.get(offer.key)??{key:offer.key,offered:0,picked:0,winsWhenPicked:0};
        row.offered++;
        if(offer.key===draft.chosenKey){
          row.picked++;
          row.winsWhenPicked+=Number(run.outcome==='complete');
          pickedTiers.push(offer.tier);
          overclockCount+=Number(offer.class==='overclock');
        }
        cards.set(offer.key,row);
      }
    }
    if(Array.isArray(run.drafts))overclocks.push(overclockCount);
  }
  const builds=runs.flatMap(run=>run.finalBuild?[run.finalBuild]:[]);
  return {
    latePicks:lateDraftPicks(runs),
    winRate:mean(runs.map(run=>Number(run.outcome==='complete'))),
    medianDepthReached:median(runs.map(run=>run.final?.node?.depth??run.depthReached??run.rooms?.at(-1)?.depth)),
    medianRoomClearSeconds:median(runs.flatMap(run=>run.clearSeconds??(run.rooms??[]).filter(room=>['clear','complete'].includes(room.result)).map(room=>room.seconds))),
    crosslinkRunShare:mean(builds.map(build=>Number(build.crosslinks.length>0))),
    singularRunShare:mean(builds.map(build=>Number(build.singulars.length>0))),
    meanPickedRarity:mean(pickedTiers),
    overclockPicksPerRun:mean(overclocks),
    bonusPicksPerRun:mean(runs.filter(run=>Array.isArray(run.drafts)).map(run=>run.drafts.filter(draft=>draft.bonus&&draft.chosenKey).length)),
    medianKitFullDepth:median(runs.map(run=>run.kitFullDepth)),
    boons:[...cards.values()].sort((a,b)=>a.key.localeCompare(b.key)).map(row=>({...row,pickRate:row.picked/row.offered,winRateWhenPicked:row.picked?row.winsWhenPicked/row.picked:null})),
  };
}
