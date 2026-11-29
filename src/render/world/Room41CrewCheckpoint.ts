import type {Room41Dressing} from './Room41DressA';

export const crewCheckpoint: Room41Dressing = {
  id: 'crew-checkpoint',
  machinery: [
    'inspection-rack-0',
    'inspection-rack-1',
    'inspection-rack-2',
    'scanner-portal-0',
    'scanner-portal-1',
    'queue-rail-0',
    'queue-rail-1',
    'watch-officer-desk',
  ],
  retiredScanners: [208, 668],
  traffic: {
    panel: 33, deck: '#2e4149', edge: '#8b7956',
    lanes: 'M 44 440 H 1367 M 370 440 V 305 H 713 M 450 440 V 536 H 714',
    trim: 'M 44 414 H 287 Q 321 414 345 385 L 371 354 Q 393 327 437 327 H 713 M 44 464 H 388 Q 429 464 458 491 L 481 512 Q 501 530 542 530 H 714 M 899 479 Q 983 479 1038 461 Q 1090 446 1134 446 H 1365', label: 'INSPECTION', labelAt: [346, 418],
  },
};
