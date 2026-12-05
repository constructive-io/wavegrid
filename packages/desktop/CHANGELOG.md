# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.7.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/desktop@0.7.0...@wavegrid/desktop@0.7.1) (2026-12-05)

**Note:** Version bump only for package @wavegrid/desktop

# [0.7.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/desktop@0.6.0...@wavegrid/desktop@0.7.0) (2026-12-05)

**Note:** Version bump only for package @wavegrid/desktop

# [0.6.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/desktop@0.5.2...@wavegrid/desktop@0.6.0) (2026-12-05)

### Features

- **jetstream:** control MSP150 plugs in WaveGrid ([6e84697](https://github.com/constructive-io/wavegrid/commit/6e846973dfabf7781f2d90beb9c4bc994ef27353))

## [0.5.2](https://github.com/constructive-io/wavegrid/compare/@wavegrid/desktop@0.5.1...@wavegrid/desktop@0.5.2) (2026-12-05)

**Note:** Version bump only for package @wavegrid/desktop

## [0.5.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/desktop@0.5.0...@wavegrid/desktop@0.5.1) (2026-12-05)

**Note:** Version bump only for package @wavegrid/desktop

# [0.5.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/desktop@0.4.0...@wavegrid/desktop@0.5.0) (2026-12-05)

**Note:** Version bump only for package @wavegrid/desktop

# [0.4.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/desktop@0.3.0...@wavegrid/desktop@0.4.0) (2026-12-05)

### Features

- **shelly:** smart plug control with burst and wave sequences ([#189](https://github.com/constructive-io/wavegrid/issues/189)) ([0ba747a](https://github.com/constructive-io/wavegrid/commit/0ba747a7e646dbc4d281a85c15aa63229e680dc8))

# [0.3.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/desktop@0.2.0...@wavegrid/desktop@0.3.0) (2026-11-22)

### Bug Fixes

- **cli,desktop:** report when a project-file refresh kept this machine's OSC target ([3cae7de](https://github.com/constructive-io/wavegrid/commit/3cae7de30c98ea363855104e3988298d2b657d75))
- **desktop:** authenticate the embedded UI against a joined brain; isolate the store in desktop tests ([7dc65c1](https://github.com/constructive-io/wavegrid/commit/7dc65c1edc84f84744ac1470cae393389f1f4df7))
- **desktop:** reset the import dialog on Close, and mention .wavegrid files ([c4938c0](https://github.com/constructive-io/wavegrid/commit/c4938c0545fdb129d6c77175e8557069d8164eba))
- **receiver:** prefer configured brain over discovery ([a3832f4](https://github.com/constructive-io/wavegrid/commit/a3832f4b1c3908a6d7f53e8c0ba5fe7e4931a0b2))
- **settings,layout:** import keeps the local OSC target; inline layouts export as JSON, not the default preset ([a5320f0](https://github.com/constructive-io/wavegrid/commit/a5320f0230fc78652082604d2f6c111fd21aa1ce))

### Features

- .wavegrid project files kept outside the repo, plus explicit fixture layouts ([f4b2146](https://github.com/constructive-io/wavegrid/commit/f4b2146d7b6cdc2088880a69c36a76dd341ecd2a))
- **desktop:** Join a brain receiver-only mode ([ea220a0](https://github.com/constructive-io/wavegrid/commit/ea220a0f66ed0f5fcb75489614b5219a677980d8))
- **desktop:** Layout route picks the preset from the known list instead of a free-text id ([9a6b7c8](https://github.com/constructive-io/wavegrid/commit/9a6b7c8862c7bc30bdc5c62b66127594ef943f30))
- projector fixture kind, interleaved 12x2 layout, dormant projector control API ([871c274](https://github.com/constructive-io/wavegrid/commit/871c27409896dfcfbfb5aaf0595ad5cd2278f77d))

# [0.2.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/desktop@0.1.0...@wavegrid/desktop@0.2.0) (2026-09-17)

### Bug Fixes

- **auth:** enforce session revocation on live sockets and add a sign-out button ([997b6ae](https://github.com/constructive-io/wavegrid/commit/997b6ae01a8b89117d4221a33c3ccbbbdb66f28a))
- **desktop:** centre the brand and project tiles on the collapsed icon rail ([0080a1a](https://github.com/constructive-io/wavegrid/commit/0080a1a941f83814f6c67143f59267dd4c56523b))
- **desktop:** externalize @wavegrid/doctor so main.js stops requiring ws itself ([99f794e](https://github.com/constructive-io/wavegrid/commit/99f794ea573440fabdf05e9d1b6bc5c262ebf7f1))
- **desktop:** give the show's receiver the selected project's OSC target ([da89e52](https://github.com/constructive-io/wavegrid/commit/da89e5279be9690bc18f65e605b955170885c654))
- **desktop:** keep electron-forge start working from packages/desktop under pnpm ([e7b80da](https://github.com/constructive-io/wavegrid/commit/e7b80da8082b6f1ae63b318ab400a606a1d44d3a))
- **desktop:** keep the native laser view out of the way and on the current project ([95a1189](https://github.com/constructive-io/wavegrid/commit/95a11896d8deceddf5d0a889b1c7d0cb1aa612dd))
- **desktop:** load forge makers only when making artifacts ([4e2d340](https://github.com/constructive-io/wavegrid/commit/4e2d34040ad5aba5649256b0f40712e6092f61c6))
- **desktop:** make user delete work, refetch panels on a project change ([daf827a](https://github.com/constructive-io/wavegrid/commit/daf827a168081eec806856f7417d881152fe5066))
- **desktop:** recover the embedded laser view when a project switch restarts the brain ([cb631e6](https://github.com/constructive-io/wavegrid/commit/cb631e6024813ee84bbe1fa74e6a253d12e4e9cb))
- **osc:** default the BEYOND host to 127.0.0.1 ([b97d1b5](https://github.com/constructive-io/wavegrid/commit/b97d1b5834537772c55b0be5efb5f2ce2a2cfc87))

### Features

- **desktop,doctor:** scan-to-open QR, network diagnostics, scrollable tool panel ([a37d30b](https://github.com/constructive-io/wavegrid/commit/a37d30b69a2f139bba0659414b1a7d4e10ee272f))
- **desktop,ui:** sign the embedded artist UI in so a project switch doesn't ask for a password ([9397445](https://github.com/constructive-io/wavegrid/commit/939744535b092495953e377fff83dbac5b41749b))
- **desktop:** group the sidebar by Run/Set up/Advanced behind one project switcher ([5ce1571](https://github.com/constructive-io/wavegrid/commit/5ce15711bdec776751c1a559212cdcc3e6a608e7))
- **desktop:** OSC debugging moves into Output, and looks stay in the show UI ([7b7188e](https://github.com/constructive-io/wavegrid/commit/7b7188ec9895808301b3422c4a4a85b7958750cc))
- full-screen embedded show UI, and speed+fade as the fixed master sliders ([dac9ecf](https://github.com/constructive-io/wavegrid/commit/dac9ecf3bae648d6472252a0a4018989985a2eb5))
- **layout:** concentric ring layouts — hollow centres, symmetric discs, per-project shorthand ([8c97330](https://github.com/constructive-io/wavegrid/commit/8c973305d8341de2de7de8b1975d9e2b8dc75444))
- probe the OSC target, default BEYOND to 8000, add an in-app OSC debugger ([db95d9e](https://github.com/constructive-io/wavegrid/commit/db95d9e47aa68f1e70e88bec852f2fc870de2793))
- **ui,desktop:** explain a red connection dot + follow the project in use ([5848cf6](https://github.com/constructive-io/wavegrid/commit/5848cf6ca704e867380ae687614df014c94a87fe))

# 0.1.0 (2026-08-09)

### Bug Fixes

- **desktop:** local light-map edits, flag duplicates instead of cascade-swap ([6c28bdf](https://github.com/constructive-io/wavegrid/commit/6c28bdf20b61f344b32b332bbf2e33df430bd4e8))
- **desktop:** make electron-forge start work under pnpm ([98a5e24](https://github.com/constructive-io/wavegrid/commit/98a5e24cbca698f80a98eed5047000150a63e9ee))

### Features

- **access,desktop:** named access keys + two-column lights debugger ([933e088](https://github.com/constructive-io/wavegrid/commit/933e0880f6eeebf824727a8ba33cecd6be1ff8cf))
- **access:** admin/operator roles + server-side login sessions ([e5b7156](https://github.com/constructive-io/wavegrid/commit/e5b7156b1fe6ec32c163e13de75ce724b4c35ed7))
- **access:** shared guest passphrase — one low-privilege operator to hand out ([70cec2d](https://github.com/constructive-io/wavegrid/commit/70cec2d394e15a5ba190098e6053c0027e21f2d7))
- **desktop,doctor:** live Status dashboard + receiver controls ([6ff6e4a](https://github.com/constructive-io/wavegrid/commit/6ff6e4af8e5227c4c19befeb38ca6f47a178a3e9))
- **desktop,settings:** named light-map library + active-selection ([b7cdf30](https://github.com/constructive-io/wavegrid/commit/b7cdf300eba314a4e2c03b56788bb4b003615490))
- **desktop:** bring Constructive brand icons, loader, and boot splash ([8c7cce3](https://github.com/constructive-io/wavegrid/commit/8c7cce30ce4fb9417f41d8a4a635a634af5d02f9))
- **desktop:** canvas light-map debugger — tap-to-map, identify, auto-map ([861fded](https://github.com/constructive-io/wavegrid/commit/861fded9dc52e9c51583f7e50b63dd406a3f3fa3))
- **desktop:** create-project wizard + project config editor ([648fd66](https://github.com/constructive-io/wavegrid/commit/648fd662ca0ff033e780b8d3fa84952728eb0a6a))
- **desktop:** Devices admin route — list, rename, assign/clear shard ([ced4607](https://github.com/constructive-io/wavegrid/commit/ced460762a72343292f83895208c60b372194f7d))
- **desktop:** Electron admin shell embedding the laser UI (Phase 0+1) ([859283c](https://github.com/constructive-io/wavegrid/commit/859283cb9c08c7a6ee68a052f40511699aa20b02))
- **desktop:** export/import a project through native file dialogs ([6ed8e5b](https://github.com/constructive-io/wavegrid/commit/6ed8e5b5aecdca3a46180dc81cf910b4602db775))
- **desktop:** light-map debugger (Lights route) ([7300a15](https://github.com/constructive-io/wavegrid/commit/7300a15d496692d9e0c484a80b371835d42b2168))
- **desktop:** OSC output route + mDNS brain discovery in Devices ([ec70005](https://github.com/constructive-io/wavegrid/commit/ec700050ba0c02b5871564701821b7f195dd2c0b))
- **desktop:** show the brand icons and loader at runtime ([6d40ce5](https://github.com/constructive-io/wavegrid/commit/6d40ce5d8c8f998ebc552eece6121a14267bd81e))
- **desktop:** users + secrets admin (Users & Secrets route) ([b452609](https://github.com/constructive-io/wavegrid/commit/b452609bc63de8a563de81dbcfe309d3d8bb26a8))
- **settings,cli,desktop:** clear all — wipe the store behind a typed confirm ([c057b65](https://github.com/constructive-io/wavegrid/commit/c057b65b81dc0645ca8a626244aff6d2df82e620))
