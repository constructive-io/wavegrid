export const illuminateDemos = [
  { entry: '01-walkthrough.vim3d', title: 'Walkthrough', camera: '/obj/Tour' },
  { entry: '02-five-frame-wave.vim3d', title: 'Five Frame Wave', camera: '/obj/Overview' },
  { entry: '03-music-and-bubbles.vim3d', title: 'Music and Bubbles', camera: '/obj/BubbleCloseup' }
] as const;

export type IlluminateDemo = (typeof illuminateDemos)[number];
