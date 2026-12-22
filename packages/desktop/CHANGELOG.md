# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.8.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/desktop@0.8.0...@wavegrid/desktop@0.8.1) (2026-12-22)

**Note:** Version bump only for package @wavegrid/desktop

# 0.8.0 (2026-12-22)

### Bug Fixes

- **auth:** enforce session revocation on live sockets and add a sign-out button ([380a36a](https://github.com/constructive-io/wavegrid/commit/380a36a747c995b90a738e2b2b02bf8484af469c))
- **cli,desktop:** report when a project-file refresh kept this machine's OSC target ([e0f4c4b](https://github.com/constructive-io/wavegrid/commit/e0f4c4bf34ee9b3b4a970ec802b706c99783bca8))
- **desktop:** authenticate the embedded UI against a joined brain; isolate the store in desktop tests ([5bbda39](https://github.com/constructive-io/wavegrid/commit/5bbda3997e8f10fb8e0e1303401f1e6c18ffe021))
- **desktop:** centre the brand and project tiles on the collapsed icon rail ([5676a33](https://github.com/constructive-io/wavegrid/commit/5676a330d0bf9eb2b27f600ac16c40207420b1b7))
- **desktop:** externalize @wavegrid/doctor so main.js stops requiring ws itself ([dfda7f4](https://github.com/constructive-io/wavegrid/commit/dfda7f4edecfa7594ae177fe8ba7fc531d696a18))
- **desktop:** give the show's receiver the selected project's OSC target ([777b3e2](https://github.com/constructive-io/wavegrid/commit/777b3e25e9c4b54a7bd029b3b988fa278b1dd7cb))
- **desktop:** keep electron-forge start working from packages/desktop under pnpm ([6d6dfa5](https://github.com/constructive-io/wavegrid/commit/6d6dfa5a45e0015807e88b236c30b8c84c386eb6))
- **desktop:** keep the native laser view out of the way and on the current project ([53463ad](https://github.com/constructive-io/wavegrid/commit/53463adcfee4c6192e97b1a9a5c5d5159756139a))
- **desktop:** load forge makers only when making artifacts ([e0850ec](https://github.com/constructive-io/wavegrid/commit/e0850ec7562a5be54a77ff0e0d3c543196a0b6e3))
- **desktop:** local light-map edits, flag duplicates instead of cascade-swap ([083c879](https://github.com/constructive-io/wavegrid/commit/083c879f97fe5226f04b80b914c4e96a279fc7ef))
- **desktop:** make electron-forge start work under pnpm ([29f5998](https://github.com/constructive-io/wavegrid/commit/29f59983e6364a31864dbf895a841f936df33c4f))
- **desktop:** make user delete work, refetch panels on a project change ([42723f8](https://github.com/constructive-io/wavegrid/commit/42723f8632d72eb6684cada75ccc53a230b0492e))
- **desktop:** recover the embedded laser view when a project switch restarts the brain ([64b3c5d](https://github.com/constructive-io/wavegrid/commit/64b3c5dbd9e3cee7c73cfd0e11da7e87a1d0155e))
- **desktop:** reset the import dialog on Close, and mention .wavegrid files ([49dcbb0](https://github.com/constructive-io/wavegrid/commit/49dcbb0838bea51b500d88852276a4cbe2e34c47))
- **osc:** default the BEYOND host to 127.0.0.1 ([449d61b](https://github.com/constructive-io/wavegrid/commit/449d61ba11cd8923d019338501019952c6ad2f0f))
- **receiver:** prefer configured brain over discovery ([e533b54](https://github.com/constructive-io/wavegrid/commit/e533b543a75b1df2598df114cf4cf7e686346c26))
- **settings,layout:** import keeps the local OSC target; inline layouts export as JSON, not the default preset ([ae6cc8b](https://github.com/constructive-io/wavegrid/commit/ae6cc8b8eeba93cfa4b2e2be583e6164d3a30e23))

### Features

- .wavegrid project files kept outside the repo, plus explicit fixture layouts ([4634dce](https://github.com/constructive-io/wavegrid/commit/4634dcefa74a1a31f469ca376eed52b40dda23c4))
- **access,desktop:** named access keys + two-column lights debugger ([9c18c83](https://github.com/constructive-io/wavegrid/commit/9c18c83af0b78671553cb6e56e751aec2c709af3))
- **access:** admin/operator roles + server-side login sessions ([5b4410c](https://github.com/constructive-io/wavegrid/commit/5b4410c8f7a33b53e81a6b7d638e13672ba1f09b))
- **access:** shared guest passphrase — one low-privilege operator to hand out ([f78ae60](https://github.com/constructive-io/wavegrid/commit/f78ae60cd0a3bf38ff46c0b397e770deb8c68859))
- **desktop,doctor:** live Status dashboard + receiver controls ([715fd92](https://github.com/constructive-io/wavegrid/commit/715fd922340ca75d28b1322cbde994fcb9bb6954))
- **desktop,doctor:** scan-to-open QR, network diagnostics, scrollable tool panel ([b428007](https://github.com/constructive-io/wavegrid/commit/b4280078c5e5ccd766deea3446b4099cd56357c4))
- **desktop,settings:** named light-map library + active-selection ([f1a500d](https://github.com/constructive-io/wavegrid/commit/f1a500d55680441dd3dd2a88f0d1efca33b9b7a2))
- **desktop,ui:** sign the embedded artist UI in so a project switch doesn't ask for a password ([8e183c4](https://github.com/constructive-io/wavegrid/commit/8e183c43bae31909e148e32d447f5ee0fde55fd2))
- **desktop:** Aircraft screen with map, request budget and live output control ([f1c3ca3](https://github.com/constructive-io/wavegrid/commit/f1c3ca38b602201f6a426f14d844a3419122b0a7))
- **desktop:** bring Constructive brand icons, loader, and boot splash ([dd6522f](https://github.com/constructive-io/wavegrid/commit/dd6522fb5407e475af13540672da005a0aa0e084))
- **desktop:** canvas light-map debugger — tap-to-map, identify, auto-map ([e8e5e70](https://github.com/constructive-io/wavegrid/commit/e8e5e702bf04fea7eab60b8c4ecf9d626c0f7c5d))
- **desktop:** create-project wizard + project config editor ([b0e7b16](https://github.com/constructive-io/wavegrid/commit/b0e7b16cd585c4d77da969366a6bdc747e49b330))
- **desktop:** Devices admin route — list, rename, assign/clear shard ([1991f54](https://github.com/constructive-io/wavegrid/commit/1991f54da4c800519f91c07137a371973770d48f))
- **desktop:** Electron admin shell embedding the laser UI (Phase 0+1) ([265090d](https://github.com/constructive-io/wavegrid/commit/265090d17c1101f295f3e24036f9ee83ff00a7d5))
- **desktop:** export/import a project through native file dialogs ([053180c](https://github.com/constructive-io/wavegrid/commit/053180cdccd18c0629305484a72a4c26613663d4))
- **desktop:** group the sidebar by Run/Set up/Advanced behind one project switcher ([f05244e](https://github.com/constructive-io/wavegrid/commit/f05244e4f05019dab7834c001d5121e3b29c572c))
- **desktop:** Join a brain receiver-only mode ([7afb0bf](https://github.com/constructive-io/wavegrid/commit/7afb0bfe61faf6fec849d104735c2d09ba7b9a83))
- **desktop:** Layout route picks the preset from the known list instead of a free-text id ([085ae75](https://github.com/constructive-io/wavegrid/commit/085ae7571b983a7e33019c5c7c874654d2558de9))
- **desktop:** light-map debugger (Lights route) ([8e8e631](https://github.com/constructive-io/wavegrid/commit/8e8e631efb2cd7b51871a601cbad8184c947175d))
- **desktop:** OSC debugging moves into Output, and looks stay in the show UI ([3b8d1b7](https://github.com/constructive-io/wavegrid/commit/3b8d1b7f87f2b4ab8bc4a99031092fc526b01839))
- **desktop:** OSC output route + mDNS brain discovery in Devices ([b0b3684](https://github.com/constructive-io/wavegrid/commit/b0b3684788c435ff06d2468609203e75655759b9))
- **desktop:** show small protected zones in feet on the aircraft map ([2aac41b](https://github.com/constructive-io/wavegrid/commit/2aac41b3dd511c9e4926b39067ade6a1965281ce))
- **desktop:** show the brand icons and loader at runtime ([faafea0](https://github.com/constructive-io/wavegrid/commit/faafea022eeb3678c4dd7cdcf74ae9eabb99ef52))
- **desktop:** users + secrets admin (Users & Secrets route) ([150c687](https://github.com/constructive-io/wavegrid/commit/150c68788431d02653333a267057c009e0a84586))
- full-screen embedded show UI, and speed+fade as the fixed master sliders ([4f7f57b](https://github.com/constructive-io/wavegrid/commit/4f7f57bde31404229b985c00f4f0b9fc4c4baa6f))
- Grace numbering that matches the venue, and desktop navigation updates ([b1b2f25](https://github.com/constructive-io/wavegrid/commit/b1b2f254b5ba7ac4b41d6dec6f552ccc7ee09253))
- **jetstream:** control MSP150 plugs in WaveGrid ([8c0dc71](https://github.com/constructive-io/wavegrid/commit/8c0dc71112676b47623df136a1d21941d8320232))
- **layout:** concentric ring layouts — hollow centres, symmetric discs, per-project shorthand ([4b65a26](https://github.com/constructive-io/wavegrid/commit/4b65a264f7334f34eed91217961fd775ca553a8a))
- probe the OSC target, default BEYOND to 8000, add an in-app OSC debugger ([74a13bc](https://github.com/constructive-io/wavegrid/commit/74a13bc66314513a70ac0bf314eb936845cb76f8))
- projector fixture kind, interleaved 12x2 layout, dormant projector control API ([f1e3c51](https://github.com/constructive-io/wavegrid/commit/f1e3c516e16bf75ce8ac0276eca4c066b1cb4535))
- **settings,cli,desktop:** clear all — wipe the store behind a typed confirm ([4a825f2](https://github.com/constructive-io/wavegrid/commit/4a825f2633e2794105bcdf8e1391eb9a9b2c2000))
- **shelly:** smart plug control with burst and wave sequences ([#189](https://github.com/constructive-io/wavegrid/issues/189)) ([6ad66f1](https://github.com/constructive-io/wavegrid/commit/6ad66f1d3aa5e1734f20c72415d24dd21af859e9))
- **ui,desktop:** explain a red connection dot + follow the project in use ([408e578](https://github.com/constructive-io/wavegrid/commit/408e5783f2812243f3a3dbcf0dc6cf2171d8ffc9))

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
