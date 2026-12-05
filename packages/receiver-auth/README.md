# @wavegrid/receiver-auth

Brain identity proof for Wavegrid's outbound receiver connections. The
receiver sends a fresh random challenge in the WebSocket upgrade request. The
brain answers in the upgrade response with an HMAC-SHA256 proof, which the
receiver verifies before publishing any connection or inbound message events.
The proof is scoped to the Wavegrid brain-auth protocol, checked in constant
time, and cannot be reused with another challenge.

`BrainAuthenticator` is the prover/verifier interface. Embedders can supply
one to the server's `startServer` options and the receiver's `WebSocketInput`
constructor. Use the same implementation at both ends. The default
`createHmacBrainAuthenticator` takes at least 32 secret bytes; standard
deployments should load that secret from the environment or a protected file
as shown in the [receiver README](../receiver/README.md#authenticate-a-remote-brain).
Use a distinct secret per trust group: any participant that knows that secret
can prove brain identity to that group. TLS is required to protect the upgrade
and all subsequent frames in transit.
