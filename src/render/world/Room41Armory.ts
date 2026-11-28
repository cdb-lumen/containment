import type {Room41Dressing} from './Room41DressA';

export const armory: Room41Dressing = {
  id: 'armory',
  machinery: [
    'split-ammunition-feed',
    'magazine-shoe-0',
    'magazine-shoe-1',
    'magazine-shoe-2',
    'magazine-shoe-3',
    'magazine-shoe-4',
    'magazine-shoe-5',
    'magazine-shoe-6',
    'north-issue-cabinets',
  ],
  traffic: {
    panel: 56, deck: '#625847', edge: '#9e8967',
    lanes: 'M 20 441 H 225 L 246 648 L 342 699 H 886 L 975 633 L 983 441 H 1180',
    trim: 'M 272 568 Q 292 704 450 724 H 783 Q 917 704 929 582', label: 'ISSUE', labelAt: [571, 693],
  },
  incident: {trace: 'M 371 621 L 383 655 Q 408 677 449 710', color: '#8c7954', retire: []},
};
