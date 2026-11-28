import type {Room41Dressing} from './Room41DressA';

export const freightHold: Room41Dressing = {
  id: 'freight-hold',
  machinery: [
    'sprung-restraint-carriage',
    'port-tow-restraint',
    'tow-locked-container-0',
    'tow-locked-container-1',
    'tow-locked-container-2',
    'tow-locked-container-3',
  ],
  traffic: {
    panel: 70, deck: '#535e61', edge: '#8e8b6c',
    lanes: 'M 23 440 H 399 L 503 540 L 593 668 H 1110',
    trim: 'M 53 485 H 195 L 224 519 H 380 M 432 665 H 1142', label: 'TOW', labelAt: [225, 420],
  },
  incident: {trace: 'M 509 464 L 534 498 Q 579 537 651 571', color: '#84735d', retire: ['shifted-load', 'freight-suspension-gantry']},
};
