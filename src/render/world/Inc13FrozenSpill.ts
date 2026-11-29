import type {Group} from 'three';
import type {RoomTemplate} from '../../game/roguelike/types';
import {clipFightingDeck} from './FightingDeck';
import {creepingVapour,paintIncidentDeck} from './Inc13DeckPaint';

/** Coolant drains from the torn flanges into the west gallery, with a frozen edge. */
export function addFrozenSpill(root: Group, room: RoomTemplate): void {
  paintIncidentDeck(root,'inc13-frozen-discharge',[70,280,440,300],c=>{
    c.save();
    clipFightingDeck(c, room);
    // The west pump catwalk runs north of the main crossing.
    c.fillStyle = '#393f46';
    c.fillRect(72, 357, 431, 33);
    c.fillStyle = '#717d7b';
    for (const y of [357, 388]) c.fillRect(72, y, 431, 2);
    c.fillStyle = '#505d64';
    for (let x = 81; x < 497; x += 13) c.fillRect(x, 362, 3, 23);
    const rim = new Path2D('M 348 307 L 374 318 Q 368 353 342 376 Q 319 390 298 421 L 269 438 L 256 461 L 221 466 L 193 489 L 162 491 L 128 523 L 93 530 L 111 511 L 138 491 L 137 476 L 177 459 L 202 432 L 227 430 L 243 408 L 265 388 Q 301 375 316 351 Q 335 327 348 307 Z');
    c.fillStyle = '#425c60';
    c.fill(rim);
    c.strokeStyle = '#778580';
    c.lineWidth = 5;
    c.stroke(rim);
    c.clip(rim);
    const river = new Path2D('M 351 317 Q 339 362 294 389 Q 267 406 243 434 Q 204 443 176 471 L 113 520');
    c.strokeStyle = '#537777';
    c.lineWidth = 17;
    c.stroke(river);
    for (const crack of [
      'M 338 345 L 331 365 L 316 362 L 308 383 L 291 401',
      'M 300 394 L 278 389 L 263 409 L 248 414',
      'M 249 432 L 252 445 L 228 452 L 207 478',
      'M 195 468 L 174 473 L 165 491 L 138 501',
    ]) {
      c.strokeStyle = '#344c50'; c.lineWidth = 2;
      c.stroke(new Path2D(crack));
    }
    c.restore();
  }, .022, c => {
    c.save();
    clipFightingDeck(c, room);
    c.fillStyle = '#606b66';
    for (const y of [357, 388]) c.fillRect(72, y, 431, 2);
    c.strokeStyle = '#607c7e';
    c.lineWidth = 18;
    c.stroke(new Path2D('M 349 319 Q 331 373 286 397 Q 250 419 238 438 Q 200 447 166 478 L 111 521'));
    c.restore();
  });
  creepingVapour(root,[[346,338,112,40,-.35],[272,409,140,50,.60],[172,479,102,36,.51]]);
}
