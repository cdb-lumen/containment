import type { DifficultyId } from '../difficulty';
import type { RunState } from './types';
import type { DetourChoice } from './economy';

const junctions = [
 { depth: 5, openings: [0, 1] },
 { depth: 13, openings: [0, 2] },
] as const;

export type RoomOrder = Readonly<Partial<Record<number, DetourChoice>>>;

export function orderJunction(_run?: RunState, _depth?: number): undefined {
 return undefined;
}

export function orderRoom(order: RoomOrder | undefined, position: number) {
 const junction = junctions.find(entry => order?.[entry.depth] && (position === entry.depth + 1 || position === entry.depth + 2));
 if (!junction) return { depth: position };
 const second = position === junction.depth + 2;
 const room = Number(second !== (order![junction.depth] === 'salvage'));
 return { depth: junction.depth + 1 + room, opening: junction.openings[room], second };
}

const standardOrderRecovery=Object.freeze({hp:0,armor:10});
const storyOrderRecovery=Object.freeze({hp:20,armor:0});
export function orderRecovery(difficulty:DifficultyId){
 return difficulty==='standard'?standardOrderRecovery:storyOrderRecovery;
}
