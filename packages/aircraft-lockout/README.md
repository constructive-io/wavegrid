# Aircraft monitoring

WaveGrid's optional, **supplemental warning-only** aircraft monitor. It does not establish that airspace is clear and does not replace the approved site procedures, safety observers, a physical shutter, or an independent emergency stop. See the [aircraft safety operations guide](../../docs/aircraft-safety.md) for modes, defaults, audit records and recovery.

## Configuration

Save the aircraft policy from **Aircraft settings** in the Show UI as a project admin, from Desktop → Aircraft, or via `wavegrid projects config set aircraftLockout '<json>'`. Toggle monitoring with `wavegrid projects config set aircraftLockout.enabled true|false`. An absent policy disables monitoring. Restart the brain after changing policy or credentials, and restart receivers with the same updated policy for live automation. Verify the configured `readsb` file or loopback URL on the brain host.

Example for an offline/mock test, **not site recommendations**:

```json
{
  "enabled": false,
  "site": { "lat": 0, "lon": 0 },
  "radiusNm": 2,
  "warningRadiusNm": 3,
  "pollIntervalMs": 1000,
  "maxSnapshotAgeMs": 3500,
  "maxPositionAgeMs": 5000,
  "clearHoldMs": 10000,
  "minLockoutMs": 0,
  "resumeRampMs": 0,
  "vanishedTrackMs": 150000,
  "vanishedTrackHealthyPolls": 3,
  "maxFutureSkewMs": 2000,
  "warningFlash": { "enabled": true },
  "providers": [{ "id": "readsb", "path": "/run/readsb/aircraft.json" }, { "id": "adsb-lol" }]
}
```

- Providers are an **ordered failover list**: only the primary polls while healthy. A secondary starts only when the primary is unhealthy (errors, stale, rate-limited, or quota-exhausted) and stops after `failbackHealthyPolls` consecutive healthy primary polls (default 3). Missing or stale data cannot establish clearance. Acknowledgment and false-positive reports only affect notification workflows.
- When the configured list is only `adsb-lol`, WaveGrid implicitly appends `adsb-fi` as an **emergency** failover unless `implicitFallback: false`. adsb.fi's public API is personal/non-commercial — use a licensed backup for commercial shows.
- Poll intervals include ±10% jitter so co-located machines do not lockstep. Optional per-provider `budgetMode: "pace"` lengthens the interval (up to `maxPollMs`, default 60 s) so remaining quota lasts until the provider reset; if that would exceed the safety ceiling, WaveGrid warns instead of slowing down and relies on failover.
- Pause the feed (`enabled: false` / Aircraft feed switch / Resume feed) to stop every provider request while WaveGrid keeps running. Output stays denied while paused.
- A nearby track that vanishes from the feed stays **unknown** until outward evidence appears, or until `vanishedTrackMs` of consecutive healthy hazard-free primary polls (at least `vanishedTrackHealthyPolls`) retires it; feed failure resets that window, and clear hold still applies afterward.
- `maxFutureSkewMs` tolerates small provider clock skew ahead of the local clock so millisecond NTP jitter does not invalidate an otherwise healthy snapshot.
- Output automation is off by default. When explicitly enabled, `radiusNm` is the protected radius and `warningRadiusNm` is the wider notification radius. See the operations guide for live permit requirements.

## Providers and API credentials

Enter or clear credentials in the admin settings; the appstash project secrets file stores them separately from project config, without project export. The browser only receives set/unset and, for values longer than four characters, a suffix. Environment variables override stored credentials. No cloud key is needed for the local feed.

For a backup plan, start with independent on-site reception and a licensed remote feed. Check both feeds at the site, including low-altitude coverage and outages. Remote feeds are polled even while on standby, so budget their quotas accordingly. Do not use adsb.fi or OpenSky commercially without the applicable permissions. FR24 is not a v1 adapter; standard terms prohibit backfilling other real-time feeds.

| Provider | Setup, access, and limitations |
| --- | --- |
| [Local readsb / dump1090-fa](https://github.com/wiedehopf/readsb/blob/dev/README-json.md) | Recommended first source to evaluate. Local absolute path or HTTP(S) loopback URL to `aircraft.json`, typically written every second. No key, external quota, or internet dependency. Unsuitable antenna placement, decoder, frequency (1090 versus 978 MHz UAT) and terrain can prevent detection. |
| [adsb.lol](https://www.adsb.lol/docs/open-data/api) | Cloud primary for many installs. Requires a [key](https://www.adsb.lol/request) (`ADSB_LOL_API_KEY`). **Commercial shows need a [sponsor](https://www.adsb.lol/sponsor) plan** (tower 7,200/day or approach 18,000/day, with burst windows). Free and feeder keys are personal/non-commercial only. Over quota returns HTTP 429 with `Retry-After`; the daily window is a fixed 24h bucket aligned to the Unix epoch — WaveGrid uses reset / Retry-After headers, not local midnight. Optional `dailyRequestLimit` caps below the plan. |
| [adsb.fi](https://github.com/adsbfi/opendata) | **Emergency failover only.** Keyless public v3 point API, 1 req/s. Personal/non-commercial license — disable with `implicitFallback: false` when you have another licensed backup. |
| [OpenSky](https://openskynetwork.github.io/opensky-api/rest.html) | This integration requires OAuth2 client credentials (`OPENSKY_CLIENT_ID` and `OPENSKY_CLIENT_SECRET`), 4,000 daily credits or 8,000 for active feeders, bounding boxes cost 1–4 credits each, 5 s authenticated state resolution. [Written license](https://opensky-network.org/about/terms-of-use) required for live automation or commercial use. |
| [Airplanes.live](https://airplanes.live/api-docs/) | Not integrated. Public data typically 1 req/s. [Terms](https://airplanes.live/terms-of-use/) restrict ordinary access; check intended commercial use with provider. |
| [ADS-B Exchange](https://www.adsbexchange.com/community/developer-hub/) | Not integrated. RapidAPI key/subscription, community non-commercial $10/mo for 10,000 requests; commercial use requires separate licensing. |
| [Flightradar24](https://fr24api.flightradar24.com/docs/credit-overview) | Not integrated. Separate bearer token/subscription, from $9/mo. Light positions cost 6 credits per returned aircraft. Standard terms restrict supplementing other real-time feeds. |

Coverage varies by antenna/network and site. Treat snapshot freshness and last aircraft-position age separately. Point-style sources usually return degree coordinates, feet, knots and true track degrees; OpenSky state vectors return meters and m/s, which the adapter converts. All providers are bounded by poll timeouts and HTTP rate-limit backoff.
