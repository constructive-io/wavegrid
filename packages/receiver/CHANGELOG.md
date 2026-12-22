# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [1.9.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/receiver@1.9.0...@wavegrid/receiver@1.9.1) (2026-12-22)

**Note:** Version bump only for package @wavegrid/receiver

# 1.9.0 (2026-12-22)

### Bug Fixes

- 6 command-mode bugs — paint, keepalive, tick order, setSmoothness ([e34d0cd](https://github.com/constructive-io/wavegrid/commit/e34d0cd56a524603c162e107f96bc7099b7ac1f2))
- add crash logging and tick error recovery to receiver ([fbf6045](https://github.com/constructive-io/wavegrid/commit/fbf6045346e81fe772b444394d5722006da5cbf0))
- **desktop:** give the show's receiver the selected project's OSC target ([777b3e2](https://github.com/constructive-io/wavegrid/commit/777b3e25e9c4b54a7bd029b3b988fa278b1dd7cb))
- heart-breathe lingers at full brightness, quick dip at low ([1ab2f04](https://github.com/constructive-io/wavegrid/commit/1ab2f0437ae115906109cad83d59215b6d3cb5f7))
- lower speed minimum to 0.001x and apply speed to receiver patterns ([3fd3845](https://github.com/constructive-io/wavegrid/commit/3fd384560539c4734786799834e3d2caefcc9651))
- orientation transforms on receiver + heart scene + heart-breathe animation ([d10a0db](https://github.com/constructive-io/wavegrid/commit/d10a0db0661bd8a7d83ddd41064be303b5ddd9f0))
- receiver keeps playing active content on signal loss ([f006c55](https://github.com/constructive-io/wavegrid/commit/f006c5560c72744e8c2bb88413e450bd14786eb8))
- receiver lazily initializes grid — no output until first command ([3217c06](https://github.com/constructive-io/wavegrid/commit/3217c062d6797f781b30233011ec59b4933540f5))
- receiver produces zero output until a visual command arrives ([629cee3](https://github.com/constructive-io/wavegrid/commit/629cee3e6a437d0fa6776218be1f6f2365d056f7))
- receiver resets grid to black on visual mode switch ([fb140e7](https://github.com/constructive-io/wavegrid/commit/fb140e7bede319c5b28a2efc4217c8e282a33374)), closes [#81](https://github.com/constructive-io/wavegrid/issues/81)
- receiver starts dark — no color initialization until server sends commands ([8975077](https://github.com/constructive-io/wavegrid/commit/89750771a384f0d63bf18f1f1a1c898a9c828a83))
- **receiver:** hoist @wavegrid/osc for workspace resolution + log real errors on load failure ([cce7ef9](https://github.com/constructive-io/wavegrid/commit/cce7ef9c43502e22d6f9bd3b15fc2c4e0e28161e))
- **receiver:** read light-map from WG_STATE_DIR, resolve routing config from cwd ([866a38d](https://github.com/constructive-io/wavegrid/commit/866a38dc1564fcefc1cfd2dab753216138729562))
- **receiver:** static import of @wavegrid/osc, break circular dep, clean error logging ([7f35811](https://github.com/constructive-io/wavegrid/commit/7f35811d3bbb1b4f72bbae59bb7864b2985f33a2))
- **receiver:** type array as OutputAdapter[] to fix build ([b7eed99](https://github.com/constructive-io/wavegrid/commit/b7eed9979d287f9983c0bbc523328e209174ab9b))
- reject all unauthenticated WebSocket connections ([372d94e](https://github.com/constructive-io/wavegrid/commit/372d94e0b2c1dc52be54815c9158dbc33bc70437))
- remove snap-to-black on mode switch — restore smooth LP crossfade ([513449e](https://github.com/constructive-io/wavegrid/commit/513449e9b1a2123122a059b1f96de58684d8281d))
- resolve ROUTING_CONFIG path relative to workspace root ([bf93add](https://github.com/constructive-io/wavegrid/commit/bf93adda6a28304155deb4c649acb536580d2455))
- speed command now reaches receiver and supports 0.01x minimum ([5db3df6](https://github.com/constructive-io/wavegrid/commit/5db3df600820684fd738d79f924e228bc86d200e))
- speed slider now works correctly on receiver and server patterns ([e5bbfa5](https://github.com/constructive-io/wavegrid/commit/e5bbfa52b25f516d7863e7a9449168db8e1f40a2))
- zero grid cells on clear command in receiver ([9e53c02](https://github.com/constructive-io/wavegrid/commit/9e53c02c4834c7d3a7fe6ee93ee3d5fb9e1c8957))

### Features

- add @illuminate/receiver — brain with independent LP filter + sine fallback ([1bf12db](https://github.com/constructive-io/wavegrid/commit/1bf12db3ebc8364316e8e9b4fef00a61350478d6))
- add QuickJS sandbox for dynamic JS pattern evaluation ([059927a](https://github.com/constructive-io/wavegrid/commit/059927a520a7d12cf52a53f37f2741733571ed0c))
- add receiver command mode with local animation engine ([344553d](https://github.com/constructive-io/wavegrid/commit/344553d7bac3caea9a65e4171b430c33dda58017))
- add receiver debug UI — shows grid before routing ([8147457](https://github.com/constructive-io/wavegrid/commit/814745784a90e651267bcfe35848f7ad6456bddf))
- **cli:** run server+receiver in-process; embed as deps (no pnpm/workspace) ([1471cb3](https://github.com/constructive-io/wavegrid/commit/1471cb3cab6ff70a9ac07a3369a01774d866c534))
- **cli:** wavegrid doctor — local + whole-installation diagnostics ([823568a](https://github.com/constructive-io/wavegrid/commit/823568a6085fbe5d9909d551c7b8b9d6f6788455))
- config-driven layouts (grids/rings/filled rings) + wavegrid CLI ([e523411](https://github.com/constructive-io/wavegrid/commit/e523411c82bdb59e0a99cc83c0e7dfe93372d30f))
- configurable grid size across all packages + README updates ([416629d](https://github.com/constructive-io/wavegrid/commit/416629d311480bf187bf078cea2104628fc6966d))
- **desktop:** Aircraft screen with map, request budget and live output control ([f1c3ca3](https://github.com/constructive-io/wavegrid/commit/f1c3ca38b602201f6a426f14d844a3419122b0a7))
- **desktop:** Join a brain receiver-only mode ([7afb0bf](https://github.com/constructive-io/wavegrid/commit/7afb0bfe61faf6fec849d104735c2d09ba7b9a83))
- **discovery:** machine-local device identity + mDNS brain discovery ([5e5035a](https://github.com/constructive-io/wavegrid/commit/5e5035a32f0a45870606de4088f52ca6ee87556a))
- **jetstream:** control MSP150 plugs in WaveGrid ([8c0dc71](https://github.com/constructive-io/wavegrid/commit/8c0dc71112676b47623df136a1d21941d8320232))
- modularize laser system — new QuickJS pattern packages ([e5d2982](https://github.com/constructive-io/wavegrid/commit/e5d2982176ca37bd00b39af46d453101a3a77c75))
- **osc:** add RGBA color mode as alternative to ColorSlider ([1459989](https://github.com/constructive-io/wavegrid/commit/14599893cc3240bca266204a023cbf21cc5d2f54))
- **osc:** DEBUG_OSC logging flag + default BEYOND port to 7001 ([f77dcba](https://github.com/constructive-io/wavegrid/commit/f77dcba2510debbbbd851001aaaa4201296425a9))
- playlist system + fix Pride/Patterns tabs + pride anims in Anim tab ([d152412](https://github.com/constructive-io/wavegrid/commit/d152412067500e02ad858b461b81d5bd9ac3b1f2))
- probe the OSC target, default BEYOND to 8000, add an in-app OSC debugger ([74a13bc](https://github.com/constructive-io/wavegrid/commit/74a13bc66314513a70ac0bf314eb936845cb76f8))
- projector fixture kind, interleaved 12x2 layout, dormant projector control API ([f1e3c51](https://github.com/constructive-io/wavegrid/commit/f1e3c516e16bf75ce8ac0276eca4c066b1cb4535))
- **receiver:** add BEYOND_GRID_ORDER toggle for column-major projector mapping ([0ba0e6f](https://github.com/constructive-io/wavegrid/commit/0ba0e6f737c11542e1e49055e8b698d9f8afc80d))
- **receiver:** OSC output adapters for BEYOND and FB4 hardware ([531fbcb](https://github.com/constructive-io/wavegrid/commit/531fbcb6b6b57b4dbeb6cefb6976ce79308caf2f))
- **receiver:** shard support — split 49 cannons across multiple receivers ([828ab0e](https://github.com/constructive-io/wavegrid/commit/828ab0ec913b5e4bfd032e4b3a06f56c9a16d39f))
- **routing:** one unified routing spec, per-device configs generated from it ([0c6f265](https://github.com/constructive-io/wavegrid/commit/0c6f265cfa73d4061ce925bd230d0ddf4b81c107))
- sandbox brain pattern previews with shared QuickJS runtime ([b800cef](https://github.com/constructive-io/wavegrid/commit/b800cef2ad61c907105da0c40aea31e8a0553ff2))
- **shelly:** smart plug control with burst and wave sequences ([#189](https://github.com/constructive-io/wavegrid/issues/189)) ([6ad66f1](https://github.com/constructive-io/wavegrid/commit/6ad66f1d3aa5e1734f20c72415d24dd21af859e9))
- **ui,server:** unified brain — Vite SPA served by the server + server/receiver commands ([7577690](https://github.com/constructive-io/wavegrid/commit/757769075a110bd77b07920aceea0233434d9df9))

### Reverts

- Revert "send beyond zones by name" ([1555a7f](https://github.com/constructive-io/wavegrid/commit/1555a7fe6c852b9168a02035eeb6856dc6705921))
- remove all dump/QuickJS code, restore pre-dump main ([46fa9dc](https://github.com/constructive-io/wavegrid/commit/46fa9dc322f5a5a445a076be318afbf219782b4b)), closes [#2](https://github.com/constructive-io/wavegrid/issues/2) [#9](https://github.com/constructive-io/wavegrid/issues/9) [#1](https://github.com/constructive-io/wavegrid/issues/1)

## [1.8.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/receiver@1.8.0...@wavegrid/receiver@1.8.1) (2026-12-05)

**Note:** Version bump only for package @wavegrid/receiver

# [1.8.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/receiver@1.7.0...@wavegrid/receiver@1.8.0) (2026-12-05)

**Note:** Version bump only for package @wavegrid/receiver

# [1.7.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/receiver@1.6.2...@wavegrid/receiver@1.7.0) (2026-12-05)

### Features

- **jetstream:** control MSP150 plugs in WaveGrid ([6e84697](https://github.com/constructive-io/wavegrid/commit/6e846973dfabf7781f2d90beb9c4bc994ef27353))

## [1.6.2](https://github.com/constructive-io/wavegrid/compare/@wavegrid/receiver@1.6.1...@wavegrid/receiver@1.6.2) (2026-12-05)

**Note:** Version bump only for package @wavegrid/receiver

## [1.6.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/receiver@1.6.0...@wavegrid/receiver@1.6.1) (2026-12-05)

**Note:** Version bump only for package @wavegrid/receiver

# [1.6.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/receiver@1.5.0...@wavegrid/receiver@1.6.0) (2026-12-05)

**Note:** Version bump only for package @wavegrid/receiver

# [1.5.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/receiver@1.4.0...@wavegrid/receiver@1.5.0) (2026-12-05)

### Features

- sandbox brain pattern previews with shared QuickJS runtime ([93ad39c](https://github.com/constructive-io/wavegrid/commit/93ad39cdc5a3402bf46c8d5555424794328eed70))
- **shelly:** smart plug control with burst and wave sequences ([#189](https://github.com/constructive-io/wavegrid/issues/189)) ([0ba747a](https://github.com/constructive-io/wavegrid/commit/0ba747a7e646dbc4d281a85c15aa63229e680dc8))

# [1.4.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/receiver@1.3.0...@wavegrid/receiver@1.4.0) (2026-11-22)

### Features

- **desktop:** Join a brain receiver-only mode ([ea220a0](https://github.com/constructive-io/wavegrid/commit/ea220a0f66ed0f5fcb75489614b5219a677980d8))
- projector fixture kind, interleaved 12x2 layout, dormant projector control API ([871c274](https://github.com/constructive-io/wavegrid/commit/871c27409896dfcfbfb5aaf0595ad5cd2278f77d))

# [1.3.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/receiver@1.2.0...@wavegrid/receiver@1.3.0) (2026-09-17)

### Bug Fixes

- **desktop:** give the show's receiver the selected project's OSC target ([da89e52](https://github.com/constructive-io/wavegrid/commit/da89e5279be9690bc18f65e605b955170885c654))

### Features

- probe the OSC target, default BEYOND to 8000, add an in-app OSC debugger ([db95d9e](https://github.com/constructive-io/wavegrid/commit/db95d9e47aa68f1e70e88bec852f2fc870de2793))

# [1.2.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/receiver@1.1.0...@wavegrid/receiver@1.2.0) (2026-08-09)

### Bug Fixes

- **receiver:** read light-map from WG_STATE_DIR, resolve routing config from cwd ([75144ea](https://github.com/constructive-io/wavegrid/commit/75144ea5262810170ca8ea2997b4a9e040c26d0f))

### Features

- **discovery:** machine-local device identity + mDNS brain discovery ([b15fded](https://github.com/constructive-io/wavegrid/commit/b15fdedf1725b8c18ed5334277f0ea978ec608c0))
- **routing:** one unified routing spec, per-device configs generated from it ([7399ef9](https://github.com/constructive-io/wavegrid/commit/7399ef9e0e08a999c68ee5b8ce261f9beb60cb4d))

# [1.1.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/receiver@1.0.0...@wavegrid/receiver@1.1.0) (2026-08-06)

### Features

- **ui,server:** unified brain — Vite SPA served by the server + server/receiver commands ([3fb1f19](https://github.com/constructive-io/Illuminate/commit/3fb1f19843881e8fa6b18cf5f9687b61f3d454f2))

# [1.0.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/receiver@0.5.0...@wavegrid/receiver@1.0.0) (2026-08-05)

**Note:** Version bump only for package @wavegrid/receiver

# [0.5.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/receiver@0.4.1...@wavegrid/receiver@0.5.0) (2026-08-05)

### Features

- **cli:** wavegrid doctor — local + whole-installation diagnostics ([623fafd](https://github.com/constructive-io/Illuminate/commit/623fafda6c76d45a3cd8a058ccda4860eae06903))

## [0.4.1](https://github.com/constructive-io/Illuminate/compare/@wavegrid/receiver@0.4.0...@wavegrid/receiver@0.4.1) (2026-08-05)

**Note:** Version bump only for package @wavegrid/receiver

# 0.4.0 (2026-08-05)

### Bug Fixes

- 6 command-mode bugs — paint, keepalive, tick order, setSmoothness ([39cb497](https://github.com/constructive-io/Illuminate/commit/39cb49796fce932d5e2c5aadd4b2f15aa1502ae1))
- add crash logging and tick error recovery to receiver ([4ac8a25](https://github.com/constructive-io/Illuminate/commit/4ac8a25030f76b8556fce7eafaff0290ffb83cf2))
- heart-breathe lingers at full brightness, quick dip at low ([e513ea8](https://github.com/constructive-io/Illuminate/commit/e513ea8b7138f8e119256ba401100659b69461e0))
- lower speed minimum to 0.001x and apply speed to receiver patterns ([517ab81](https://github.com/constructive-io/Illuminate/commit/517ab81eef4c2c363e5a3c63e6ed2e19a07f10c8))
- orientation transforms on receiver + heart scene + heart-breathe animation ([a401c65](https://github.com/constructive-io/Illuminate/commit/a401c65e895b4f4da678569100fed13cc680a539))
- receiver keeps playing active content on signal loss ([335720b](https://github.com/constructive-io/Illuminate/commit/335720bcdfb904d8e8df5facb91eda9d56731d7e))
- receiver lazily initializes grid — no output until first command ([d45e333](https://github.com/constructive-io/Illuminate/commit/d45e333ec2006206d0df57a62685ff7d85afca43))
- receiver produces zero output until a visual command arrives ([dbb8bb5](https://github.com/constructive-io/Illuminate/commit/dbb8bb566183b799d0a5ef53f75ba8b1b823086e))
- receiver resets grid to black on visual mode switch ([d14a499](https://github.com/constructive-io/Illuminate/commit/d14a4995d2cccf9d872ba38c18bdf47090bdee27)), closes [#81](https://github.com/constructive-io/Illuminate/issues/81)
- receiver starts dark — no color initialization until server sends commands ([66c936e](https://github.com/constructive-io/Illuminate/commit/66c936eaf20eab51de01c11d2c54e24773ffac16))
- **receiver:** hoist @wavegrid/osc for workspace resolution + log real errors on load failure ([898d95b](https://github.com/constructive-io/Illuminate/commit/898d95bb8047dd0cb4becf0651526b51ba981e3d))
- **receiver:** static import of @wavegrid/osc, break circular dep, clean error logging ([50420a8](https://github.com/constructive-io/Illuminate/commit/50420a8a08cecc1741f596318cb495d3c37bbf0c))
- **receiver:** type array as OutputAdapter[] to fix build ([cbcfa7b](https://github.com/constructive-io/Illuminate/commit/cbcfa7bccf8ea8d7a5e4285772b3afa8ffa99624))
- reject all unauthenticated WebSocket connections ([c522f99](https://github.com/constructive-io/Illuminate/commit/c522f99bb0df71ffd757a8fa693755cfc16beb55))
- remove snap-to-black on mode switch — restore smooth LP crossfade ([ac3be2a](https://github.com/constructive-io/Illuminate/commit/ac3be2a5490a269a729dbadb190f07690436213f))
- resolve ROUTING_CONFIG path relative to workspace root ([857ec63](https://github.com/constructive-io/Illuminate/commit/857ec636fb838bccf5a5e45102e7ec64c859aba2))
- speed command now reaches receiver and supports 0.01x minimum ([fc2d85b](https://github.com/constructive-io/Illuminate/commit/fc2d85be2c2b2addf64afffa8f2eab4056738b5f))
- speed slider now works correctly on receiver and server patterns ([bb952ee](https://github.com/constructive-io/Illuminate/commit/bb952ee62f4673dba333be5640ed9ad9a3edf549))
- zero grid cells on clear command in receiver ([e386269](https://github.com/constructive-io/Illuminate/commit/e3862693c8c7a45cb65daf5eb0d930459c53a585))

### Features

- add @illuminate/receiver — brain with independent LP filter + sine fallback ([1bf12db](https://github.com/constructive-io/Illuminate/commit/1bf12db3ebc8364316e8e9b4fef00a61350478d6))
- add QuickJS sandbox for dynamic JS pattern evaluation ([c33ff86](https://github.com/constructive-io/Illuminate/commit/c33ff86975c35e79f52f4c0104ae175ce25cb7a4))
- add receiver command mode with local animation engine ([528cd3c](https://github.com/constructive-io/Illuminate/commit/528cd3c0575ed12a58c791f99fde35fd0f6b6546))
- add receiver debug UI — shows grid before routing ([44c08be](https://github.com/constructive-io/Illuminate/commit/44c08be85046471215d4acf31fdc6a33b850321d))
- **cli:** run server+receiver in-process; embed as deps (no pnpm/workspace) ([c4670f0](https://github.com/constructive-io/Illuminate/commit/c4670f01e0445cc9e840ee2c9868cf9f81a06e71))
- config-driven layouts (grids/rings/filled rings) + wavegrid CLI ([94313a9](https://github.com/constructive-io/Illuminate/commit/94313a9910431d1a1d584069f4c4354450059363))
- configurable grid size across all packages + README updates ([e92b87d](https://github.com/constructive-io/Illuminate/commit/e92b87dc3b76dd1671106ce39bd864fd62e3c170))
- modularize laser system — new QuickJS pattern packages ([f49a983](https://github.com/constructive-io/Illuminate/commit/f49a9833e5063d4ca8885b975139810b36aa88a3))
- **osc:** add RGBA color mode as alternative to ColorSlider ([6ab1c6f](https://github.com/constructive-io/Illuminate/commit/6ab1c6f0a5596aa9956d24a204fa3758fecda15a))
- **osc:** DEBUG_OSC logging flag + default BEYOND port to 7001 ([76ea6c9](https://github.com/constructive-io/Illuminate/commit/76ea6c9aa79d40decad7dff9ba1e3379db8399a5))
- playlist system + fix Pride/Patterns tabs + pride anims in Anim tab ([2177f00](https://github.com/constructive-io/Illuminate/commit/2177f00f782ab2698a1ec43ea5663ea8c01a6ad6))
- **receiver:** add BEYOND_GRID_ORDER toggle for column-major projector mapping ([e3200d4](https://github.com/constructive-io/Illuminate/commit/e3200d4709e1ad353e95da2db02e40d6fcdfd9be))
- **receiver:** OSC output adapters for BEYOND and FB4 hardware ([a0eccf7](https://github.com/constructive-io/Illuminate/commit/a0eccf7e912fe51d858486046b9459c8064cb7dc))
- **receiver:** shard support — split 49 cannons across multiple receivers ([bb3bf14](https://github.com/constructive-io/Illuminate/commit/bb3bf143977ce455ea2540b7349bb8bfcb36139b))

### Reverts

- Revert "send beyond zones by name" ([bc84cb6](https://github.com/constructive-io/Illuminate/commit/bc84cb68b73c4b39daaccd791dbc894f1b4cb1b6))
- remove all dump/QuickJS code, restore pre-dump main ([318d263](https://github.com/constructive-io/Illuminate/commit/318d2635f787dd6df75a4288d2da6948964dccb3)), closes [#2](https://github.com/constructive-io/Illuminate/issues/2) [#9](https://github.com/constructive-io/Illuminate/issues/9) [#1](https://github.com/constructive-io/Illuminate/issues/1)

# [0.3.0](https://github.com/constructive-io/Illuminate/compare/wavegrid@0.2.1...wavegrid@0.3.0) (2026-06-14)

### Features

- configurable grid size across all packages + README updates ([e92b87d](https://github.com/constructive-io/Illuminate/commit/e92b87dc3b76dd1671106ce39bd864fd62e3c170))
- **receiver:** OSC output adapters for BEYOND and FB4 hardware ([a0eccf7](https://github.com/constructive-io/Illuminate/commit/a0eccf7e912fe51d858486046b9459c8064cb7dc))
- **receiver:** shard support — split 49 cannons across multiple receivers ([bb3bf14](https://github.com/constructive-io/Illuminate/commit/bb3bf143977ce455ea2540b7349bb8bfcb36139b))

## [0.2.1](https://github.com/constructive-io/Illuminate/compare/wavegrid@0.2.0...wavegrid@0.2.1) (2026-06-13)

**Note:** Version bump only for package wavegrid

# [0.2.0](https://github.com/constructive-io/Illuminate/compare/wavegrid@0.1.1...wavegrid@0.2.0) (2026-06-13)

**Note:** Version bump only for package wavegrid

## [0.1.1](https://github.com/constructive-io/Illuminate/compare/wavegrid@0.1.0...wavegrid@0.1.1) (2026-06-13)

**Note:** Version bump only for package wavegrid

# 0.1.0 (2026-06-13)

### Bug Fixes

- **receiver:** type array as OutputAdapter[] to fix build ([cbcfa7b](https://github.com/constructive-io/Illuminate/commit/cbcfa7bccf8ea8d7a5e4285772b3afa8ffa99624))

### Features

- add @illuminate/receiver — brain with independent LP filter + sine fallback ([1bf12db](https://github.com/constructive-io/Illuminate/commit/1bf12db3ebc8364316e8e9b4fef00a61350478d6))
