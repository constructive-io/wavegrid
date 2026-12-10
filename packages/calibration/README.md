# Wavegrid camera calibration

Match RGB projectors to a common camera-measured white using a dark frame,
isolated primary probes, and a closed feedback loop. **No hardware adapter is
included**, and the CLI cannot send OSC or drive a laser.

```sh
pnpm build
node packages/cli/dist/bin.js calibrate --simulate --preview calibration.svg > calibration.json
```

Open `calibration.svg` for the simulated camera's before/after view and
detected fixture regions. The CLI's `profile` field conforms to the published
[`profile.schema.json`](src/profile.schema.json) (JSON Schema 2020-12);
`beyondColorSettings` contains the same gains as projector-specific percentages.
The profile includes each region in camera pixels, the common target in CIE
1931 xyY, iterations, and convergence based on CIE76 ΔE and relative Y error.
The before reading uses equal 70% RGB drive; after uses the reported gains at
full input. Relative camera Y is not an absolute luminance measurement.

## Pangolin BEYOND

For a converged profile measured on the relevant RGB projector, match its ID
to the projector in BEYOND and use the exported red, green and blue
percentages as starting values in **Projector Settings → Color Settings →
Advanced → Training Colors → White**, under the Color Magnitude Sliders.
See [Pangolin's Advanced Color Settings](https://wiki.pangolin.com/doku.php?id=beyond:advanced_color_settings).
This only addresses the White training color. It is not an import file, a
voltage setting, a nonlinear correction curve, or a full palette tune. The
repo's BEYOND OSC endpoints set live overrides rather than these persistent
settings; no OSC is sent. Do not enter gains obtained from the simulated rig
on a real projector. Review changes and verify the result with the on-site
operator. A Wavegrid output integration can instead opt in to
`applyGains(normalizedRgb, fixture.gains)` before device quantization; do not
apply both corrections.

## Library

```ts
import { calibrate, createDemoCamera, DEMO_FIXTURES } from '@wavegrid/calibration';

const camera = createDemoCamera();
const profile = await calibrate(camera, camera, {
  fixtureIds: DEMO_FIXTURES.map(f => f.id),
  whitePoint: 'D65' // or 'D50'
});
```

A custom `CameraSource` must return a fresh, settled, fixed-exposure,
fixed-white-balance RGB8 sRGB frame. The solver subtracts ambient in linear
RGB, limits the target to a common reachable brightness, and reports rather
than hides non-convergence. The optional SVG renderer also accepts frames
from a custom source. Camera clipping, indistinguishable primaries, or
missing fixture signals invalidate the run. Use a stationary camera, a
diffuse target, and stable ambient light; uncharacterized camera RGB is only
a proxy for human-perceived laser color, especially at narrow wavelengths.
The model fits gains near one white point, not gamma or other hues.

Any future real emitter must identify itself as `kind: 'live'`; calibration
will refuse it unless its host explicitly passes `operatorConfirmed: true`
after confirmation by the on-site operator. The adapter/host is responsible
for its physical safeguards; this library is not a laser safety system.
