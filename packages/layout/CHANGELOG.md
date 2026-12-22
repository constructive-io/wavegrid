# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [1.9.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/layout@1.9.0...@wavegrid/layout@1.9.1) (2026-12-22)

**Note:** Version bump only for package @wavegrid/layout

# 1.9.0 (2026-12-22)

### Bug Fixes

- **desktop:** give the show's receiver the selected project's OSC target ([777b3e2](https://github.com/constructive-io/wavegrid/commit/777b3e25e9c4b54a7bd029b3b988fa278b1dd7cb))
- **layout:** reject empty perimeters and non-integer grid coordinates in fixtures layouts ([55e120f](https://github.com/constructive-io/wavegrid/commit/55e120fb80a2ae30599e60a76e3f8c70eacbfc18))
- make Wavegrid package exports work in Node ([#205](https://github.com/constructive-io/wavegrid/issues/205)) ([c8c35be](https://github.com/constructive-io/wavegrid/commit/c8c35be6e355efae846a5927fc15a33e8b998a58))
- **settings,layout:** import keeps the local OSC target; inline layouts export as JSON, not the default preset ([ae6cc8b](https://github.com/constructive-io/wavegrid/commit/ae6cc8b8eeba93cfa4b2e2be583e6164d3a30e23))

### Features

- .wavegrid project files kept outside the repo, plus explicit fixture layouts ([4634dce](https://github.com/constructive-io/wavegrid/commit/4634dcefa74a1a31f469ca376eed52b40dda23c4))
- **cli:** wavegrid doctor — local + whole-installation diagnostics ([823568a](https://github.com/constructive-io/wavegrid/commit/823568a6085fbe5d9909d551c7b8b9d6f6788455))
- config-driven layouts (grids/rings/filled rings) + wavegrid CLI ([e523411](https://github.com/constructive-io/wavegrid/commit/e523411c82bdb59e0a99cc83c0e7dfe93372d30f))
- **desktop,settings:** named light-map library + active-selection ([f1a500d](https://github.com/constructive-io/wavegrid/commit/f1a500d55680441dd3dd2a88f0d1efca33b9b7a2))
- **desktop:** canvas light-map debugger — tap-to-map, identify, auto-map ([e8e5e70](https://github.com/constructive-io/wavegrid/commit/e8e5e702bf04fea7eab60b8c4ecf9d626c0f7c5d))
- **desktop:** Join a brain receiver-only mode ([7afb0bf](https://github.com/constructive-io/wavegrid/commit/7afb0bfe61faf6fec849d104735c2d09ba7b9a83))
- Grace numbering that matches the venue, and desktop navigation updates ([b1b2f25](https://github.com/constructive-io/wavegrid/commit/b1b2f254b5ba7ac4b41d6dec6f552ccc7ee09253))
- **jetstream:** control MSP150 plugs in WaveGrid ([8c0dc71](https://github.com/constructive-io/wavegrid/commit/8c0dc71112676b47623df136a1d21941d8320232))
- **layout:** concentric ring layouts — hollow centres, symmetric discs, per-project shorthand ([4b65a26](https://github.com/constructive-io/wavegrid/commit/4b65a264f7334f34eed91217961fd775ca553a8a))
- **layout:** grace-28 preset — 12 + 12 + inner ring of 4 ([f5d0e2e](https://github.com/constructive-io/wavegrid/commit/f5d0e2ecff66d2b5890fe003f1de1cf7c0c071e8))
- **layout:** shared light-map helpers + deterministic auto-map heuristics ([d9235e4](https://github.com/constructive-io/wavegrid/commit/d9235e4a6e36c16a5a43d4cffa106cdf900680b3))
- probe the OSC target, default BEYOND to 8000, add an in-app OSC debugger ([74a13bc](https://github.com/constructive-io/wavegrid/commit/74a13bc66314513a70ac0bf314eb936845cb76f8))
- projector fixture kind, interleaved 12x2 layout, dormant projector control API ([f1e3c51](https://github.com/constructive-io/wavegrid/commit/f1e3c516e16bf75ce8ac0276eca4c066b1cb4535))
- **routing:** one unified routing spec, per-device configs generated from it ([0c6f265](https://github.com/constructive-io/wavegrid/commit/0c6f265cfa73d4061ce925bd230d0ddf4b81c107))
- **settings:** centralize projects, secrets, users & config in an appstash store ([2a02a44](https://github.com/constructive-io/wavegrid/commit/2a02a44b2ce8cf009ab4e4e231cf09375c3340d0))
- **shelly:** smart plug control with burst and wave sequences ([#189](https://github.com/constructive-io/wavegrid/issues/189)) ([6ad66f1](https://github.com/constructive-io/wavegrid/commit/6ad66f1d3aa5e1734f20c72415d24dd21af859e9))
- **sync:** per-project sync.enabled toggle + secrets gate ([c291409](https://github.com/constructive-io/wavegrid/commit/c291409da2c62b2fcf98213f5b36164a94b39431))
- **ui,desktop:** explain a red connection dot + follow the project in use ([408e578](https://github.com/constructive-io/wavegrid/commit/408e5783f2812243f3a3dbcf0dc6cf2171d8ffc9))
- **ui:** Nova tab — ring-motion presets + ring laser-map assignment ([de76651](https://github.com/constructive-io/wavegrid/commit/de76651ef285e016b453d7e798538ac7592aab7b))

# [1.8.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/layout@1.7.0...@wavegrid/layout@1.8.0) (2026-12-05)

**Note:** Version bump only for package @wavegrid/layout

# [1.7.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/layout@1.6.1...@wavegrid/layout@1.7.0) (2026-12-05)

### Features

- **jetstream:** control MSP150 plugs in WaveGrid ([6e84697](https://github.com/constructive-io/wavegrid/commit/6e846973dfabf7781f2d90beb9c4bc994ef27353))

## [1.6.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/layout@1.6.0...@wavegrid/layout@1.6.1) (2026-12-05)

**Note:** Version bump only for package @wavegrid/layout

# [1.6.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/layout@1.5.0...@wavegrid/layout@1.6.0) (2026-12-05)

**Note:** Version bump only for package @wavegrid/layout

# [1.5.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/layout@1.4.0...@wavegrid/layout@1.5.0) (2026-12-05)

### Bug Fixes

- make Wavegrid package exports work in Node ([#205](https://github.com/constructive-io/wavegrid/issues/205)) ([e4bfd19](https://github.com/constructive-io/wavegrid/commit/e4bfd195a4832e4577f74083bba9dfb5ff695663))

### Features

- **shelly:** smart plug control with burst and wave sequences ([#189](https://github.com/constructive-io/wavegrid/issues/189)) ([0ba747a](https://github.com/constructive-io/wavegrid/commit/0ba747a7e646dbc4d281a85c15aa63229e680dc8))

# [1.4.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/layout@1.3.0...@wavegrid/layout@1.4.0) (2026-11-22)

### Bug Fixes

- **layout:** reject empty perimeters and non-integer grid coordinates in fixtures layouts ([c7a2b5a](https://github.com/constructive-io/wavegrid/commit/c7a2b5aa184121c4dd8c984183cd65d28b9f2834))
- **settings,layout:** import keeps the local OSC target; inline layouts export as JSON, not the default preset ([a5320f0](https://github.com/constructive-io/wavegrid/commit/a5320f0230fc78652082604d2f6c111fd21aa1ce))

### Features

- .wavegrid project files kept outside the repo, plus explicit fixture layouts ([f4b2146](https://github.com/constructive-io/wavegrid/commit/f4b2146d7b6cdc2088880a69c36a76dd341ecd2a))
- **desktop:** Join a brain receiver-only mode ([ea220a0](https://github.com/constructive-io/wavegrid/commit/ea220a0f66ed0f5fcb75489614b5219a677980d8))
- **layout:** grace-28 preset — 12 + 12 + inner ring of 4 ([c46959e](https://github.com/constructive-io/wavegrid/commit/c46959eed46c3f5a35cbd285dc66818c6fdc6e09))
- projector fixture kind, interleaved 12x2 layout, dormant projector control API ([871c274](https://github.com/constructive-io/wavegrid/commit/871c27409896dfcfbfb5aaf0595ad5cd2278f77d))

# [1.3.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/layout@1.2.0...@wavegrid/layout@1.3.0) (2026-09-17)

### Bug Fixes

- **desktop:** give the show's receiver the selected project's OSC target ([da89e52](https://github.com/constructive-io/wavegrid/commit/da89e5279be9690bc18f65e605b955170885c654))

### Features

- **layout:** concentric ring layouts — hollow centres, symmetric discs, per-project shorthand ([8c97330](https://github.com/constructive-io/wavegrid/commit/8c973305d8341de2de7de8b1975d9e2b8dc75444))
- probe the OSC target, default BEYOND to 8000, add an in-app OSC debugger ([db95d9e](https://github.com/constructive-io/wavegrid/commit/db95d9e47aa68f1e70e88bec852f2fc870de2793))
- **ui,desktop:** explain a red connection dot + follow the project in use ([5848cf6](https://github.com/constructive-io/wavegrid/commit/5848cf6ca704e867380ae687614df014c94a87fe))

# [1.2.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/layout@1.1.0...@wavegrid/layout@1.2.0) (2026-08-09)

### Features

- **desktop,settings:** named light-map library + active-selection ([b7cdf30](https://github.com/constructive-io/wavegrid/commit/b7cdf300eba314a4e2c03b56788bb4b003615490))
- **desktop:** canvas light-map debugger — tap-to-map, identify, auto-map ([861fded](https://github.com/constructive-io/wavegrid/commit/861fded9dc52e9c51583f7e50b63dd406a3f3fa3))
- **layout:** shared light-map helpers + deterministic auto-map heuristics ([17ce2d2](https://github.com/constructive-io/wavegrid/commit/17ce2d26acfa06f5b1f2a9096188d0fa5143d19e))
- **routing:** one unified routing spec, per-device configs generated from it ([7399ef9](https://github.com/constructive-io/wavegrid/commit/7399ef9e0e08a999c68ee5b8ce261f9beb60cb4d))
- **sync:** per-project sync.enabled toggle + secrets gate ([81e3225](https://github.com/constructive-io/wavegrid/commit/81e32256dbc3fac71546dd45a3cd05cfbf12b113))

# [1.1.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/layout@1.0.0...@wavegrid/layout@1.1.0) (2026-08-06)

### Features

- **ui:** Nova tab — ring-motion presets + ring laser-map assignment ([499cee5](https://github.com/constructive-io/Illuminate/commit/499cee5e449c57954da57e8c231cdbae42832f81))

# [1.0.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/layout@0.4.0...@wavegrid/layout@1.0.0) (2026-08-05)

**Note:** Version bump only for package @wavegrid/layout

# [0.4.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/layout@0.3.0...@wavegrid/layout@0.4.0) (2026-08-05)

### Features

- **cli:** wavegrid doctor — local + whole-installation diagnostics ([623fafd](https://github.com/constructive-io/Illuminate/commit/623fafda6c76d45a3cd8a058ccda4860eae06903))

# [0.3.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/layout@0.2.0...@wavegrid/layout@0.3.0) (2026-08-05)

### Features

- **settings:** centralize projects, secrets, users & config in an appstash store ([c37f8c4](https://github.com/constructive-io/Illuminate/commit/c37f8c4ec076d7a25b7ebb320e1154350273f36c))

# 0.2.0 (2026-08-05)

### Features

- config-driven layouts (grids/rings/filled rings) + wavegrid CLI ([94313a9](https://github.com/constructive-io/Illuminate/commit/94313a9910431d1a1d584069f4c4354450059363))
