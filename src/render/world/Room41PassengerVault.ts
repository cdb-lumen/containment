import type {Room41Dressing} from './Room41DressA';

export const passengerVault: Room41Dressing = {
  id: 'passenger-vault',
  machinery: [
    'medical-log',
    'passenger-block-0',
    'passenger-block-1',
    'passenger-block-2',
    'transfer-hub',
  ],
  traffic: {
    panel: 61, deck: '#4d6471', edge: '#83999e',
    lanes: 'M 32 440 H 1158 M 270 440 V 678 H 957',
    trim: 'M 34 393 H 305 M 681 404 H 1120', label: 'CRYO', labelAt: [179, 420],
  },
};
