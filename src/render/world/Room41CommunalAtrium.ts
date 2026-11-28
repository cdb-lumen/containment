import type {Room41Dressing} from './Room41DressA';

export const communalAtrium: Room41Dressing = {
  id: 'communal-atrium',
  machinery: [
    'dining-seat-foot-0',
    'dining-seat-foot-1',
    'garden-irrigation-basin',
    'garden-valve',
    'steward-grow-bed',
  ],
  traffic: {
    deck: '#5f654b', edge: '#8e9671',
    lanes: 'M 203 437 H 470 L 505 465 H 825 L 937 486 H 1271',
    trim: 'M 212 399 H 398 L 458 441 H 814', label: 'GARDEN', labelAt: [365, 420],
  },
};
