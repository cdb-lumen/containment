import type {ShipPlan} from '../../game/roguelike/shipArchitecturePlan';

const bay = (space: string, x: number, near: number, far: number) => ({
  space, from: {x, y: near}, to: {x, y: far},
});

/** Visual mouths for the release cutaway, cabin, garden and stepped cargo hull. */
export const room41DoorBaysA: Readonly<Partial<Record<string, ShipPlan['bays']>>> = {
  'awakening-bay': [bay('Release threshold', 180, 380, 500), bay('Observation threshold', 1160, 380, 500)],
  'residential-gallery': [bay('Cabin door', 40, 140, 260), bay('Exit bay', 1200, 420, 540)],
  'communal-atrium': [bay('West common', 192, 380, 500), bay('Exit lock', 1296, 360, 480)],
  'freight-hold': [bay('Port cargo court', 0, 380, 500), bay('Dispatch exit', 1200, 660, 780)],
  'breached-loading-bay': [bay('Docking apron', 40, 380, 500), bay('Pressure lock', 1160, 460, 580)],
};
