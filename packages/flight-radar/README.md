# Flight Radar Lab

A standalone Vite + React app using the [Constructive Blocks UI](https://github.com/constructive-io/blocks) npm package. It reuses `@wavegrid/aircraft-lockout` for provider normalization and blackout decisions, but does **not** connect to a WaveGrid brain, receiver, OSC endpoint, or physical laser output.

The [adsb.lol API reference](./adsb-lol.md) preserves the supplied request examples, current plan limits, and 429/backoff guidance without any credential or private dashboard link.

## Run locally

Use Node 22 and pnpm 10 (matching CI). From the repository root:

```sh
pnpm install
pnpm --filter @wavegrid/aircraft-lockout... build
pnpm dev:radar
```

Open `http://127.0.0.1:3010`. The app always starts with synthetic demo data and makes **no aircraft API calls** until you click **Connect live**. Map tiles are loaded from OpenStreetMap independently of the aircraft feed.

For live testing, set `ADSB_LOL_API_KEY` in the server's environment before starting it, or put it in `packages/flight-radar/.env.local` (gitignored). Never prefix it with `VITE_`. The browser receives only a configured/not-configured flag; it cannot read or set the credential. The existing adsb.lol adapter sends the key in the server-side `x-api-key` header. No credentials or settings are saved to a show project.

The local API is also installed by `pnpm --filter @wavegrid/flight-radar preview` after building. A static-only host cannot serve the local API. Both dev and preview bind to loopback by default; this is not a production service or a publicly deployed app. The lab trusts local callers that can reach the listener: they can read/change its shared in-memory state and explicitly activate the configured provider account. Loopback Host validation and same-origin writes prevent remote browser access, not access by other programs on the same machine. Run it only on a machine whose local users and programs you trust; do not publish or reverse-proxy the listener.

## Defaults and behavior

- Site: **Civic Center Plaza, 37.7795, -122.4176**, immediately east of San Francisco City Hall ([coordinate reference](https://en.wikipedia.org/wiki/Civic_Center_Plaza)). Coordinates are editable.
- Critical zone: **100 yards = 91.44 meters**, a horizontal radius at **all altitudes**. This is not a vertical distance or approved operating exclusion zone. Feed search radius is independently configurable, defaulting to 25 nautical miles.
- Default release: **10 continuous minutes of fresh clear observations after the last detection**. Aircraft still inside never release just because a timer expires. The alternative, **on exit**, still requires a newer usable clear snapshot. Both modes start inhibited while establishing a clear feed.
- Live polling: **30 seconds** by default (120 calls/hour), configurable from 5 to 120 seconds. The browser reads cached state every second, not the upstream API. Live polling continues until **Use demo** or server shutdown; keep provider quotas in mind. A 429 honors `Retry-After` and never retries faster than the configured interval.
- Position age is limited to 30 seconds; snapshots expire after three polling intervals. Outages, stale data, and manual blackout inhibit the preview. The timer cannot clear an outage. Missing positions never establish absence of aircraft.
- Demo scenarios cover entry, departure, and feed outage. Switching feeds or applying settings resets the preview/clear hold but preserves manual blackout until explicitly released. Settings and manual blackout are in-memory only and reset on server restart.
- The map shows up to five minutes of observed aircraft trails (bounded to 64 points per aircraft). **Motion** interpolates between received positions and stops at the last report; it does not predict future routes or extrapolate aircraft positions. **Trails** and **Motion** can be toggled independently. Reduced-motion preferences disable animation. Trails reset when the feed/site/search area changes, disappear with removed aircraft, and break across long gaps or reordered positions. Blackout decisions always use reported positions, never the visual interpolation.

This is a feed explorer and behavior simulator, **not a hardware interlock or an airspace-clearance system**. A small radius and slow remote snapshots can miss aircraft crossing between observations. The app intentionally never sends output commands.

## Architecture and verification

`server/service.ts` owns the provider, bounded polling, cache, and existing lockout engine. `server/http.ts` exposes a small same-origin JSON surface through a Vite plugin. `src/model.ts` is the shared type/default contract; UI, map, and settings are separate React modules. Credentials stay entirely on the Node side.

`src/aircraft-layer.ts` owns the display-only marker lifecycle, bounded history, and animation scheduler. `AircraftLayerOptions` configures history retention, point limits, gap handling, and maximum animation duration independently of feed polling or lockout policy. Animation frames are scheduled only while aircraft are moving and are canceled when the layer is cleared.

```sh
pnpm --filter @wavegrid/flight-radar build
pnpm --filter @wavegrid/flight-radar lint
pnpm --filter @wavegrid/flight-radar test
```

Tests run the local HTTP boundary and real adapter/decision engine with injected mock responses. They do not use a real key or any external endpoint. Live mode is refused whenever `CI` or `GITHUB_ACTIONS` is set, **even if a key is present**. Do not add the key to CI secrets or workflows.

Live flight data: [adsb.lol](https://www.adsb.lol/docs/open-data/api/), ODbL 1.0. Basemap: © OpenStreetMap contributors. Demo aircraft are synthetic.
