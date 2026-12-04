# Shelly plugs

WaveGrid controls Shelly smart plugs over local HTTP, independently of OSC and
BEYOND. Put the executing laptop and all the plugs on a reachable venue
LAN/VLAN (avoid Wi-Fi client isolation). Use DHCP reservations or stable local
hostnames. Don't expose the Shelly HTTP API to the internet.

Add this to the project's `config` in its `.wavegrid` file, reopen the file,
and restart the brain:

```json
{
  "shelly": {
    "plugs": [
      { "id": "foh", "label": "Front of house", "host": "192.168.1.50", "channel": 0, "enabled": true }
    ]
  }
}
```

**Direct (default):** The brain makes the HTTP calls and must be on the plugs'
LAN or have a private route to it.

**Cloud brain:** Set `"via": "receiver"` and `"receiverId": "<venue-device-id>"`
in `shelly`. Load the same plug config on the brain and on the designated
on-site receiver; get its device ID from the receiver's
`~/.wavegrid/config/device.json`. The receiver dials out to the brain over the
existing WebSocket, makes HTTP calls only to its locally configured plugs, and
returns status; no inbound connection to the site network is needed. Restart
both processes after config changes.

Use a hostname or IP with an optional port. Leave `generation` unset (or use
`"auto"`) to detect it, or specify `1`, `2`, or `3`. Most plugs use channel
`0`. Enabled plugs show up in the operator **Power** tab. The brain polls for
status and reports an unreachable or unauthenticated plug as offline.

If the device requires auth, store its password in the local WaveGrid project
secrets on the executing machine (brain in direct mode, venue receiver in
receiver mode), not in the project file. The client uses the device's
`admin` username, with Basic auth on Gen1 and Digest auth on Gen2/Gen3:

```sh
read -rs WAVEGRID_SHELLY_PASSWORD
export WAVEGRID_SHELLY_PASSWORD
wavegrid shelly password foh
unset WAVEGRID_SHELLY_PASSWORD
```

For development without hardware, run `wavegrid shelly simulate --gen 2`
(use `--gen 1` for the relay API). Set `WAVEGRID_SHELLY_PASSWORD` in the
simulator's environment to test authentication. Point a test project at the
printed loopback address. `wavegrid shelly status foh` (or `on`/`off`)
contacts the device directly, so run it from a machine with the same network
access as the brain. The simulator isn't a substitute for testing real hardware.

## Example: five frames of bubble machines

For the Five Frames installation, use two plugs per frame, with both plugs in
the same group and the same order. Put one venue receiver and all five truss
boxes on a LAN/VLAN that reaches each box. Example `shelly` section (addresses
are illustrative):

```json
{
  "via": "receiver",
  "receiverId": "<venue-device-id>",
  "plugs": [
    { "id": "f1-a", "label": "Frame 1 A", "host": "192.168.20.11", "channel": 0, "group": "frame-1", "order": 1, "enabled": true },
    { "id": "f1-b", "label": "Frame 1 B", "host": "192.168.20.12", "channel": 0, "group": "frame-1", "order": 1, "enabled": true },
    { "id": "f2-a", "label": "Frame 2 A", "host": "192.168.20.21", "channel": 0, "group": "frame-2", "order": 2, "enabled": true },
    { "id": "f2-b", "label": "Frame 2 B", "host": "192.168.20.22", "channel": 0, "group": "frame-2", "order": 2, "enabled": true },
    { "id": "f3-a", "label": "Frame 3 A", "host": "192.168.20.31", "channel": 0, "group": "frame-3", "order": 3, "enabled": true },
    { "id": "f3-b", "label": "Frame 3 B", "host": "192.168.20.32", "channel": 0, "group": "frame-3", "order": 3, "enabled": true },
    { "id": "f4-a", "label": "Frame 4 A", "host": "192.168.20.41", "channel": 0, "group": "frame-4", "order": 4, "enabled": true },
    { "id": "f4-b", "label": "Frame 4 B", "host": "192.168.20.42", "channel": 0, "group": "frame-4", "order": 4, "enabled": true },
    { "id": "f5-a", "label": "Frame 5 A", "host": "192.168.20.51", "channel": 0, "group": "frame-5", "order": 5, "enabled": true },
    { "id": "f5-b", "label": "Frame 5 B", "host": "192.168.20.52", "channel": 0, "group": "frame-5", "order": 5, "enabled": true }
  ]
}
```

**Burst** pulses all selected plugs at once; **Wave** pulses each group in
order (an ungrouped plug gets its own step). **Advanced** controls the target
group, pulse length (default 3 seconds), step delay (default 0.75 seconds) and
direction. **Stop all plugs** cancels queued pulses and requests off for all
enabled plugs. Every burst/wave pulse also requests a device-side switch-off
timer, so a network or brain outage does not cancel the timer. Confirm the timer
on real hardware before the show. Manual **On** stays on until switched off.
The tab is for signed-in operators; it does not expose a public switch. Shelly
control is independent of aircraft safety.
