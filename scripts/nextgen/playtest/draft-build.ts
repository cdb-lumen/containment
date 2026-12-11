import { stationLinks, isStationId, STATION_CATALOG_EDITION } from '../../../src/game/roguelike/stations';
import { cryogenicsChillProvider, stationLinkChecklist } from '../../../src/game/roguelike/divisions';
import type { ModuleDecision, ModuleHandling } from '../../../src/game/roguelike/handlingVariants';

import { abilityKey, boonMeta, coreDivisions, DIVISION_IDS, equippedAbilities, isNeutralAbility, kitOf, rankOf, resonant } from '../../../src/game/roguelike/divisions';
import type { BuildState } from '../../../src/game/roguelike/types';

export function describeDraftBuild(build: BuildState) {
    const finalKit = kitOf(build);
    const ownedBoons = [
        ...equippedAbilities(build).filter(id => !isNeutralAbility(id)).map(abilityKey),
        ...build.mutations,
    ].map(key => ({ key, ...rankOf(build, key) }));
    const near=stationLinks(STATION_CATALOG_EDITION).filter(link=>!build.stationCards?.includes(link.id)&&stationLinkChecklist(link.id,build,Infinity).filter(row=>!row.met).length<=1);
    return {
        finalKit, ownedBoons, stationNear:near.map(link=>link.id), stationNearSources:[...new Set(near.flatMap(link=>link.sources.filter(isStationId)))], stationCards:build.stationCards??[], cryoChill:cryogenicsChillProvider(build)??null, handlingVariants: {...build.handlingVariants},
        full: !!(finalKit.dash && finalKit.tactical && finalKit.power && finalKit.overdrive),
        coreDivisions: coreDivisions(build),
        resonance: DIVISION_IDS.filter(division => resonant(build, division)),
        crosslinks: build.mutations.filter(id => boonMeta(id).class === 'crosslink'),
        singulars: build.mutations.filter(id => boonMeta(id).class === 'singular'),
    };
}

export function modulePickOutcome(handling: ModuleHandling | null, decision?: ModuleDecision) {
    if (!handling || decision === 'level') return 'level';
    if (handling.kind === 'exchange') return 'exchange';
    if (decision === 'original' || decision === handling.current) return 'keep';
    return handling.current === null ? 'adopt' : 'switch';
}
