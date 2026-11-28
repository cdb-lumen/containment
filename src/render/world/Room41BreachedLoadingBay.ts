import type {Room41Dressing} from './Room41DressA';

export const breachedLoadingBay: Room41Dressing = {
  id: 'breached-loading-bay',
  machinery: [
    'cargo-stack-0',
    'cargo-stack-1',
    'peeled-hull',
    'tipped-loader',
    'dock-shoulders',
  ],
  incident: {
    trace: 'M 565 493 L 577 514 L 565 553 L 580 578',
    color: '#5b686e',
    retire: ['loading-wedged-pod'],
  },
  traffic: {
    panel: 43, deck: '#4e6267', edge: '#849d96',
    lanes: 'M 65 441 H 340 L 453 566 L 543 685 H 790 L 1034 619 L 1102 524',
    trim: 'M 70 481 H 320 L 432 577 L 498 717 H 826 L 1050 655', label: 'SEAL', labelAt: [240, 420],
  },
};
