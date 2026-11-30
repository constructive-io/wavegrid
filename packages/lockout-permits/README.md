# Signed aircraft lockout permits

This package implements the Ed25519 wire protocol and receiver-side lease for WaveGrid's supplemental aircraft lockout. Each lease is signed for one receiver-generated challenge and expires relative to the time the request was sent, not when the reply arrives.

See the [aircraft lockout guide](../aircraft-lockout/README.md#provisioning-signed-receiver-permits) for key provisioning and deployment.
