import type {Room41Dressing} from './Room41DressA';

export const crewCheckpoint: Room41Dressing = {
  id: 'crew-checkpoint',
  machinery: [
    'inspection-rack-0',
    'inspection-rack-1',
    'inspection-rack-2',
    'scanner-head-0',
    'scanner-head-1',
    'scanner-head-2',
    'scanner-head-3',
    'watch-officer-desk',
  ],
  retiredScanners: [208, 668],
  traffic: {
    panel: 33, deck: '#505e66', edge: '#928568',
    lanes: 'M 44 440 H 1367 M 370 440 V 305 H 713 M 450 440 V 536 H 714',
    trim: 'M 186 395 H 685 M 899 492 H 1365', label: 'INSPECTION', labelAt: [346, 418],
  },
};
