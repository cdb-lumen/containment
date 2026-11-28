import type {Room41Dressing} from './Room41DressA';

export const residentialGallery: Room41Dressing = {
  id: 'residential-gallery',
  machinery: [
    'cabin-bunk-0-0',
    'cabin-bunk-0-1',
    'cabin-bunk-1-0',
    'cabin-bunk-1-1',
    'cabin-bunk-2-0',
    'cabin-bunk-2-1',
    'cabin-locker-0-0',
    'cabin-locker-0-1',
    'cabin-locker-1-0',
    'cabin-locker-1-1',
    'cabin-locker-2-0',
    'cabin-locker-2-1',
    'cabin-storage-0-0',
    'cabin-storage-0-1',
    'cabin-storage-1-0',
    'cabin-storage-1-1',
    'cabin-storage-2-0',
    'cabin-storage-2-1',
    'gallery-mail-locker',
    'housekeeping-console',
  ],
  traffic: {
    panel: 48, deck: '#695441', edge: '#a28c69',
    lanes: 'M 50 202 H 297 L 333 284 V 480 H 1152 M 77 480 H 340',
    trim: 'M 174 258 V 386 L 236 446 H 1060', label: 'QUARTERS', labelAt: [230, 174],
  },
};
