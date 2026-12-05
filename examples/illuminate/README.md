# Illuminate demos: Civic Center

These are simulation-only [Vim3D Spec 2](https://github.com/pyramation/vim3d/blob/cb8e9a9/docs/SPEC-2.md) scenes for `@vim3d/core` 0.2.2. Each entry includes `civic-common.inc`, which assembles the venue and five frame structures (`civic-venue.inc`), 30 surveyed fixture markers and their visual heads (`civic-rig.inc`), ten bubble-machine models and three bubble proxies (`civic-bubbles.inc`), and camera and lighting setups (`civic-cameras.inc`). Keep the entry and its assets together. All pieces use the same Civic Center positions and one unit per metre.

| Entry | Shot | Additional asset |
| --- | --- | --- |
| [01 Walkthrough](01-walkthrough.vim3d) | The `Tour` camera follows a rail down toward the frames. A `ch:spring` eases the aim as the look-at target shifts down the installation; the rail itself is sampled at vertices. | None |
| [02 Five Frame Wave](02-five-frame-wave.vim3d) | From `Overview`, RGB ramps color all 30 fixture heads, with an eight-sample phase offset between frame structures. `cycle` wraps the track and `range` bounds RGB to 0–1. | [`wave.chan`](wave.chan), a repeating 60-sample rise and fall |
| [03 Music and Bubbles](03-music-and-bubbles.vim3d) | `BubbleCloseup` shows the centre heads reacting to bass, loudness, and onset. A `ch:lag` smooths the bass before it is remapped to bounded color. Bubbles rise and fade while a timed edit lights two outlets at frame 15 and holds until the reset at 75. | [`music-features.json`](music-features.json), a synthetic, precomputed feature track (no soundtrack or audio analysis required) |

In the Wave Grid viewer, choose a piece under **Illuminate demos**, then play, pause, restart, or scrub frames 0–119. Each piece plays at 30 fps from its authored `view camera`. Bubble motion and fixture colors are visual stand-ins, not physics, fixture metadata, or commands to real devices. There are no Wave Grid companions because all three pieces depict their fixtures directly.

The demo buttons load these bundled files through Spec 2 core as authored, with no version line. The file picker always uses the existing static importer for local `.vim3d` files, even files with the same names. For static Civic Center, select the [example](../civic-center.vim3d) and [its companion](../civic-center.vim3d.scene.json) together.
