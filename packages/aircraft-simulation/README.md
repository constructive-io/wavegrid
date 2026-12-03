# Aircraft simulation

An offline, deterministic replay of normalized observations and operator actions through the live risk and warning pipeline. Output is written to an in-memory actuator only. No network, credentials, operating-system hardware drivers, or WaveGrid receiver are used.

After `pnpm build`, run `node packages/aircraft-simulation/dist/replay.js recording.json policy.json`. The policy uses the same shape as the project's `aircraftLockout` value. Enable each recorder source in `providers`. The output includes a timeline and machine-readable audit events.

```json
{
  "version": 1,
  "steps": [
    {
      "atMs": 1700000000000,
      "source": "adsb-fi",
      "snapshot": {
        "generatedAtMs": 1700000000000,
        "tracks": [{ "id": "example", "lat": 0, "lon": 0, "positionAtMs": 1700000000000 }]
      }
    },
    { "atMs": 1700000001000, "action": "acknowledge", "actor": "sim-operator" },
    { "atMs": 1700000002000, "source": "adsb-fi", "snapshot": null },
    { "atMs": 1700000020000 }
  ]
}
```

Timestamps are nondecreasing epoch milliseconds. A snapshot of `null` records a source outage; an event with only `atMs` advances time to inspect freshness and reminder behavior. Tracks can include `barometricFt`, `geometricFt`, `groundSpeedKt` and `trackDeg`. Other supported actions are `false-positive` (with a `note`), `resume`, `emergency-stop`, and `reset-emergency`. Actor names are trusted test inputs only; they do not authenticate against the actual show. Use only recordings you are permitted to store and replay.
