# adsb.lol API reference for Flight Radar Lab

Notes supplied from the key dashboard on November 30, 2026. These limits describe the current key's plan, not every adsb.lol account. Confirm the dashboard before changing request frequency.

Official documentation: [API](https://www.adsb.lol/docs/open-data/api/), [interactive site API schema](https://api.adsb.lol/docs), [re-api documentation](https://re-api.adsb.lol/).

## Authentication and local use

Send the key in the `x-api-key` request header. The app reads `ADSB_LOL_API_KEY` only in its local Node server. Never add it to client code, a `VITE_` environment variable, a committed file, CI secrets, or CI workflows. CI uses mocked responses and refuses live mode even if a key is supplied.

Examples below assume the key is already in the shell environment. They contain no credential. Do not run them with shell tracing enabled.

```sh
# Military aircraft, now.
curl -H "x-api-key: $ADSB_LOL_API_KEY" 'https://api.adsb.lol/v2/mil'

# One aircraft by hex.
curl -H "x-api-key: $ADSB_LOL_API_KEY" 'https://api.adsb.lol/v2/hex/abc123'

# This app's existing adapter: a 25-NM circle around Civic Center Plaza.
curl -H "x-api-key: $ADSB_LOL_API_KEY" 'https://api.adsb.lol/v2/point/37.7795/-122.4176/25'
```

The site API answers one query at a time as JSON. Point queries return the broad feed-search area; the application separately evaluates the 100-yard horizontal critical zone. A wider feed radius does not widen the blackout zone.

## Current key limits

| Window | Request limit | Data limit | Reset |
| --- | ---: | ---: | --- |
| 30 seconds | 20 | — | Every 30 seconds |
| 1 minute | 120 | — | Every minute |
| 1 hour | 300 | — | Every hour |
| 1 day | 1,000 | 1 GB | 00:00 UTC |

The dashboard displays usage as a percentage of the closest limit and uses the same counters as the actual limiter. Limits apply across callers sharing the key, not just this app. The default one call per 30 seconds is 120 calls/hour and reaches 1,000 calls in about 8 hours 20 minutes if no other callers use the key. Click **Use demo** to stop live polling when testing ends.

### HTTP 429

- A rate-limited response carries `Retry-After`.
- Wait until that time before retrying; the adapter supports seconds and HTTP-date forms.
- Repeated rate-limit hits can revoke a free key. Do not retry in a tight loop.
- The app marks the feed unavailable and keeps blackout inhibited during backoff. Its next poll is no earlier than both the configured interval and `Retry-After`.

## re-api query examples

The re-api uses the same network with a query language. Access may depend on the key's plan; these examples are reference material, not an assertion that re-api access was tested for this key. The app currently uses the site point endpoint above.

```sh
# Closest aircraft to Amsterdam, within 100 nautical miles.
curl -H "x-api-key: $ADSB_LOL_API_KEY" 'https://re-api.adsb.lol?closest=52.3,4.9,100'

# All aircraft within 50 nautical miles of Amsterdam.
curl -H "x-api-key: $ADSB_LOL_API_KEY" 'https://re-api.adsb.lol?circle=52.3,4.9,50'

# Lookup by hex, callsign, registration, type, or squawk.
curl -H "x-api-key: $ADSB_LOL_API_KEY" 'https://re-api.adsb.lol?find_hex=3CD6E3'
curl -H "x-api-key: $ADSB_LOL_API_KEY" 'https://re-api.adsb.lol?find_callsign=KLM'
curl -H "x-api-key: $ADSB_LOL_API_KEY" 'https://re-api.adsb.lol?find_reg=PH-BXA'
curl -H "x-api-key: $ADSB_LOL_API_KEY" 'https://re-api.adsb.lol?find_type=B738'
curl -H "x-api-key: $ADSB_LOL_API_KEY" 'https://re-api.adsb.lol?find_squawk=1000'

# Apply a military filter to a circle query.
curl -H "x-api-key: $ADSB_LOL_API_KEY" 'https://re-api.adsb.lol?circle=52.3,4.9,50&filter_mil'
```

## Key dashboard operations

The dashboard shows creation, expiration, last-seen time, request/data usage, and live requests. The live-request table is not stored: keep the page open to watch new calls.

**Rotate key** immediately retires the old key and mints a new one. Limits, usage, rate windows, IP history, and receiver/sponsor links move to the replacement. The retired key remains archived for 30 days, and existing share links stop working. Update the local secret and restart the app after an intentional rotation.

**Share** creates a link to the same dashboard page, expires after one day, and carries no key of its own. Asking again returns the same link and refreshes the day. Treat it as private usage/account information; do not commit dashboard share links.

The dashboard also offers an account-data download and key/data deletion. These are account operations, not part of the app or its tests.

Live flight data is licensed under ODbL 1.0; retain adsb.lol attribution. Demo positions are synthetic.
