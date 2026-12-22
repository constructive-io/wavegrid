# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [1.8.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/settings@1.8.0...@wavegrid/settings@1.8.1) (2026-12-22)

**Note:** Version bump only for package @wavegrid/settings

# 1.8.0 (2026-12-22)

### Bug Fixes

- **auth:** enforce session revocation on live sockets and add a sign-out button ([380a36a](https://github.com/constructive-io/wavegrid/commit/380a36a747c995b90a738e2b2b02bf8484af469c))
- **desktop:** authenticate the embedded UI against a joined brain; isolate the store in desktop tests ([5bbda39](https://github.com/constructive-io/wavegrid/commit/5bbda3997e8f10fb8e0e1303401f1e6c18ffe021))
- make Wavegrid package exports work in Node ([#205](https://github.com/constructive-io/wavegrid/issues/205)) ([c8c35be](https://github.com/constructive-io/wavegrid/commit/c8c35be6e355efae846a5927fc15a33e8b998a58))
- preserve existing plugin save-as destinations ([e3ad207](https://github.com/constructive-io/wavegrid/commit/e3ad20751be3b93b0aa5aa63ba0c60cc339575c7))
- reject reserved plugin parameter names ([944b157](https://github.com/constructive-io/wavegrid/commit/944b1571eb34a80c6a0556182208dea18c4039da))
- restore missing plugins on in-place project saves ([cac7a92](https://github.com/constructive-io/wavegrid/commit/cac7a92628673a56a2a856899c8ba3b4acc09235))
- **settings,layout:** import keeps the local OSC target; inline layouts export as JSON, not the default preset ([ae6cc8b](https://github.com/constructive-io/wavegrid/commit/ae6cc8b8eeba93cfa4b2e2be583e6164d3a30e23))
- **settings:** a kept receiver.lightMap does not bring back removed receiver settings ([3f6cff6](https://github.com/constructive-io/wavegrid/commit/3f6cff604355afa64f3222fb57ef0179eaf6eb28))
- **settings:** a project file's osc block replaces the local one whole on refresh ([74bd738](https://github.com/constructive-io/wavegrid/commit/74bd738716470dc91c8aaf21441a44d44c0f134e))
- **settings:** keep a local receiver.lightMap on refresh unless the file names an active light map ([9989098](https://github.com/constructive-io/wavegrid/commit/998909863af3e7ca7217c16cac74c29a50f7cda8))
- **settings:** reject "." and ".." as project names, keep the local OSC target on project-file refresh ([366ca23](https://github.com/constructive-io/wavegrid/commit/366ca233562ecc757ccfdebbf2efd5a8ff8f4464))
- **settings:** validate light map names before opening, and apply removed looks/devices on refresh ([8e4dfd0](https://github.com/constructive-io/wavegrid/commit/8e4dfd071ccc335dd9fbc26121e27d2d85f71867))

### Features

- .wavegrid project files kept outside the repo, plus explicit fixture layouts ([4634dce](https://github.com/constructive-io/wavegrid/commit/4634dcefa74a1a31f469ca376eed52b40dda23c4))
- **access,desktop:** named access keys + two-column lights debugger ([9c18c83](https://github.com/constructive-io/wavegrid/commit/9c18c83af0b78671553cb6e56e751aec2c709af3))
- **access:** admin/operator roles + server-side login sessions ([5b4410c](https://github.com/constructive-io/wavegrid/commit/5b4410c8f7a33b53e81a6b7d638e13672ba1f09b))
- **access:** shared guest passphrase — one low-privilege operator to hand out ([f78ae60](https://github.com/constructive-io/wavegrid/commit/f78ae60cd0a3bf38ff46c0b397e770deb8c68859))
- **auth:** sessions last 30 days instead of 60 minutes ([30b8041](https://github.com/constructive-io/wavegrid/commit/30b8041694663bff054c3e9925da270c0aed320c))
- **cli:** wavegrid doctor — local + whole-installation diagnostics ([823568a](https://github.com/constructive-io/wavegrid/commit/823568a6085fbe5d9909d551c7b8b9d6f6788455))
- **desktop,settings:** named light-map library + active-selection ([f1a500d](https://github.com/constructive-io/wavegrid/commit/f1a500d55680441dd3dd2a88f0d1efca33b9b7a2))
- **desktop:** Join a brain receiver-only mode ([7afb0bf](https://github.com/constructive-io/wavegrid/commit/7afb0bfe61faf6fec849d104735c2d09ba7b9a83))
- **devices:** authenticated self-registration + user-named device registry ([8a7eab1](https://github.com/constructive-io/wavegrid/commit/8a7eab1eff48a3f9ddb5b605cb2dfaec327ead47))
- **devices:** operator-assigned shards (wavegrid devices assign) + receiver auto-pickup ([e58f50f](https://github.com/constructive-io/wavegrid/commit/e58f50fc6f40fa97251b81b99a7b8a6c73a0199c))
- **discovery:** machine-local device identity + mDNS brain discovery ([5e5035a](https://github.com/constructive-io/wavegrid/commit/5e5035a32f0a45870606de4088f52ca6ee87556a))
- **jetstream:** control MSP150 plugs in WaveGrid ([8c0dc71](https://github.com/constructive-io/wavegrid/commit/8c0dc71112676b47623df136a1d21941d8320232))
- load and transport project-folder plugins safely ([ec754f6](https://github.com/constructive-io/wavegrid/commit/ec754f6e13adf76ef968520ab27a8aafe8dd2029))
- **projects:** portable export/import (config + devices + users; identity/IPs never travel) ([244116c](https://github.com/constructive-io/wavegrid/commit/244116c557fcef8d675dbcd4fcf8ad42c2b6f2a3))
- render project plugin tabs and declarative controls ([d80162a](https://github.com/constructive-io/wavegrid/commit/d80162a9bed13b42435fdc30b94cd24f0f50a7cc))
- **settings,cli,desktop:** clear all — wipe the store behind a typed confirm ([4a825f2](https://github.com/constructive-io/wavegrid/commit/4a825f2633e2794105bcdf8e1391eb9a9b2c2000))
- **settings:** centralize projects, secrets, users & config in an appstash store ([2a02a44](https://github.com/constructive-io/wavegrid/commit/2a02a44b2ce8cf009ab4e4e231cf09375c3340d0))
- **shelly:** smart plug control with burst and wave sequences ([#189](https://github.com/constructive-io/wavegrid/issues/189)) ([6ad66f1](https://github.com/constructive-io/wavegrid/commit/6ad66f1d3aa5e1734f20c72415d24dd21af859e9))
- **sync:** revisioned server-mediated config sync + replication (Phase D) ([5a5ddfb](https://github.com/constructive-io/wavegrid/commit/5a5ddfbbff1beebe87f1feb5752fcd209459df34))
- **sync:** validate scopes server-side + make UI a sync consumer ([dbecce4](https://github.com/constructive-io/wavegrid/commit/dbecce48b1d9bec34d1a338e8fa66bc75f824dcb))

# [1.7.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/settings@1.6.0...@wavegrid/settings@1.7.0) (2026-12-05)

**Note:** Version bump only for package @wavegrid/settings

# [1.6.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/settings@1.5.2...@wavegrid/settings@1.6.0) (2026-12-05)

### Features

- **jetstream:** control MSP150 plugs in WaveGrid ([6e84697](https://github.com/constructive-io/wavegrid/commit/6e846973dfabf7781f2d90beb9c4bc994ef27353))

## [1.5.2](https://github.com/constructive-io/wavegrid/compare/@wavegrid/settings@1.5.1...@wavegrid/settings@1.5.2) (2026-12-05)

**Note:** Version bump only for package @wavegrid/settings

## [1.5.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/settings@1.5.0...@wavegrid/settings@1.5.1) (2026-12-05)

**Note:** Version bump only for package @wavegrid/settings

# [1.5.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/settings@1.4.0...@wavegrid/settings@1.5.0) (2026-12-05)

**Note:** Version bump only for package @wavegrid/settings

# [1.4.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/settings@1.3.0...@wavegrid/settings@1.4.0) (2026-12-05)

### Bug Fixes

- make Wavegrid package exports work in Node ([#205](https://github.com/constructive-io/wavegrid/issues/205)) ([e4bfd19](https://github.com/constructive-io/wavegrid/commit/e4bfd195a4832e4577f74083bba9dfb5ff695663))
- preserve existing plugin save-as destinations ([dcc4622](https://github.com/constructive-io/wavegrid/commit/dcc4622bfcf5c839fd36efcf2eeb4bf1781fedc9))
- reject reserved plugin parameter names ([b2e0bf1](https://github.com/constructive-io/wavegrid/commit/b2e0bf12b36d69551723f17bd2a3f8dd418ea439))
- restore missing plugins on in-place project saves ([5ed510f](https://github.com/constructive-io/wavegrid/commit/5ed510f3cb72ddd8270feb63f93bd7c8670109e6))

### Features

- load and transport project-folder plugins safely ([e70676d](https://github.com/constructive-io/wavegrid/commit/e70676d0530a9102a29ce1c2e9dfe513977d000a))
- render project plugin tabs and declarative controls ([827a233](https://github.com/constructive-io/wavegrid/commit/827a2333f08a6feaa7a86ca9aae9b96d7e53e510))
- **shelly:** smart plug control with burst and wave sequences ([#189](https://github.com/constructive-io/wavegrid/issues/189)) ([0ba747a](https://github.com/constructive-io/wavegrid/commit/0ba747a7e646dbc4d281a85c15aa63229e680dc8))

# [1.3.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/settings@1.2.0...@wavegrid/settings@1.3.0) (2026-11-22)

### Bug Fixes

- **desktop:** authenticate the embedded UI against a joined brain; isolate the store in desktop tests ([7dc65c1](https://github.com/constructive-io/wavegrid/commit/7dc65c1edc84f84744ac1470cae393389f1f4df7))
- **settings,layout:** import keeps the local OSC target; inline layouts export as JSON, not the default preset ([a5320f0](https://github.com/constructive-io/wavegrid/commit/a5320f0230fc78652082604d2f6c111fd21aa1ce))
- **settings:** a kept receiver.lightMap does not bring back removed receiver settings ([8c9801d](https://github.com/constructive-io/wavegrid/commit/8c9801d54e1eb23890b750a0c824271d517edd57))
- **settings:** a project file's osc block replaces the local one whole on refresh ([8f3b9da](https://github.com/constructive-io/wavegrid/commit/8f3b9da4e35627ddd1590d199a07820ab3173094))
- **settings:** keep a local receiver.lightMap on refresh unless the file names an active light map ([9e57cfb](https://github.com/constructive-io/wavegrid/commit/9e57cfbf04576943cd242b9fb627b5c8da393e7e))
- **settings:** reject "." and ".." as project names, keep the local OSC target on project-file refresh ([91b35f5](https://github.com/constructive-io/wavegrid/commit/91b35f57a2dd438129116f2d80c1f55e8c7d3b89))
- **settings:** validate light map names before opening, and apply removed looks/devices on refresh ([167e6f0](https://github.com/constructive-io/wavegrid/commit/167e6f045ff29f34874469cbe4d008f1e6637427))

### Features

- .wavegrid project files kept outside the repo, plus explicit fixture layouts ([f4b2146](https://github.com/constructive-io/wavegrid/commit/f4b2146d7b6cdc2088880a69c36a76dd341ecd2a))
- **auth:** sessions last 30 days instead of 60 minutes ([95c59af](https://github.com/constructive-io/wavegrid/commit/95c59afb01494fb0adc47fa8dc6b23742e8bb56a))
- **desktop:** Join a brain receiver-only mode ([ea220a0](https://github.com/constructive-io/wavegrid/commit/ea220a0f66ed0f5fcb75489614b5219a677980d8))

# [1.2.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/settings@1.1.0...@wavegrid/settings@1.2.0) (2026-09-17)

### Bug Fixes

- **auth:** enforce session revocation on live sockets and add a sign-out button ([997b6ae](https://github.com/constructive-io/wavegrid/commit/997b6ae01a8b89117d4221a33c3ccbbbdb66f28a))

# [1.1.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/settings@1.0.1...@wavegrid/settings@1.1.0) (2026-08-09)

### Features

- **access,desktop:** named access keys + two-column lights debugger ([933e088](https://github.com/constructive-io/wavegrid/commit/933e0880f6eeebf824727a8ba33cecd6be1ff8cf))
- **access:** admin/operator roles + server-side login sessions ([e5b7156](https://github.com/constructive-io/wavegrid/commit/e5b7156b1fe6ec32c163e13de75ce724b4c35ed7))
- **access:** shared guest passphrase — one low-privilege operator to hand out ([70cec2d](https://github.com/constructive-io/wavegrid/commit/70cec2d394e15a5ba190098e6053c0027e21f2d7))
- **desktop,settings:** named light-map library + active-selection ([b7cdf30](https://github.com/constructive-io/wavegrid/commit/b7cdf300eba314a4e2c03b56788bb4b003615490))
- **devices:** authenticated self-registration + user-named device registry ([1b261ba](https://github.com/constructive-io/wavegrid/commit/1b261bafa833a2e3afbd4d7eff7f28071d877e2d))
- **devices:** operator-assigned shards (wavegrid devices assign) + receiver auto-pickup ([7a7b16b](https://github.com/constructive-io/wavegrid/commit/7a7b16b14c6662c0f5d92b2793e8d1ebcff3f156))
- **discovery:** machine-local device identity + mDNS brain discovery ([b15fded](https://github.com/constructive-io/wavegrid/commit/b15fdedf1725b8c18ed5334277f0ea978ec608c0))
- **projects:** portable export/import (config + devices + users; identity/IPs never travel) ([1f82d7a](https://github.com/constructive-io/wavegrid/commit/1f82d7a51b924f6e64228a4db23e8194155022ae))
- **settings,cli,desktop:** clear all — wipe the store behind a typed confirm ([c057b65](https://github.com/constructive-io/wavegrid/commit/c057b65b81dc0645ca8a626244aff6d2df82e620))
- **sync:** revisioned server-mediated config sync + replication (Phase D) ([cbe43c0](https://github.com/constructive-io/wavegrid/commit/cbe43c0b522ceb7bf1d92ed5513043b20a32a5f3))
- **sync:** validate scopes server-side + make UI a sync consumer ([f87d214](https://github.com/constructive-io/wavegrid/commit/f87d2146b36451214cade69b95d1dba587fc2912))

## [1.0.1](https://github.com/constructive-io/Illuminate/compare/@wavegrid/settings@1.0.0...@wavegrid/settings@1.0.1) (2026-08-06)

**Note:** Version bump only for package @wavegrid/settings

# [1.0.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/settings@0.7.0...@wavegrid/settings@1.0.0) (2026-08-05)

**Note:** Version bump only for package @wavegrid/settings

# [0.7.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/settings@0.6.0...@wavegrid/settings@0.7.0) (2026-08-05)

### Features

- **cli:** wavegrid doctor — local + whole-installation diagnostics ([623fafd](https://github.com/constructive-io/Illuminate/commit/623fafda6c76d45a3cd8a058ccda4860eae06903))

# 0.6.0 (2026-08-05)

### Features

- **settings:** centralize projects, secrets, users & config in an appstash store ([c37f8c4](https://github.com/constructive-io/Illuminate/commit/c37f8c4ec076d7a25b7ebb320e1154350273f36c))
