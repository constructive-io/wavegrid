# Illuminate demos: Civic Center

These are simulation-only [Vim3D Spec 2](https://github.com/pyramation/vim3d/blob/24f00d3/docs/SPEC-2.md) scenes. Each entry includes `civic-common.inc`, which assembles the venue and five frame structures (`civic-venue.inc`), 30 surveyed fixture markers and their visual heads (`civic-rig.inc`), ten bubble-machine models and three bubble proxies (`civic-bubbles.inc`), and camera and lighting setups (`civic-cameras.inc`). Keep the entry and its assets together. All pieces use the same Civic Center positions and one unit per metre.

| Entry | Shot | Additional asset |
| --- | --- | --- |
| [01 Walkthrough](01-walkthrough.vim3d) | The `Tour` camera moves from a high view along the site down toward the frames, looking at the installation. | None |
| [02 Five Frame Wave](02-five-frame-wave.vim3d) | From `Overview`, a color wave travels through the 30 fixture heads. Each frame structure has an eight-sample phase offset from the preceding one. | [`wave.chan`](wave.chan), a repeating 60-sample ramp up and down |
| [03 Music and Bubbles](03-music-and-bubbles.vim3d) | `BubbleCloseup` shows the centre heads reacting to bass, loudness, and onset. Bubbles rise and fade while timed edits light two outlets. | [`music-features.json`](music-features.json), a synthetic, precomputed feature track (no soundtrack or audio analysis required) |

For a first preview, compile with `@vim3d/core` at 30 fps with `frameCount: 120`, provide the named assets via `readFile`, and evaluate frames 0–119. Pass the camera named above to the renderer; the files do not use `view camera`. Bubble motion and fixture colors are visual stand-ins, not physics, fixture metadata, or commands to real devices. There are no Wave Grid companions because all three pieces depict their fixtures directly. For the existing static viewer, use the [Civic Center example](../civic-center.vim3d) with [its companion](../civic-center.vim3d.scene.json).

The current Wave Grid viewer cannot play these pieces. Its static importer uses `@vim3d/parser` 0.2.0, which rejects the first `include` in a headerless file; each picker attempt reports a filename and line number and leaves the current preview open. The static-includes test supplies that parser's older header **in memory only** to verify the shared geometry. These examples use Spec 2 core as authored, with no version line. Playback in Wave Grid is a separate change.
