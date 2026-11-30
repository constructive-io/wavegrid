# Aircraft proximity lockout

WaveGrid's optional, **supplemental** aircraft blackout. It does not establish that airspace is clear and does not replace the approved site procedures, safety observers, a physical shutter, or an independent emergency stop. See [FAA AC 70-1B](https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC70-1B_with_chg1.pdf), [FAA Form 7140-1](https://www.faa.gov/forms/index.cfm/go/document.information/documentID/186172) and [FAA Order JO 7400.2 Ch. 29](https://www.faa.gov/air_traffic/publications/atpubs/pham_html/chap29_section_2.html). FAA acceptance of automated aircraft detection/beam termination requires documentation of AS6029 compliance; WaveGrid does not claim that compliance. ADS-B has gaps, especially low-altitude or nonbroadcasting traffic. Validate the actual site, hardware, firmware, routing and required safety controls before outdoor use.

## Configuration

Save the aircraft policy from **Aircraft settings** in the artist UI as a project admin, from the desktop project config, or via `wavegrid projects config set aircraftLockout '<json>'`. Toggle from the artist or desktop UI, or `wavegrid projects config set aircraftLockout.enabled true|false`. An absent policy leaves current projects unchanged. Stop and restart **the brain and every receiver** on any change to policy or credentials. Ship the same policy to every shard and update all components together; old or unprovisioned receivers are not protected. Verify `readsb` file/loopback configuration on the machine that runs the brain.

Example for an offline/mock test, **not site recommendations**:

```json
{
  "enabled": false,
  "site": { "lat": 0, "lon": 0 },
  "radiusNm": 2,
  "pollIntervalMs": 1000,
  "maxSnapshotAgeMs": 3500,
  "maxPositionAgeMs": 5000,
  "clearHoldMs": 10000,
  "providers": [{ "id": "readsb", "path": "/run/readsb/aircraft.json" }, { "id": "adsb-lol" }]
}
```

- Use decimal latitude/longitude and nautical miles. With no ceiling, all altitudes count. To filter, set `altitudeCeilingFt` and `altitudeReference` (`barometric` pressure altitude or `geometric` WGS84 ellipsoid height, neither is AGL); unknown altitude cannot exclude a track. Optional `lookaheadSec` only adds inhibits, using ground speed and true track. Set `maxSnapshotAgeMs` to at least twice `pollIntervalMs` to allow for polling and response delays.
- Configure only the providers you can use; the settings UI suggests `readsb → adsb-lol → adsb-fi → opensky`. The order in `providers` takes precedence. Every configured and credentialed feed is polled independently. The first healthy provider supplies clear observations; a fresh nearby track from any feed can inhibit. An enabled project starts inhibited and stays inhibited if no feed is healthy. Failover and recovery each restart the full clear hold, even if the new active feed was already reporting clear observations. A stale inside position disqualifies that feed from clearing, and disappearance of a threat requires a new hold. Neither empty snapshots nor cleared holds mean airspace is clear.
- Manual blackout adds an inhibit; releasing it restarts the clear hold. It cannot force laser output on. A protected receiver blacks out without a short-lived signed permit from its configured brain, including on disconnection, and does not relay new light-producing cues while inhibited.
- Repeated forced black goes to mapped WaveGrid outputs; UDP is not a hardware acknowledgement, unmapped channels and independent senders are not controlled, including raw OSC diagnostics. `StopAllNow` also stops other cue playback on the same BEYOND instance. Use a separate approved physical interlock.

## Provisioning signed receiver permits

Create a dedicated Ed25519 key pair for each brain/project. On the brain host, with OpenSSL:

```sh
umask 077
openssl genpkey -algorithm ED25519 -out aircraft-brain-private.pem
openssl pkey -in aircraft-brain-private.pem -pubout -out aircraft-brain-public.pem
```

1. Set `WG_AIRCRAFT_PERMIT_PRIVATE_KEY_FILE` in the brain process's environment to the absolute path of the private PEM. Keep the file readable only by the brain's service account. Never export or copy it to separate receiver machines.
2. Copy the public PEM over a trusted channel to **every** receiver, including each shard. Set `WG_AIRCRAFT_PERMIT_PUBLIC_KEY_FILE` to its absolute path in each receiver process's environment. Protect the public file from unauthorized replacement. In a single-process desktop deployment running both roles, set both variables before launching WaveGrid. These files are local credentials and not part of project sync or project exports.
3. Stop and restart the brain and every receiver after provisioning or replacing keys. Rotate a compromised key before resuming output. A receiver with the policy enabled cannot open without its matching trust key; missing, unreadable, invalid, or mismatched keys do not enable output. An intentionally disabled policy still does not require keys.

Every receiver requests a new permit on connect and polls for renewals every 125 ms without waiting for the previous reply. The brain rate-limits requests per connection and signs only grants. It signs the policy ID, challenge, decision, and lifetime and returns the permit only on the requesting socket. A permit is usable only once, by the receiver that generated the challenge; disconnect discards all outstanding challenges and the lease. The receiver measures the lifetime from the time it **sent** the challenge using its monotonic clock. Transport delay consumes that lifetime, rather than extending it; clock synchronization is not required. A lease lasts at most 1.5 seconds and cannot outlive the brain's remaining snapshot validity.

When the brain inhibits output, it also pushes an immediate revoke without waiting for the next poll. Receivers discard their active lease and any outstanding challenge on receipt. A revoke is unsigned and can only black out a receiver; reopening requires a fresh signed permit.

Signatures authenticate only aircraft permits, not other messages or receiver credentials. Use trusted networks and `wss` where appropriate for the rest of the connection.

## Providers and API credentials

Enter or clear credentials in the admin settings; the appstash project secrets file stores them separately from project config, without project export. The browser only receives set/unset and, for values longer than four characters, a suffix. Environment variables override stored credentials. No cloud key is needed for the local feed.

For a backup plan, start with independent on-site reception and a licensed remote feed. Check both feeds at the site, including low-altitude coverage and outages. Remote feeds are polled even while on standby, so budget their quotas accordingly. Do not use adsb.fi or OpenSky commercially without the applicable permissions. FR24 is not a v1 adapter; standard terms prohibit backfilling other real-time feeds.

| Provider | Setup, access, and limitations |
| --- | --- |
| [Local readsb / dump1090-fa](https://github.com/wiedehopf/readsb/blob/dev/README-json.md) | Recommended first source to evaluate. Local absolute path or HTTP(S) loopback URL to `aircraft.json`, typically written every second. No key, external quota, or internet dependency. Unsuitable antenna placement, decoder, frequency (1090 versus 978 MHz UAT) and terrain can prevent detection. |
| [adsb.lol](https://www.adsb.lol/docs/open-data/api) | First cloud adapter to evaluate. This integration requires a [key](https://www.adsb.lol/request) (`ADSB_LOL_API_KEY`). Free ad hoc 1,000/day, feeder 7,200/day, paid [sponsors](https://www.adsb.lol/sponsor) from €20/month. ODbL 1.0 attribution/share-alike applies; free endpoints are best effort. At 5 s, a four-hour show uses 2,880 calls. |
| [adsb.fi](https://github.com/adsbfi/opendata) | Keyless public v3 point API, 1 req/s. Public access is personal/non-commercial only; get permission before commercial deployment. |
| [OpenSky](https://openskynetwork.github.io/opensky-api/rest.html) | This integration requires OAuth2 client credentials (`OPENSKY_CLIENT_ID` and `OPENSKY_CLIENT_SECRET`), 4,000 daily credits or 8,000 for active feeders, bounding boxes cost 1–4 credits each, 5 s authenticated state resolution. [Written license](https://opensky-network.org/about/terms-of-use) required for live automation or commercial use. |
| [Airplanes.live](https://airplanes.live/api-docs/) | Not integrated. Public data typically 1 req/s. [Terms](https://airplanes.live/terms-of-use/) restrict ordinary access; check intended commercial use with provider. |
| [ADS-B Exchange](https://www.adsbexchange.com/community/developer-hub/) | Not integrated. RapidAPI key/subscription, community non-commercial $10/mo for 10,000 requests; commercial use requires separate licensing. |
| [Flightradar24](https://fr24api.flightradar24.com/docs/credit-overview) | Not integrated. Separate bearer token/subscription, from $9/mo. Light positions cost 6 credits per returned aircraft. Standard terms restrict supplementing other real-time feeds. |

Coverage varies by antenna/network and site. Treat snapshot freshness and last aircraft-position age separately. Point-style sources usually return degree coordinates, feet, knots and true track degrees; OpenSky state vectors return meters and m/s, which the adapter converts. All providers are bounded by poll timeouts and HTTP rate-limit backoff.
