import type {Room41Dressing} from './Room41DressA';

export const breachedLoadingBay: Room41Dressing = {
  id: 'breached-loading-bay',
  machinery: [
    'breach-cheek',
    'pressure-winch-0',
    'pressure-winch-1',
    'pressure-winch-2',
  ],
  traffic: {
    panel: 43, deck: '#4e6267', edge: '#849d96',
    lanes: 'M 65 441 H 340 L 453 566 L 543 685 H 790 L 1034 619 L 1102 524',
    trim: 'M 70 481 H 320 L 432 577 L 498 717 H 826 L 1050 655', label: 'SEAL', labelAt: [240, 420],
  },
};
