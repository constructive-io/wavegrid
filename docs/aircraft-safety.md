# Aircraft safety operations · Illuminate × Nu Salt Laser

**WaveGrid warns; site personnel and approved equipment must protect the airspace.** ADS-B has coverage gaps and cannot establish safe airspace. Keep human observers, approved show procedures, physical shutters/interlocks, and a hardwired emergency stop independent of the brain, browser, network, providers and receiver. Have the responsible site operator verify the independent shutdown and reset procedure before operation. This software neither installs nor tests that physical circuit.

## Set up in warning-only mode

When monitoring is enabled, tap the airplane button in the Show toolbar to open or close the aircraft card. The button sits apart from the rotate and flip controls. The airplane is neutral when clear, amber when status is unknown, and red when an aircraft is inside the protected radius or a potential hazard is detected. The card opens automatically when aircraft are detected, a warning arrives, or status becomes unknown. An unacknowledged warning keeps the card open, as do Settings and Details. “Clear” means no aircraft were reported inside the radius, not that the airspace is safe. When monitoring is off, the airplane button is hidden; the card still appears if an active warning needs attention.

To turn monitoring on, use **Layout → Aircraft safety** in the desktop app or enable it in the project configuration. Once monitoring is active, admins can also open **Settings** on the Aircraft safety card. Enter your site latitude and longitude, and pick a protected radius in statute miles (mi) using a preset, the slider, or the number field. Save and restart the brain. Simple saves keep advanced choices unchanged. Open **Advanced** for provider, simulation and other settings; policy JSON continues to use nautical miles (NM). **Stop** and **Acknowledge** remain available while the settings sheet is open. Open **Details** for feed health, warning priority and timestamps.

On the operator console, select **Enable sound** and verify audio when running a test scenario; browsers require a user gesture before playing sounds. Use a feed you are authorized to use: configure a licensed source or on-site readsb for a commercial show rather than assuming rights to the default public feed. Source access and polling quotas are documented in the [provider guide](../packages/aircraft-lockout/README.md).

| `autoOff` | `autoOn` | Requested mode | Offline behavior |
| --- | --- | --- | --- |
| false | false | `WARNING_ONLY` | Visual and audible warnings; no aircraft-triggered hardware command. |
| true | false | `AUTO_OFF_MANUAL_ON` | Simulate suspend on hazard or unknown; resume only after a healthy hold and authorized confirmation. |
| true | true | `AUTO_OFF_AUTO_ON` | Simulate automatic suspend/resume; reserved for future approval and certification. |
| false | true | Invalid | Rejected. |

Both flags default to false and, on their own, only drive replays. Setting `liveAutomation: true` alongside `autoOff: true` applies the chosen mode to live output; it defaults to false, so the live brain stays in `WARNING_ONLY` until a site turns it on. Before enabling live automation, require independent safety validation, applicable FAA review and site-specific approved limits. See [FAA AC 70-1B](https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC70-1B_with_chg1.pdf) and [FAA Order JO 7400.2 Ch. 29](https://www.faa.gov/air_traffic/publications/atpubs/pham_html/chap29_section_2.html). WaveGrid makes no claim of AS6029 compliance or FAA approval.

With `liveAutomation` on, the brain blanks every frame it sends while the sky is not known to be clear (aircraft in the protected ring, stale or failed feed, start-up, operator suspension), and receivers that hold the same saved policy only output while they hold a fresh signed permit. The brain signs with the key referenced by `WG_AIRCRAFT_PERMIT_PRIVATE_KEY_FILE`, or, when that is unset, with a pair it creates as `aircraft-permit.key` / `aircraft-permit.pub` in its state directory. Every receiver needs the matching public key via `WG_AIRCRAFT_PERMIT_PUBLIC_KEY_FILE` (a receiver sharing the brain's state directory finds it by itself) and an identical `aircraftLockout` policy; a receiver without the policy relies on the brain's blanked frames alone. With `autoOn: false`, output resumes only after an operator confirms on fresh, clear observations; a warning acknowledgment is not confirmation. With `autoOn: true`, it resumes once the monitor reports clear after the hold time, unless an operator suspended it.

## How the monitor works

1. The provider adapters normalize timestamped snapshots. The brain polls sources separately with timeouts and rate-limit backoff. The first healthy feed is primary; fresh hazards from all feeds count.
2. The risk evaluator checks the protected circle, proximity band, optional altitude ceiling, position age and projected course. The hold is measured over new healthy observations and restarts on failover. An aircraft that disappears after entering the monitored area goes to **unknown** until fresh outward evidence; it is not reported as departed.
3. The notification layer emits a visual incident and an audible alert. If acknowledgment is required, it repeats the audible alert at a configured interval until acknowledged. Escalation is immediate. An authenticated operator can acknowledge the current warning or file a false-positive note. Acknowledgment does not clear the risk. Reports are audit-only. Neither action alters hardware or interlock eligibility.
4. The [offline replay package](../packages/aircraft-simulation) feeds the same monitor from recorded snapshots. Its in-memory actuator is disconnected from WaveGrid receivers. The replay's emergency stop is a separate latched input; it models, but does not replace, the site's independent physical stop.

| State | What to do |
| --- | --- |
| **Aircraft detected** | A fresh nearby track has been reported outside the hazard criteria. Follow the site observer's procedure. |
| **Potential hazard** | A current or projected position meets the configured protected-volume criteria. Follow the site's immediate safety procedure; do not wait for software output. |
| **Aircraft departure reported** | A newer position reports a tracked aircraft outside the proximity band. This is not permission to resume. |
| **Unknown** | A feed is unhealthy, an observation is missing, a tracked position disappeared, or fresh observations have not met the hold. Treat this as no useful assurance from WaveGrid. |
| **No nearby tracks reported** | Fresh healthy data met the hold without a relevant track. This is not an airspace clearance; ADS-B cannot see every aircraft. |

## Parameters and limits

These are software validation bounds for supplemental monitoring and offline testing, **not** approved operating limits for any site. Configure parameters only within the site-approved envelope and do not use this software to relax that envelope.

| Parameter | Default / accepted values |
| --- | --- |
| `site`, `radiusNm` | Required; latitude ±90°, longitude ±180°, circular protected radius 0.01–200 NM. |
| `warningRadiusNm` | 1.5× protected radius (max 200 NM); must be at least the protected radius and at most 200 NM. |
| `warningFlash` | Omit or set `enabled: false` to disable. When enabled, the Show UI pulses its screen edge on a new warning-zone alert. Default options: `color: "#fbbf24"` (six-digit hex), `periodMs: 1600` (1,000–5,000), `opacity: 0.35` (0.05–0.5), `count: 2` (1–3). Suppressed with reduced motion. Customize in Show UI → Aircraft settings → Advanced. |
| `altitudeCeilingFt`, `altitudeReference` | No ceiling by default; optional −2,000–100,000 ft with explicit barometric or geometric reference (neither is AGL). Missing altitude never suppresses a possible hazard. |
| `lookaheadSec` | 30 s; 0–120 s. Projection adds possible hazards based on reported speed and course; it never proves departure. |
| `providers`, `pollIntervalMs` | adsb.fi by default; up to four distinct ordered sources; 5 s poll, accepted 250–300,000 ms (remote min 1,000 ms). |
| `maxSnapshotAgeMs`, `maxPositionAgeMs` | Feed: max(15 s, 2× poll) by default; accepted 2× poll to 600 s. Position: 15 s default; accepted 1–600,000 ms. |
| `clearHoldMs` | 10 s default; 0–600,000 ms. Counts from the first clear observation. At 0, there is no additional hold, but stale or missing positions still block resumption. |
| `minLockoutMs` | 0 by default; 0–600,000 ms. Minimum from the start of each hazard; a new hazard restarts this timer. A fresh observation must meet both this deadline and the clear hold deadline. |
| `resumeRampMs` | 0 (instant resume) by default; 0–600,000 ms. Live receivers fade brightness up after permit acquisition and still black out immediately when inhibited. New projector cue starts are ignored until the ramp completes; stop commands are unaffected. |
| `proximitySeverity`, `unknownSeverity` | Proximity defaults to advisory (can raise to warning or choose `none` for no warning-zone notification); unknown defaults to warning (can raise to critical); a protected-zone hazard is always critical. |
| `notificationIntervalMs`, `acknowledgementRequired`, `falsePositiveReporting` | 30 s reminder (5–300 s); acknowledgment and reporting enabled by default. |

In Desktop → Aircraft, the amber Warning zone and red Protected zone tabs each have a radius slider and numeric input. In Warning zone, choose Nothing, Show warning (the default), or Show warning + flash screen. Flash settings appear when you select the flash option. Protected-zone hazards always warn. Checking **Apply to live lasers** in Protected zone turns on automatic shutoff and automatic resume, and reveals clear hold (on exit, 10 seconds, 2 minutes, 5 minutes, or a custom duration), minimum lockout, and resume ramp settings. Existing manual-resume or replay-only policies keep their behavior until you change the checkbox or reset to defaults.

The **Monitor aircraft** switch at the top saves independently once a policy exists. It immediately starts or stops polling on a running brain; turning it off cancels in-flight requests and scheduled polls. If live output automation is active, stopping monitoring leaves output inhibited until monitoring is restored and the policy allows output again. The switch does not arm live automation on a brain that started with monitoring off. Arming automation and other policy changes still require a restart. Desktop shows the last logged poll, an estimated next poll, and logged remote poll attempts for the current UTC hour and day. These are counts from the local audit log, not provider billing records; remote-brain activity is unavailable in Desktop.

Poll presets and the rate unit selector remain with the feed settings. Seconds between polls, requests per hour, and requests per day all write the same `pollIntervalMs`; provider backoff can reduce the actual request rate. Changing a live policy requires restarting the brain and receivers with matching saved policy and current software.

## Diagnostics, recovery and audit

- **Unknown or stale:** check feed health and last snapshot time, then check readsb timestamps, receiver/antenna, connectivity, provider keys and quotas. Healthy fallback does not erase an unresolved nearby track. Wait for fresh observations; coordinate with the observer. Do not shorten a hold or dismiss a warning to authorize operation.
- **Missing aircraft:** the audit lists affected track IDs. Use observation or independent approved procedures, not a false-positive report, to reconcile the incident. A restart clears monitor memory; record the reason and continue independent procedures rather than treating a post-restart empty feed as evidence of departure.
- **Unexpected software blackout:** with `liveAutomation` off the monitor has no output interlock. With it on, check the Aircraft safety card first: a stale or rate-limited feed, a missing permit key, or a pending Confirm resume all hold output dark. Stop work through the approved site procedure; inspect receiver/brain versions and connections, ordinary output routing and independent interlocks. An older receiver may still wait for aircraft permits that the current brain no longer issues. Upgrade and verify all components together off-beam; do not bypass an approved interlock or synthesize a permit to recover.
- **Audit:** the brain appends project-local `aircraft-safety.jsonl` under WaveGrid's logs directory (machine logs when no project is active). Entries cover policy activation/settings requests, snapshots and provider failures, airspace transitions, warning emissions and operator actions; replay also records simulated hardware commands. Logs include tracks and operator identities, not API key values. Protect and archive the files per site and provider requirements. If the UI reports an audit write error, inspect filesystem permissions/free space and record the gap separately. The live monitor never produces a hardware command to log.
