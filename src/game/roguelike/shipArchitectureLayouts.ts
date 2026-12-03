import {SHIP_ACT1_PLANS} from './shipArchitectureAct1';
import {SHIP_ACT2_PLANS} from './shipArchitectureAct2';
import {SHIP_ACT3_PLANS} from './shipArchitectureAct3';
import {SHIP_ACT4_PLANS} from './shipArchitectureAct4';
import {SHIP_STANDARD_PLANS} from './shipArchitectureStandards';
import type {StoryTemplateId} from './storyRooms';
import type {ShipPlan,ShipRoomTopology} from './shipArchitecturePlan';

/** Each room has one complete plan. The act and connected-space tables are disjoint. */
export const SHIP_ARCHITECTURE_PLANS=Object.freeze({
 ...SHIP_ACT1_PLANS,
 ...SHIP_STANDARD_PLANS,
 ...SHIP_ACT2_PLANS,
 ...SHIP_ACT3_PLANS,
 ...SHIP_ACT4_PLANS,
} satisfies Record<StoryTemplateId,ShipPlan>);

export const SHIP_ARCHITECTURE_LAYOUTS=Object.freeze(
 Object.fromEntries(Object.entries(SHIP_ARCHITECTURE_PLANS).map(([id,plan])=>[id,plan.topology])) as Record<StoryTemplateId,ShipRoomTopology>
);
