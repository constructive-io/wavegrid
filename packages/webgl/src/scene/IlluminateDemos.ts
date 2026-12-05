export const illuminateDemos = [
  { entry: '01-walkthrough.vim3d', title: 'Walkthrough' },
  { entry: '02-five-frame-wave.vim3d', title: 'Five Frame Wave' },
  { entry: '03-music-and-bubbles.vim3d', title: 'Music and Bubbles' }
] as const;

export type IlluminateDemo = (typeof illuminateDemos)[number];
