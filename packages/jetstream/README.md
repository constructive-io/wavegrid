# Jetstream MSP150 plugs

WaveGrid controls MSP150 plugs locally in TypeScript. **Tasmota HTTP** is the
default and requires no vendor account or key. **Stock Tuya** runs locally
after obtaining a per-device key; WaveGrid does not call the cloud at runtime.

## Setup

Place the plugs and the machine that controls them on a reachable private
LAN, without wireless client isolation. Use DHCP reservations or stable local
hostnames; do not expose plug control ports to the internet. MSP150 hardware
and firmware can vary: test one plug before rolling this out.

Add a `jetstream` section to the project's `config` in its `.wavegrid` file,
then reopen the project and restart WaveGrid. For example:

```json
{
  "jetstream": {
    "plugs": [
      { "id": "stage", "label": "Stage plug", "host": "192.168.1.50", "enabled": true },
      { "id": "foh", "label": "Front of house", "host": "192.168.1.51", "enabled": true,
        "transport": "tuya", "deviceId": "<Tuya device ID>", "version": "3.3" }
    ]
  }
}
```

- **Direct** (default): the brain connects to each enabled plug.
- **Remote brain**: set `"via": "receiver"` and `"receiverId": "<venue-device-id>"`
  in the `jetstream` section. Load the same plug configuration on the brain and
  on that receiver, and restart both. The ID is in the receiver's
  `~/.wavegrid/config/device.json`. The receiver makes the LAN connections;
  the brain uses the receiver's existing authenticated WebSocket.

Enabled plugs appear in the signed-in operator's **Jetstream** tab. With a
configured project's network access, use `wavegrid jetstream status <id>`,
`on <id>`, `off <id>` or `toggle <id>` for direct CLI diagnostics.

### Tasmota HTTP (no key)

Tasmota must already be running and configured with a compatible
[MSP150 template](https://templates.blakadder.com/jetstream_MSP150.html).
Confirm the hardware revision before trying firmware changes: newer modules
may not be compatible. Do not open or work on a plug while it is connected
to mains. This transport supports a keyless local Tasmota command endpoint
(`/cm`), including a custom HTTP port in `host`. It does not support
Tasmota web passwords; keep the device on a trusted network. Relay state
and available power, voltage, current, and lifetime kWh come from Tasmota's
`Status 0` output. See the [Tasmota command reference](https://tasmota.github.io/docs/Commands/).

### Stock Tuya LAN (local key)

1. Pair the plug on 2.4 GHz Wi-Fi in Smart Life if supported by your unit.
2. In the [Tuya Developer Platform](https://platform.tuya.com/), create a
   Smart Home cloud project with IoT Core access and link the Smart Life
   account (scan the QR code under Devices → Link Tuya App Account). Choose
   the data center matching the app account's region.
3. Find the plug in the linked devices list, note its device ID, and use the
   API Explorer's **Query Device Details** (`GET /v1.0/devices/{device_id}`)
   to get its `local_key`. This step needs Tuya cloud access. Tuya offers
   trial access for eligible accounts; check current availability and terms
   rather than assuming a free plan. The credential is a per-device 16-byte
   key, not an API subscription key.
4. Add the plug config shown above; set `version` to `"3.3"` (default) or
   `"3.4"` to match the firmware. LAN TCP uses port 6668 unless configured
   otherwise. Only those two LAN protocol versions are supported.
5. Save the local key **on the machine that connects to the plug** (brain for
   direct or named receiver for remote). Do not add it to the project file.

   ```sh
   read -rs WAVEGRID_JETSTREAM_LOCAL_KEY
   export WAVEGRID_JETSTREAM_LOCAL_KEY
   wavegrid jetstream key foh
   unset WAVEGRID_JETSTREAM_LOCAL_KEY
   ```

Re-pairing can change the key. Tuya reads relay DP 1 and the standard socket
metering DPs for amps, watts and volts when reported by the device; it does not
treat incremental energy counters as lifetime kWh. Stock firmware does not
guarantee that all meters use the same DPs or expose instantaneous readings.

## Driver usage

```ts
import { JetstreamPlug, TasmotaHttpTransport } from '@wavegrid/jetstream';

const plug = new JetstreamPlug(new TasmotaHttpTransport('192.168.1.50'));
await plug.set(true);
const status = await plug.getStatus();
```

`TuyaLanTransport` accepts a `readKey` callback for local credential storage.
Implement `JetstreamTransport` to add another backend without changing how
the plug is controlled. Device responses, not assumed command success,
determine the displayed relay state. Unavailable telemetry is omitted.
