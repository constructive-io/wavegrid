# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [1.12.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/cli@1.12.0...@wavegrid/cli@1.12.1) (2026-12-22)

**Note:** Version bump only for package @wavegrid/cli

# 1.12.0 (2026-12-22)

### Bug Fixes

- **cli,desktop:** report when a project-file refresh kept this machine's OSC target ([e0f4c4b](https://github.com/constructive-io/wavegrid/commit/e0f4c4bf34ee9b3b4a970ec802b706c99783bca8))
- **deps:** bump inquirerer to 4.9.7 ([#179](https://github.com/constructive-io/wavegrid/issues/179)) ([aeb740e](https://github.com/constructive-io/wavegrid/commit/aeb740ea5fc3f90525710b371e991b2b2ebc8134))
- **desktop:** give the show's receiver the selected project's OSC target ([777b3e2](https://github.com/constructive-io/wavegrid/commit/777b3e25e9c4b54a7bd029b3b988fa278b1dd7cb))
- **osc:** default the BEYOND host to 127.0.0.1 ([449d61b](https://github.com/constructive-io/wavegrid/commit/449d61ba11cd8923d019338501019952c6ad2f0f))
- **osc:** log unreachable OSC targets instead of crashing the receiver ([#178](https://github.com/constructive-io/wavegrid/issues/178)) ([89aa01e](https://github.com/constructive-io/wavegrid/commit/89aa01e0e1c6982caeaeda7c4ce096f4b626c76b))
- **receiver:** prefer configured brain over discovery ([e533b54](https://github.com/constructive-io/wavegrid/commit/e533b543a75b1df2598df114cf4cf7e686346c26))
- **settings,layout:** import keeps the local OSC target; inline layouts export as JSON, not the default preset ([ae6cc8b](https://github.com/constructive-io/wavegrid/commit/ae6cc8b8eeba93cfa4b2e2be583e6164d3a30e23))
- **ui:** fixed 7x7 dot size for all layouts + store-authoritative JWT secret ([4676bee](https://github.com/constructive-io/wavegrid/commit/4676bee49bdc5cd8753200ea81948b052f9c0bf3))

### Features

- .wavegrid project files kept outside the repo, plus explicit fixture layouts ([4634dce](https://github.com/constructive-io/wavegrid/commit/4634dcefa74a1a31f469ca376eed52b40dda23c4))
- **access,desktop:** named access keys + two-column lights debugger ([9c18c83](https://github.com/constructive-io/wavegrid/commit/9c18c83af0b78671553cb6e56e751aec2c709af3))
- **access:** shared guest passphrase — one low-privilege operator to hand out ([f78ae60](https://github.com/constructive-io/wavegrid/commit/f78ae60cd0a3bf38ff46c0b397e770deb8c68859))
- **cli:** drop the local wavegrid.json option from init (store-only) ([cf51c1c](https://github.com/constructive-io/wavegrid/commit/cf51c1ccf763db11daa160dfa0cca9ca1a2a51c1))
- **cli:** group project commands under `projects`, add global `settings` ([d5fa053](https://github.com/constructive-io/wavegrid/commit/d5fa0536ab0bfc01ef7ff0f1d05dbb1231c85314))
- **cli:** interactive menus + graceful prompts across every command ([14408fd](https://github.com/constructive-io/wavegrid/commit/14408fd176a389743dce350986f437c5a5b9fef6))
- **cli:** interactive OSC target setup wizard (projects osc) ([c94018b](https://github.com/constructive-io/wavegrid/commit/c94018bdee4afe2f2569f5cbb982236fdf0c4534))
- **cli:** interactive subcommand menu for bare `users`/`secrets` ([3741cc3](https://github.com/constructive-io/wavegrid/commit/3741cc3832cd0da49e6cd609f889bf82fd832190))
- **cli:** run server+receiver in-process; embed as deps (no pnpm/workspace) ([1471cb3](https://github.com/constructive-io/wavegrid/commit/1471cb3cab6ff70a9ac07a3369a01774d866c534))
- **cli:** wavegrid config set — change layout/port/mode after init ([d7d345b](https://github.com/constructive-io/wavegrid/commit/d7d345b52b4a31259a6bf2d405abc3eba7d23af1))
- **cli:** wavegrid doctor — local + whole-installation diagnostics ([823568a](https://github.com/constructive-io/wavegrid/commit/823568a6085fbe5d9909d551c7b8b9d6f6788455))
- **cli:** wavegrid signals — send, probe and listen to OSC for debugging Pangolin ([f67695b](https://github.com/constructive-io/wavegrid/commit/f67695bae7d187454eb4fc1225807483d8fe6b3d))
- config-driven layouts (grids/rings/filled rings) + wavegrid CLI ([e523411](https://github.com/constructive-io/wavegrid/commit/e523411c82bdb59e0a99cc83c0e7dfe93372d30f))
- **desktop,doctor:** live Status dashboard + receiver controls ([715fd92](https://github.com/constructive-io/wavegrid/commit/715fd922340ca75d28b1322cbde994fcb9bb6954))
- **desktop,doctor:** scan-to-open QR, network diagnostics, scrollable tool panel ([b428007](https://github.com/constructive-io/wavegrid/commit/b4280078c5e5ccd766deea3446b4099cd56357c4))
- **desktop:** Join a brain receiver-only mode ([7afb0bf](https://github.com/constructive-io/wavegrid/commit/7afb0bfe61faf6fec849d104735c2d09ba7b9a83))
- **devices:** authenticated self-registration + user-named device registry ([8a7eab1](https://github.com/constructive-io/wavegrid/commit/8a7eab1eff48a3f9ddb5b605cb2dfaec327ead47))
- **devices:** operator-assigned shards (wavegrid devices assign) + receiver auto-pickup ([e58f50f](https://github.com/constructive-io/wavegrid/commit/e58f50fc6f40fa97251b81b99a7b8a6c73a0199c))
- **discovery:** machine-local device identity + mDNS brain discovery ([5e5035a](https://github.com/constructive-io/wavegrid/commit/5e5035a32f0a45870606de4088f52ca6ee87556a))
- **jetstream:** control MSP150 plugs in WaveGrid ([8c0dc71](https://github.com/constructive-io/wavegrid/commit/8c0dc71112676b47623df136a1d21941d8320232))
- **layout:** concentric ring layouts — hollow centres, symmetric discs, per-project shorthand ([4b65a26](https://github.com/constructive-io/wavegrid/commit/4b65a264f7334f34eed91217961fd775ca553a8a))
- **layout:** grace-28 preset — 12 + 12 + inner ring of 4 ([f5d0e2e](https://github.com/constructive-io/wavegrid/commit/f5d0e2ecff66d2b5890fe003f1de1cf7c0c071e8))
- probe the OSC target, default BEYOND to 8000, add an in-app OSC debugger ([74a13bc](https://github.com/constructive-io/wavegrid/commit/74a13bc66314513a70ac0bf314eb936845cb76f8))
- **projects:** portable export/import (config + devices + users; identity/IPs never travel) ([244116c](https://github.com/constructive-io/wavegrid/commit/244116c557fcef8d675dbcd4fcf8ad42c2b6f2a3))
- **routing:** one unified routing spec, per-device configs generated from it ([0c6f265](https://github.com/constructive-io/wavegrid/commit/0c6f265cfa73d4061ce925bd230d0ddf4b81c107))
- **settings,cli,desktop:** clear all — wipe the store behind a typed confirm ([4a825f2](https://github.com/constructive-io/wavegrid/commit/4a825f2633e2794105bcdf8e1391eb9a9b2c2000))
- **settings:** centralize projects, secrets, users & config in an appstash store ([2a02a44](https://github.com/constructive-io/wavegrid/commit/2a02a44b2ce8cf009ab4e4e231cf09375c3340d0))
- **shelly:** smart plug control with burst and wave sequences ([#189](https://github.com/constructive-io/wavegrid/issues/189)) ([6ad66f1](https://github.com/constructive-io/wavegrid/commit/6ad66f1d3aa5e1734f20c72415d24dd21af859e9))
- **sync:** per-project sync.enabled toggle + secrets gate ([c291409](https://github.com/constructive-io/wavegrid/commit/c291409da2c62b2fcf98213f5b36164a94b39431))
- **sync:** revisioned server-mediated config sync + replication (Phase D) ([5a5ddfb](https://github.com/constructive-io/wavegrid/commit/5a5ddfbbff1beebe87f1feb5752fcd209459df34))
- **sync:** server-less coordinator election + sync_merge re-home ([7259763](https://github.com/constructive-io/wavegrid/commit/725976377a39aa890dd9d177fba99239282b9197))
- **ui,desktop:** explain a red connection dot + follow the project in use ([408e578](https://github.com/constructive-io/wavegrid/commit/408e5783f2812243f3a3dbcf0dc6cf2171d8ffc9))
- **ui,server:** unified brain — Vite SPA served by the server + server/receiver commands ([7577690](https://github.com/constructive-io/wavegrid/commit/757769075a110bd77b07920aceea0233434d9df9))

## [1.11.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/cli@1.11.0...@wavegrid/cli@1.11.1) (2026-12-05)

**Note:** Version bump only for package @wavegrid/cli

# [1.11.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/cli@1.10.0...@wavegrid/cli@1.11.0) (2026-12-05)

**Note:** Version bump only for package @wavegrid/cli

# [1.10.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/cli@1.9.2...@wavegrid/cli@1.10.0) (2026-12-05)

### Features

- **jetstream:** control MSP150 plugs in WaveGrid ([6e84697](https://github.com/constructive-io/wavegrid/commit/6e846973dfabf7781f2d90beb9c4bc994ef27353))

## [1.9.2](https://github.com/constructive-io/wavegrid/compare/@wavegrid/cli@1.9.1...@wavegrid/cli@1.9.2) (2026-12-05)

**Note:** Version bump only for package @wavegrid/cli

## [1.9.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/cli@1.9.0...@wavegrid/cli@1.9.1) (2026-12-05)

**Note:** Version bump only for package @wavegrid/cli

# [1.9.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/cli@1.8.0...@wavegrid/cli@1.9.0) (2026-12-05)

**Note:** Version bump only for package @wavegrid/cli

# [1.8.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/cli@1.7.0...@wavegrid/cli@1.8.0) (2026-12-05)

### Bug Fixes

- **deps:** bump inquirerer to 4.9.7 ([#179](https://github.com/constructive-io/wavegrid/issues/179)) ([967e41d](https://github.com/constructive-io/wavegrid/commit/967e41d3c0dd8da559f09e6d256564a836960206))
- **osc:** log unreachable OSC targets instead of crashing the receiver ([#178](https://github.com/constructive-io/wavegrid/issues/178)) ([bdc1c1d](https://github.com/constructive-io/wavegrid/commit/bdc1c1d2e9d5dcda59af8b71eb0ca802076548fb))

### Features

- **shelly:** smart plug control with burst and wave sequences ([#189](https://github.com/constructive-io/wavegrid/issues/189)) ([0ba747a](https://github.com/constructive-io/wavegrid/commit/0ba747a7e646dbc4d281a85c15aa63229e680dc8))

# [1.7.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/cli@1.6.0...@wavegrid/cli@1.7.0) (2026-11-22)

### Bug Fixes

- **cli,desktop:** report when a project-file refresh kept this machine's OSC target ([3cae7de](https://github.com/constructive-io/wavegrid/commit/3cae7de30c98ea363855104e3988298d2b657d75))
- **receiver:** prefer configured brain over discovery ([a3832f4](https://github.com/constructive-io/wavegrid/commit/a3832f4b1c3908a6d7f53e8c0ba5fe7e4931a0b2))
- **settings,layout:** import keeps the local OSC target; inline layouts export as JSON, not the default preset ([a5320f0](https://github.com/constructive-io/wavegrid/commit/a5320f0230fc78652082604d2f6c111fd21aa1ce))

### Features

- .wavegrid project files kept outside the repo, plus explicit fixture layouts ([f4b2146](https://github.com/constructive-io/wavegrid/commit/f4b2146d7b6cdc2088880a69c36a76dd341ecd2a))
- **desktop:** Join a brain receiver-only mode ([ea220a0](https://github.com/constructive-io/wavegrid/commit/ea220a0f66ed0f5fcb75489614b5219a677980d8))
- **layout:** grace-28 preset — 12 + 12 + inner ring of 4 ([c46959e](https://github.com/constructive-io/wavegrid/commit/c46959eed46c3f5a35cbd285dc66818c6fdc6e09))

# [1.6.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/cli@1.5.0...@wavegrid/cli@1.6.0) (2026-09-17)

### Bug Fixes

- **desktop:** give the show's receiver the selected project's OSC target ([da89e52](https://github.com/constructive-io/wavegrid/commit/da89e5279be9690bc18f65e605b955170885c654))
- **osc:** default the BEYOND host to 127.0.0.1 ([b97d1b5](https://github.com/constructive-io/wavegrid/commit/b97d1b5834537772c55b0be5efb5f2ce2a2cfc87))

### Features

- **cli:** wavegrid signals — send, probe and listen to OSC for debugging Pangolin ([37079fe](https://github.com/constructive-io/wavegrid/commit/37079fe96d597bc4820ceef6c357849a30a18ca2))
- **desktop,doctor:** scan-to-open QR, network diagnostics, scrollable tool panel ([a37d30b](https://github.com/constructive-io/wavegrid/commit/a37d30b69a2f139bba0659414b1a7d4e10ee272f))
- **layout:** concentric ring layouts — hollow centres, symmetric discs, per-project shorthand ([8c97330](https://github.com/constructive-io/wavegrid/commit/8c973305d8341de2de7de8b1975d9e2b8dc75444))
- probe the OSC target, default BEYOND to 8000, add an in-app OSC debugger ([db95d9e](https://github.com/constructive-io/wavegrid/commit/db95d9e47aa68f1e70e88bec852f2fc870de2793))
- **traffic:** guided experiments, a replay test for the plaintext live-control lines, and the frame-repeat answer ([39b8f00](https://github.com/constructive-io/wavegrid/commit/39b8f00570a33f5b0752fc1876d822d0bbf3f6e7))
- **ui,desktop:** explain a red connection dot + follow the project in use ([5848cf6](https://github.com/constructive-io/wavegrid/commit/5848cf6ca704e867380ae687614df014c94a87fe))

# [1.5.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/cli@1.4.0...@wavegrid/cli@1.5.0) (2026-08-09)

### Features

- **access,desktop:** named access keys + two-column lights debugger ([933e088](https://github.com/constructive-io/wavegrid/commit/933e0880f6eeebf824727a8ba33cecd6be1ff8cf))
- **access:** shared guest passphrase — one low-privilege operator to hand out ([70cec2d](https://github.com/constructive-io/wavegrid/commit/70cec2d394e15a5ba190098e6053c0027e21f2d7))
- **cli:** interactive OSC target setup wizard (projects osc) ([5cf8232](https://github.com/constructive-io/wavegrid/commit/5cf82322346e1d9cbf8fd76f151aae5e5d0f31c6))
- **desktop,doctor:** live Status dashboard + receiver controls ([6ff6e4a](https://github.com/constructive-io/wavegrid/commit/6ff6e4af8e5227c4c19befeb38ca6f47a178a3e9))
- **devices:** authenticated self-registration + user-named device registry ([1b261ba](https://github.com/constructive-io/wavegrid/commit/1b261bafa833a2e3afbd4d7eff7f28071d877e2d))
- **devices:** operator-assigned shards (wavegrid devices assign) + receiver auto-pickup ([7a7b16b](https://github.com/constructive-io/wavegrid/commit/7a7b16b14c6662c0f5d92b2793e8d1ebcff3f156))
- **discovery:** machine-local device identity + mDNS brain discovery ([b15fded](https://github.com/constructive-io/wavegrid/commit/b15fdedf1725b8c18ed5334277f0ea978ec608c0))
- **projects:** portable export/import (config + devices + users; identity/IPs never travel) ([1f82d7a](https://github.com/constructive-io/wavegrid/commit/1f82d7a51b924f6e64228a4db23e8194155022ae))
- **routing:** one unified routing spec, per-device configs generated from it ([7399ef9](https://github.com/constructive-io/wavegrid/commit/7399ef9e0e08a999c68ee5b8ce261f9beb60cb4d))
- **settings,cli,desktop:** clear all — wipe the store behind a typed confirm ([c057b65](https://github.com/constructive-io/wavegrid/commit/c057b65b81dc0645ca8a626244aff6d2df82e620))
- **sync:** per-project sync.enabled toggle + secrets gate ([81e3225](https://github.com/constructive-io/wavegrid/commit/81e32256dbc3fac71546dd45a3cd05cfbf12b113))
- **sync:** revisioned server-mediated config sync + replication (Phase D) ([cbe43c0](https://github.com/constructive-io/wavegrid/commit/cbe43c0b522ceb7bf1d92ed5513043b20a32a5f3))
- **sync:** server-less coordinator election + sync_merge re-home ([8215bbb](https://github.com/constructive-io/wavegrid/commit/8215bbb64f2ef38491e87d6bf7ab1f88313499ec))

# [1.4.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/cli@1.3.0...@wavegrid/cli@1.4.0) (2026-08-06)

### Bug Fixes

- **ui:** fixed 7x7 dot size for all layouts + store-authoritative JWT secret ([30d6120](https://github.com/constructive-io/Illuminate/commit/30d61206ed24bbaf055cc4e306114507b77c3dd1))

### Features

- **ui,server:** unified brain — Vite SPA served by the server + server/receiver commands ([3fb1f19](https://github.com/constructive-io/Illuminate/commit/3fb1f19843881e8fa6b18cf5f9687b61f3d454f2))

# [1.3.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/cli@1.2.0...@wavegrid/cli@1.3.0) (2026-08-06)

### Features

- **cli:** group project commands under `projects`, add global `settings` ([089cf48](https://github.com/constructive-io/Illuminate/commit/089cf483e8672cb46287d4eaa6d770a3d36badd3))

# [1.2.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/cli@1.1.0...@wavegrid/cli@1.2.0) (2026-08-05)

### Features

- **cli:** interactive menus + graceful prompts across every command ([0735fe6](https://github.com/constructive-io/Illuminate/commit/0735fe6e292c6018b03d7d60153fcccc2a62f4d8))
- **cli:** interactive subcommand menu for bare `users`/`secrets` ([2488745](https://github.com/constructive-io/Illuminate/commit/2488745fbcea96e7f9e4ddb7ba5f139b1e9b1026))

# [1.1.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/cli@1.0.0...@wavegrid/cli@1.1.0) (2026-08-05)

### Features

- **cli:** wavegrid config set — change layout/port/mode after init ([d3a4832](https://github.com/constructive-io/Illuminate/commit/d3a4832fd1aa1b4e3347a8063429619abe1d2ff0))

# [1.0.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/cli@0.4.0...@wavegrid/cli@1.0.0) (2026-08-05)

**Note:** Version bump only for package @wavegrid/cli

# [0.4.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/cli@0.3.0...@wavegrid/cli@0.4.0) (2026-08-05)

### Features

- **cli:** drop the local wavegrid.json option from init (store-only) ([d337114](https://github.com/constructive-io/Illuminate/commit/d337114161ab4608bb5dbad13303a5b791eef6ab))
- **cli:** wavegrid doctor — local + whole-installation diagnostics ([623fafd](https://github.com/constructive-io/Illuminate/commit/623fafda6c76d45a3cd8a058ccda4860eae06903))

# [0.3.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/cli@0.2.0...@wavegrid/cli@0.3.0) (2026-08-05)

### Features

- **settings:** centralize projects, secrets, users & config in an appstash store ([c37f8c4](https://github.com/constructive-io/Illuminate/commit/c37f8c4ec076d7a25b7ebb320e1154350273f36c))

# 0.2.0 (2026-08-05)

### Features

- **cli:** run server+receiver in-process; embed as deps (no pnpm/workspace) ([c4670f0](https://github.com/constructive-io/Illuminate/commit/c4670f01e0445cc9e840ee2c9868cf9f81a06e71))
- config-driven layouts (grids/rings/filled rings) + wavegrid CLI ([94313a9](https://github.com/constructive-io/Illuminate/commit/94313a9910431d1a1d584069f4c4354450059363))
