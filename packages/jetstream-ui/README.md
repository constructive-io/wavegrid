# Jetstream operator tab

`@wavegrid/jetstream-ui` provides the touch-friendly React tab for Jetstream
MSP150 plugs. WaveGrid automatically shows **Jetstream** to signed-in
operators when the project has an enabled Jetstream plug. See
[Jetstream plug setup](../jetstream/README.md) for Tasmota and Tuya LAN
configuration and local key storage.

Each card shows relay state and available metering, with large **On** and
**Off** buttons. **Advanced** shows the transport, explains where the Tuya key
is managed, and allows a manual refresh. Keys are never transmitted to or
edited in the operator browser.

To embed the tab in another React 19 operator UI, pass it a validated
`jetstream_status` message (use `parseJetstreamStatus`), the socket connection
state, and a `send` callback. The component uses the same Tailwind utility
classes and theme as the WaveGrid Shelly tab; include this package's
compiled ESM in your Tailwind source scan.
