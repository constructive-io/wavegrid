import { renderToStaticMarkup } from 'react-dom/server';

import { MasterSliders } from '@/app';

it.each([false, true])('only renders Fade and Speed when available (vertical: %s)', vertical => {
  const handler = jest.fn();
  const props = {
    masterBright: 100, smoothness: 50, attack: 80, animSpeed: 1,
    onMasterBright: handler, onSmooth: handler, onAttack: handler, onAnimSpeed: handler,
    throttledSlider: () => handler, vertical
  };
  const basic = renderToStaticMarkup(<MasterSliders {...props} showFadeAndSpeed={false} />);
  const advanced = renderToStaticMarkup(<MasterSliders {...props} showFadeAndSpeed />);
  expect(basic).not.toContain('>Fade<');
  expect(basic).not.toContain('>Speed<');
  expect(advanced).toContain('>Fade<');
  expect(advanced).toContain('>50<');
  expect(advanced).toContain('>Speed<');
  expect(advanced).toContain('>1.0x<');
  expect(handler).not.toHaveBeenCalled();
});
