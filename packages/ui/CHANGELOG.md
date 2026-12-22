# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [1.9.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/ui@1.9.0...@wavegrid/ui@1.9.1) (2026-12-22)

**Note:** Version bump only for package @wavegrid/ui

# 1.9.0 (2026-12-22)

### Bug Fixes

- a UI that falls behind the state feed skips frames instead of freezing ([136988a](https://github.com/constructive-io/wavegrid/commit/136988a55bf47e07b49447e9716625326a92a833))
- add missing test/lint scripts so all packages run in CI ([4782229](https://github.com/constructive-io/wavegrid/commit/47822297beea11bf74c04d6a98a0bc5fc827887b))
- add pride-ring tile to animation palette ([6bff1d6](https://github.com/constructive-io/wavegrid/commit/6bff1d64b0f6818af02390d69f12fdfef8a003cb))
- always show brightness controls, move Motion tab before Debug ([bbd8267](https://github.com/constructive-io/wavegrid/commit/bbd826707198c88acaefe6c239efb61299dbb351))
- always show view-flip toggle button ([32c6588](https://github.com/constructive-io/wavegrid/commit/32c6588a72883f750f39a73a9c607772253cebda))
- **auth:** enforce session revocation on live sockets and add a sign-out button ([380a36a](https://github.com/constructive-io/wavegrid/commit/380a36a747c995b90a738e2b2b02bf8484af469c))
- canvas wrapper fills parent container instead of sizing to content ([eaa88ed](https://github.com/constructive-io/wavegrid/commit/eaa88ed42c58ecaef75e064ef84b75cac16bd955))
- correct CSS rotation direction in view-flip counter-transform ([8e412be](https://github.com/constructive-io/wavegrid/commit/8e412bed1adb8f5e965d22db797fe755878e8f25))
- destructure onShift in ToolContent params ([738ec9d](https://github.com/constructive-io/wavegrid/commit/738ec9d8c8df8c060a59a04f37552fb05eb62ea6))
- diff plugin parameter updates against brain state ([8732e0a](https://github.com/constructive-io/wavegrid/commit/8732e0a2c4dd72e8d848131b0305cbce9c1ddf65))
- fail closed when .users file is missing — reject with 503 instead of minting tokens ([4c7799b](https://github.com/constructive-io/wavegrid/commit/4c7799b5a61a52e090469c8a6179ac539260d43a))
- grid clear on switch, ctx.noise/xy/smoothstep, trans scene, rainbow anim, brightness ([84912b0](https://github.com/constructive-io/wavegrid/commit/84912b093573223a5c6b4c2f105c34319f8b4d50))
- guard against negative radius in createRadialGradient ([394631d](https://github.com/constructive-io/wavegrid/commit/394631d656018878c079ffd4305994babb9b791f))
- limit plugin updates to explicitly changed params ([17937f6](https://github.com/constructive-io/wavegrid/commit/17937f6c4ed7cfdf7ddac64c2ccda2c3a4c6cd30))
- **looks:** Save after Stop records the look as Solid, not the last animation ([90e8079](https://github.com/constructive-io/wavegrid/commit/90e8079362403d5a3d901f8ee6799de9ab34a9ab))
- **looks:** Save/rename without window.prompt — Electron has none, so Save silently did nothing ([efb9776](https://github.com/constructive-io/wavegrid/commit/efb97766caf076715c282b068448f79beb36ddef))
- lower speed minimum to 0.001x and apply speed to receiver patterns ([3fd3845](https://github.com/constructive-io/wavegrid/commit/3fd384560539c4734786799834e3d2caefcc9651))
- make Fade slider 3x wider than Bright/Attack ([b945035](https://github.com/constructive-io/wavegrid/commit/b945035f61b7e4f32fc7356cfe19fcd5b5b6027d))
- make grid canvas responsive for iPhone and iPad viewports ([507f069](https://github.com/constructive-io/wavegrid/commit/507f06935343cd3c313f51caa2b1d9c9beaf3a8f))
- make JWT permanent (no expiry) — login once, stay logged in forever ([b1adbb0](https://github.com/constructive-io/wavegrid/commit/b1adbb07bbdc5a8749e6a70b1ae9b7116f826dc2))
- pattern engine handles mixed-format patterns, adds ctx.frame, NaN guards ([7d2b5d1](https://github.com/constructive-io/wavegrid/commit/7d2b5d18492e9c7e995de5b2a0a9e1ff0a42dcac))
- **pool:** send the current at ~4 Hz, not every pool frame; UI keeps the last one ([15a24ce](https://github.com/constructive-io/wavegrid/commit/15a24ce6e7cd302baa4fdcd486134921a1b43f48))
- Pride tab patterns fail to evaluate on receiver and server polar() mismatch ([7dde54b](https://github.com/constructive-io/wavegrid/commit/7dde54b8be4785e9e8ddfd3a84f82b1481886a69))
- proxy plugin assets in UI development ([3cdbbbf](https://github.com/constructive-io/wavegrid/commit/3cdbbbfbb059e799b1d2e867a382c31397a81f44))
- reject reserved plugin parameter names ([944b157](https://github.com/constructive-io/wavegrid/commit/944b1571eb34a80c6a0556182208dea18c4039da))
- remove inline stop button from AnimationPalette (global stop is sufficient) ([32145b0](https://github.com/constructive-io/wavegrid/commit/32145b059e601788f7a339bcfbdd061894f9b2fe))
- remove pride-diagonal and pride-scroll, slow down pride-ring ([7ebc9f1](https://github.com/constructive-io/wavegrid/commit/7ebc9f1fdef722e36e1f9b2ef940d88e3e28892e))
- replace localStorage auth with server-signed JWT tokens ([e3a21ab](https://github.com/constructive-io/wavegrid/commit/e3a21ab37357d56f1e750bc26b79fb7bc858762a))
- require WG_JWT_SECRET env var — no auto-generated secret files ([a252cac](https://github.com/constructive-io/wavegrid/commit/a252caccdf3cad9b2970b4ff737e888daa76d988))
- restore HSL-based orb rendering for vivid colors ([52a7544](https://github.com/constructive-io/wavegrid/commit/52a7544651efa71001c4f8fbdd2aa0e340a79b1c))
- Ring animation uses polar rotation, sequences list full height ([e575b1b](https://github.com/constructive-io/wavegrid/commit/e575b1b9b76f75a35d0d0c46d3924a71f5b1c43d))
- sequences list uses responsive CSS grid (2 cols when wide, 1 when narrow) ([d704a9c](https://github.com/constructive-io/wavegrid/commit/d704a9c6d19e465d051be453cde06fea54fb1975))
- sequences tab uses full-height flexbox layout ([63ce5db](https://github.com/constructive-io/wavegrid/commit/63ce5db3bf6bf14c1ff1b710ea0426b95e374bb3))
- **server:** isolate websocket fanout and resync clients ([0755de1](https://github.com/constructive-io/wavegrid/commit/0755de1729a0650b7b52d106ae711e8f52cc4cd6))
- **ui:** a slider gutter you can actually see, and no Debug tab in the show UI ([2a4113d](https://github.com/constructive-io/wavegrid/commit/2a4113da8dac703d865478a74da3592ae8b1b587))
- **ui:** brightness tab snapshots colors once, only modulates brightness — no color changes ([9097912](https://github.com/constructive-io/wavegrid/commit/9097912e2cd890f607ead95b16d9fc8173ba1a23))
- **ui:** don't re-snapshot when switching between brightness modes ([b0efde5](https://github.com/constructive-io/wavegrid/commit/b0efde56fec11d2c989246111885458a4c7f181d))
- **ui:** fixed 7x7 dot size for all layouts + store-authoritative JWT secret ([4676bee](https://github.com/constructive-io/wavegrid/commit/4676bee49bdc5cd8753200ea81948b052f9c0bf3))
- **ui:** GracePaint — drop the Start button; any tap already takes over the window ([480abb1](https://github.com/constructive-io/wavegrid/commit/480abb143597b87e52ed2f8c67032ab82e312ca7))
- **ui:** keep sync refetch outside state updates ([596b1ea](https://github.com/constructive-io/wavegrid/commit/596b1eababbff49353211940f48169eed764c6f1))
- **ui:** login screen shows the product name ([a022285](https://github.com/constructive-io/wavegrid/commit/a022285c69cfd7bc6f8e0708880e648e8843cb4f))
- **ui:** pool blackout stays black; markers land on Paint's orbs ([d597348](https://github.com/constructive-io/wavegrid/commit/d597348abe4bb4197240cc4179a8c6c946e0e71f))
- **ui:** pool review fixes — undo orientation on touch, black out on tab leave, ring thinning, cheap source cull ([6d863eb](https://github.com/constructive-io/wavegrid/commit/6d863eb425cd94a6c53bad91ccc1de1c462f1461))
- **ui:** recover from a dead session instead of stranding the operator ([c35e546](https://github.com/constructive-io/wavegrid/commit/c35e546e95ede05dd9d92da911e1885fed588778))
- **ui:** shrink phone grid 8% + remove auth middleware ([2c9f4d7](https://github.com/constructive-io/wavegrid/commit/2c9f4d7dcfe083f8e01bf7891d4f068e4e2af3dd))
- **ui:** the range gutter reads as a dark blue channel, not a grey bar ([397cea7](https://github.com/constructive-io/wavegrid/commit/397cea7b4e22e97cbaaf29ca19bb4d02df6e3eb3))
- use 3000-series ports for all processes ([04d6a65](https://github.com/constructive-io/wavegrid/commit/04d6a659c6bc45de04aad73554bb47ada809125f))
- use logarithmic scale for animation speed slider (more granularity below 1x) ([ba8fadc](https://github.com/constructive-io/wavegrid/commit/ba8fadcb91fed98d599755ed4bf94b94dafcccca))
- use ResizeObserver for grid canvas so it always fits available space ([03a350f](https://github.com/constructive-io/wavegrid/commit/03a350fc5f669a0aef9221a453451158ae604007))
- use runtime env vars for site metadata (no rebuild per deployment) ([0c7ab42](https://github.com/constructive-io/wavegrid/commit/0c7ab4293452b7fddd689824505bac832952e965))
- vivid trans pink (sat 100), Solid Vibes gradients only, bump dim scenes ([623e3ea](https://github.com/constructive-io/wavegrid/commit/623e3ea91a8cd77829c9afb138c93d45b481b252))
- **ws:** tighten heartbeat and reconnect handling ([9cce80e](https://github.com/constructive-io/wavegrid/commit/9cce80e63f5247a56d6c2c862d1b3fa915d36d0d))

### Features

- @wavegrid/ui — Next.js 15 + Tailwind v4 frontend with audio reactive mode ([76dc15e](https://github.com/constructive-io/wavegrid/commit/76dc15e4d0e7c8033d1877ff9ee2188ac799041f))
- add 15 more USA animated patterns (total 27 animations) ([8c3e5f1](https://github.com/constructive-io/wavegrid/commit/8c3e5f1c904cac0c739694c5437e1122427a7e60))
- add 30 new creative patterns to the Patterns tab ([5f4ceb7](https://github.com/constructive-io/wavegrid/commit/5f4ceb7cc8b4222451a52de5072da8bb7c94a752))
- add 40 more patterns with varied color palettes ([8fb29d1](https://github.com/constructive-io/wavegrid/commit/8fb29d1a87b83eff4b680fedc0f97db5edd8993d))
- add 60 new patterns — 22 statics/solids + 38 animations ([88dcef0](https://github.com/constructive-io/wavegrid/commit/88dcef0499bbf2d9de198eb0c37546cde2072c8c))
- add 7 new scenes (heart, sf, smiley, forest, fire, night, checker) and reorder tabs ([7972073](https://github.com/constructive-io/wavegrid/commit/797207355c5881126db4aef0523046a55c2c6dc4))
- add animation speed slider and pride-ring animation ([0221a23](https://github.com/constructive-io/wavegrid/commit/0221a23172c36e8f8dab13d1080cb1d995a4ff55))
- add client-side view-flip toggle to counter-rotate grid display ([53a7dd4](https://github.com/constructive-io/wavegrid/commit/53a7dd49b5b33d8db40344b85001419f6942e871))
- add global stop-animation button and group header controls ([269cd78](https://github.com/constructive-io/wavegrid/commit/269cd782aca3140f46627d48f8fd78a39100b3c7))
- add GRID=COLSxROWS shorthand parsing, simplify ecosystem config ([fd48e9a](https://github.com/constructive-io/wavegrid/commit/fd48e9ae0918a8ca9d70525e286e2f35803a1880))
- add lesbian flag patterns (3 static + 5 animated) to Pride tab ([11bc903](https://github.com/constructive-io/wavegrid/commit/11bc903d0e669ea29941f529e2e8eac2097e8b1e))
- add local pattern preview + extend speed slider range ([f7a1c0d](https://github.com/constructive-io/wavegrid/commit/f7a1c0d10411d84767fba0f29a9574e3b8c02928))
- add mirror controls (horizontal/vertical flip) ([9b763a1](https://github.com/constructive-io/wavegrid/commit/9b763a12dfc26470e7ffd174a81df8d2ed00f998))
- add paint clear button and global rotation controls ([3db737e](https://github.com/constructive-io/wavegrid/commit/3db737eeeef8a1260f3fa3e54fa998d65e1f1cf5))
- add preview toggle to Patterns tab ([82a87db](https://github.com/constructive-io/wavegrid/commit/82a87db9e19d2c8d5f809688c8706d3fed5c138c))
- add Pride ROYGBIV animations (scroll, flow, diagonal, breathe, rotate) ([132d67c](https://github.com/constructive-io/wavegrid/commit/132d67c24ed6dce2fa4bf0e3b128ed138eaf1a7b))
- add Pride tab (eval-based) and Patterns editor panel ([e640152](https://github.com/constructive-io/wavegrid/commit/e6401520c1afdf6b866e7abe40713c3c960057f5)), closes [#5](https://github.com/constructive-io/wavegrid/issues/5) [#F5A9B8](https://github.com/constructive-io/wavegrid/issues/F5A9B8)
- add rainbow static variations and reorder Pride animations ([9e2c0ab](https://github.com/constructive-io/wavegrid/commit/9e2c0ab0db05412f191e17c55ee256d9d7a5dda7))
- add realistic flag variations + more R/W/B animations, remove Motion tab ([bbf31fe](https://github.com/constructive-io/wavegrid/commit/bbf31fe34ff3da32181a96d7ea6305a087db0238))
- add reset-to-1x button on all speed sliders ([b8186b9](https://github.com/constructive-io/wavegrid/commit/b8186b96c28b54ec3faf8a0617a0f2830028e396))
- add ROYGBIV quick-pick color swatches to paint tab ([11caff0](https://github.com/constructive-io/wavegrid/commit/11caff094c120356a2743908681e0366a1cd5b4a))
- add shift effect with radial dial UI (wrap mode) ([df3767e](https://github.com/constructive-io/wavegrid/commit/df3767e8ea987c94989bff56f7ff36d00104f695))
- add Solid Vibes sequence, bump all scene brightness to 100% ([0265936](https://github.com/constructive-io/wavegrid/commit/02659362e20fc6bf78dee425ca504bdb833a18c7))
- add speed slider to Patterns tab, flag previews, more flags, remove smiley, fix white brightness ([916a209](https://github.com/constructive-io/wavegrid/commit/916a2093c7729e3a16810b6925303c0ef94a0b77))
- add static pride/trans patterns + auto-cancel playlist on new command ([3245249](https://github.com/constructive-io/wavegrid/commit/32452494c2dc144328c2ba43a91cbdd4af82a4ca))
- add Traefik reverse proxy with Let's Encrypt SSL ([45e92b7](https://github.com/constructive-io/wavegrid/commit/45e92b700e4144ec816ce96a45932206bddf8471))
- add USA flag patterns + pure red/white/blue animations (no pink) ([b0ad649](https://github.com/constructive-io/wavegrid/commit/b0ad64982ec416033f5073a5a5f0e1a44598d5d5))
- add USA tab with 22 red/white/blue patterns for 250th anniversary ([81a04d4](https://github.com/constructive-io/wavegrid/commit/81a04d45e5499dcf7cd463ab4c3e6ed947c9ac14))
- add Video tab — webcam-to-grid with blend modes ([c66e6df](https://github.com/constructive-io/wavegrid/commit/c66e6df6a7430a584151590e263ad236b1817362))
- **audio:** Grace mode — music steers GracePaint colour only (slow hue/sat drift, gradient step on strong beats); brightness stays with the animation ([dc2a45f](https://github.com/constructive-io/wavegrid/commit/dc2a45f7338124c03cfdf5d521598a490662a021))
- combine animations and brightness into single Anim tab ([23c1783](https://github.com/constructive-io/wavegrid/commit/23c1783ac2145e37109088403d23e7de2cd3ac9f))
- config-driven layouts (grids/rings/filled rings) + wavegrid CLI ([e523411](https://github.com/constructive-io/wavegrid/commit/e523411c82bdb59e0a99cc83c0e7dfe93372d30f))
- configurable site metadata per deployment (OG/SMS previews) ([3031e67](https://github.com/constructive-io/wavegrid/commit/3031e67e0c2e0518bd5c89d9f7d6e2a68429b8e5))
- default mini-grid preview to ON across all tabs ([7f09b71](https://github.com/constructive-io/wavegrid/commit/7f09b71170d0580276ad0b1f63941db14dd274fc))
- default Video tab to Brightness blend mode with boosted brightness ([617f9f7](https://github.com/constructive-io/wavegrid/commit/617f9f7289ef76ea5a94504f0870b4563ecf6c5a))
- default view-flip toggle to ON (user's perspective) ([6ddef75](https://github.com/constructive-io/wavegrid/commit/6ddef75ddc67893f5001d29800fa4b3fd54e580b))
- **desktop,doctor:** scan-to-open QR, network diagnostics, scrollable tool panel ([b428007](https://github.com/constructive-io/wavegrid/commit/b4280078c5e5ccd766deea3446b4099cd56357c4))
- **desktop,ui:** sign the embedded artist UI in so a project switch doesn't ask for a password ([8e183c4](https://github.com/constructive-io/wavegrid/commit/8e183c43bae31909e148e32d447f5ee0fde55fd2))
- **desktop:** Aircraft screen with map, request budget and live output control ([f1c3ca3](https://github.com/constructive-io/wavegrid/commit/f1c3ca38b602201f6a426f14d844a3419122b0a7))
- **desktop:** OSC debugging moves into Output, and looks stay in the show UI ([3b8d1b7](https://github.com/constructive-io/wavegrid/commit/3b8d1b7f87f2b4ab8bc4a99031092fc526b01839))
- full-screen embedded show UI, and speed+fade as the fixed master sliders ([4f7f57b](https://github.com/constructive-io/wavegrid/commit/4f7f57bde31404229b985c00f4f0b9fc4c4baa6f))
- Grace numbering that matches the venue, and desktop navigation updates ([b1b2f25](https://github.com/constructive-io/wavegrid/commit/b1b2f254b5ba7ac4b41d6dec6f552ccc7ee09253))
- group patterns into Solids/Static/Animated sections + 10 bright patterns ([75b5ad0](https://github.com/constructive-io/wavegrid/commit/75b5ad0951a9159a1c8bf159b620423b9b94d050))
- **jetstream:** control MSP150 plugs in WaveGrid ([8c0dc71](https://github.com/constructive-io/wavegrid/commit/8c0dc71112676b47623df136a1d21941d8320232))
- **looks:** GracePaint Looks saved on the brain — Save / tap to recall / rename / delete strip, persisted in the project state dir, shared by every UI ([c5b52de](https://github.com/constructive-io/wavegrid/commit/c5b52dea6919db7defbb55dd96b748b4515e4b08))
- migrate React UI to QuickJS protocol ([c4c8a3b](https://github.com/constructive-io/wavegrid/commit/c4c8a3b8a23429f3263592664dc2ed7b90d599ed))
- multi-grid deployment — run 7×7 and 7×2 shows simultaneously ([9d53caf](https://github.com/constructive-io/wavegrid/commit/9d53cafa857523ef85bdb30218a85ca148e24890))
- persist active tab in localStorage across refreshes ([48622a8](https://github.com/constructive-io/wavegrid/commit/48622a85368cbc1837310a0508a8c10fe0a2beea))
- playlist system + fix Pride/Patterns tabs + pride anims in Anim tab ([d152412](https://github.com/constructive-io/wavegrid/commit/d152412067500e02ad858b461b81d5bd9ac3b1f2))
- **pool:** Hold / Fade toggle — held strokes stay until Dissolve or Blackout ([6e53b0e](https://github.com/constructive-io/wavegrid/commit/6e53b0e77534d210210f25520ca3c1a03ce30d22))
- **pool:** Hold works in Droplets — each ripple leaves its colour behind ([c0778b3](https://github.com/constructive-io/wavegrid/commit/c0778b3cdb961633871d55def9f9227b82c32bdc))
- **pool:** reuse Paint's colour picker and add a beams-only preview toggle ([4c31795](https://github.com/constructive-io/wavegrid/commit/4c31795828db568a195426cc91129b19a46e0939))
- **pool:** Rotate — a constant slow turn of the whole pool under every mode ([05b9346](https://github.com/constructive-io/wavegrid/commit/05b934691098893883c6e469a6029a51ced22398))
- **pool:** run the Pool field on the server; UI sends gestures and draws the shared field ([401b809](https://github.com/constructive-io/wavegrid/commit/401b8094b71b8f25a08d9d3535f3097dfdae4c58))
- **pool:** the current — drags stir a slow persistent flow that carries the light ([afde7e7](https://github.com/constructive-io/wavegrid/commit/afde7e7ce98e859b3d5ab57d02a0cc92ec92ab39))
- projector fixture kind, interleaved 12x2 layout, dormant projector control API ([f1e3c51](https://github.com/constructive-io/wavegrid/commit/f1e3c516e16bf75ce8ac0276eca4c066b1cb4535))
- register built-in UI tabs with layout visibility conditions ([2ab8e04](https://github.com/constructive-io/wavegrid/commit/2ab8e04db27c7cb0ac0ce536e213be4b040f47af))
- remove Flag Tight + Betsy Ross, add Flag Classic (3x3 blue canton) ([65ffee8](https://github.com/constructive-io/wavegrid/commit/65ffee816bc9b6ab92e1b49802a6feca66d4d6e3))
- remove logout button, show fade slider on mobile always ([ff49973](https://github.com/constructive-io/wavegrid/commit/ff4997350c95c249cac2afa61231e49720947bda))
- rename simulator to server, fix broadcast, add mic input ([b222368](https://github.com/constructive-io/wavegrid/commit/b222368624a494d73ac64d0c1a648e43f34cff18))
- render project plugin tabs and declarative controls ([d80162a](https://github.com/constructive-io/wavegrid/commit/d80162a9bed13b42435fdc30b94cd24f0f50a7cc))
- reorder USA flags — Flag Classic [#1](https://github.com/constructive-io/wavegrid/issues/1), Flag V2 [#2](https://github.com/constructive-io/wavegrid/issues/2), remove Flag Wide ([05a71a6](https://github.com/constructive-io/wavegrid/commit/05a71a6e496cd90ae582d4fc1fd1b3fa75344fae))
- responsive ControlGrid layout for paint UI and all control tabs ([8970741](https://github.com/constructive-io/wavegrid/commit/89707416a16a2d0e2b6f941b88ed46aca64c1743))
- restore LP filter, add fade slider, bump pattern brightness ([b76eb44](https://github.com/constructive-io/wavegrid/commit/b76eb44b0f1e26667249bcae4514d6b0b3d8c69c))
- sequences and playlists that know which rig they are for ([3edd4ae](https://github.com/constructive-io/wavegrid/commit/3edd4aefd1ca5d9dab5acb4c0ce183e10a0f8a7e))
- sequences tab + server-side evalPattern preview + remove built-in HTML UI ([b8d8dd7](https://github.com/constructive-io/wavegrid/commit/b8d8dd7ea816f74af4c6688582372814d837e66f))
- server-side audio+animation compositing — audio layer blends on top of animations ([4ec669c](https://github.com/constructive-io/wavegrid/commit/4ec669c3d6d35a469932462a5889172a58817de5))
- **settings:** centralize projects, secrets, users & config in an appstash store ([2a02a44](https://github.com/constructive-io/wavegrid/commit/2a02a44b2ce8cf009ab4e4e231cf09375c3340d0))
- **shelly:** smart plug control with burst and wave sequences ([#189](https://github.com/constructive-io/wavegrid/issues/189)) ([6ad66f1](https://github.com/constructive-io/wavegrid/commit/6ad66f1d3aa5e1734f20c72415d24dd21af859e9))
- speed slider on Pride tab, 100% brightness, trans scene, Pride & Trans sequence ([6b4df35](https://github.com/constructive-io/wavegrid/commit/6b4df350b96ed1b97235b5ebd58cf1674e68532c))
- state persistence, I ❤️ SF animation, clear fix, default to black ([2eb490f](https://github.com/constructive-io/wavegrid/commit/2eb490f37d70507b48ef10d26e82a27b141e884b))
- sync slider state from server on UI refresh ([ba18fa9](https://github.com/constructive-io/wavegrid/commit/ba18fa9d2e280efbcc3205c716c3dfa54225688a))
- **sync:** validate scopes server-side + make UI a sync consumer ([dbecce4](https://github.com/constructive-io/wavegrid/commit/dbecce48b1d9bec34d1a338e8fa66bc75f824dcb))
- **ui,desktop:** explain a red connection dot + follow the project in use ([408e578](https://github.com/constructive-io/wavegrid/commit/408e5783f2812243f3a3dbcf0dc6cf2171d8ffc9))
- **ui,server:** unified brain — Vite SPA served by the server + server/receiver commands ([7577690](https://github.com/constructive-io/wavegrid/commit/757769075a110bd77b07920aceea0233434d9df9))
- **ui:** all 9 creative tabs + global audio engine + remove Brush tab ([b000e0e](https://github.com/constructive-io/wavegrid/commit/b000e0ef14f508e07acbc99162d43d7353baabbb))
- **ui:** Audio tab hears the room — raw mic (no echo-cancel/noise-suppression/AGC), finer FFT, auto-levelling to the room; mic is the default source; Audio tab shown again ([252b307](https://github.com/constructive-io/wavegrid/commit/252b3075b9e70d661329dc46d08cdebc3c0d87c8))
- **ui:** Brightness tab — global overlay with breathe, ripple, wave, fire, shimmer modes ([27489c3](https://github.com/constructive-io/wavegrid/commit/27489c3a2f06752fb7070a934f9908941426fd4b))
- **ui:** flag animations (spin/ripple/wave), dark purple toggle, Jordan flag ([c060484](https://github.com/constructive-io/wavegrid/commit/c060484ad5826817ba3ea3b61645c25c469d675b))
- **ui:** Flags tab — 20 country flags mapped to 7×7 grid patterns ([41ce43c](https://github.com/constructive-io/wavegrid/commit/41ce43cca41497657b8a9ba66d4ecfec838ac55e))
- **ui:** Grace tab — 16 gradient palettes × 14 slow rotating looks; inner four of grace-28 read as centre ([1162b88](https://github.com/constructive-io/wavegrid/commit/1162b8856bf5b335ff0fd57bbb396975ba3566c3))
- **ui:** GracePaint animations read on the lasers — lit panes hold 80–100, dark panes go to 0, no all-dark moments ([f2cdb50](https://github.com/constructive-io/wavegrid/commit/f2cdb50382fdd529b4f4b7906f90e8e4f21487bb))
- **ui:** GracePaint colour controls in sub-tabs — Gradients (+ rotation), Ring Colours, Paint ([da8616d](https://github.com/constructive-io/wavegrid/commit/da8616defa58b1533f94adce5895fbdd373dac17))
- **ui:** GracePaint gradients and ring pairs take over the whole window (clear paint) ([d36b3e4](https://github.com/constructive-io/wavegrid/commit/d36b3e4025adf1525919af87c0745a8c06016ab7))
- **ui:** GracePaint polish — Still→Solid, breathers dip deep and move last, colour sub-tab icons, Preview toggle removed ([7e9830a](https://github.com/constructive-io/wavegrid/commit/7e9830a81586d203642544eaffebf941c59f5a23))
- **ui:** GracePaint simplified — no Speed/Brightness, explicit Rotation speed; colour picks never restart the running animation; hide unused tabs; Unwind keeps the centre lit ([e50831b](https://github.com/constructive-io/wavegrid/commit/e50831b84c962556e118c13755207cdc780d5564))
- **ui:** GracePaint tab — paint pane colours while a brightness choreography runs; Grace previews ease like the receiver; drop Nova tab ([b175a9f](https://github.com/constructive-io/wavegrid/commit/b175a9f1d879da899e6eb315005349498a87ca15))
- **ui:** iPad layout, canvas-rendered lights, audio drops + blend modes ([ec0cda8](https://github.com/constructive-io/wavegrid/commit/ec0cda85ad45f275a2dbb987ee78d9c9f7e4a438))
- **ui:** layout toggle — swap tool panel between bottom dock and right sidebar ([e2261a8](https://github.com/constructive-io/wavegrid/commit/e2261a8e6b57a77b92dad2aa5740919a18fde774))
- **ui:** login screen with .users file authentication ([f8c056a](https://github.com/constructive-io/wavegrid/commit/f8c056a4423cf47d94061f6f1a3c9e209aa733f4))
- **ui:** Looks gets its own tab (moved out of GracePaint) ([4cbfa8a](https://github.com/constructive-io/wavegrid/commit/4cbfa8a85168983454f6d984145aa4d115208af3))
- **ui:** Looks tab has sub-tabs (Looks now; Playlist to follow) ([ef3f30e](https://github.com/constructive-io/wavegrid/commit/ef3f30e6555b5dc160edbe8d999405b6c80216ad))
- **ui:** mobile-responsive layout — iPad-first with iPhone bottom sheet ([4f579be](https://github.com/constructive-io/wavegrid/commit/4f579be287ced6c6347e5e6c58b65a36e7a23b47))
- **ui:** Nova tab — ring-motion presets + ring laser-map assignment ([de76651](https://github.com/constructive-io/wavegrid/commit/de76651ef285e016b453d7e798538ac7592aab7b))
- **ui:** Pool tab — touch a field of light that drifts, spirals and dissolves ([625928f](https://github.com/constructive-io/wavegrid/commit/625928fb3f1eed54fccd246ed55292fe5a47eb2e))
- **ui:** slider readouts, audio loop/seek, motion path, drops handles, delete Symmetry ([8659cbb](https://github.com/constructive-io/wavegrid/commit/8659cbb895861fbb5a5f6e1caff437f7611c94bf))

### Reverts

- Revert "send beyond zones by name" ([1555a7f](https://github.com/constructive-io/wavegrid/commit/1555a7fe6c852b9168a02035eeb6856dc6705921))
- remove all dump/QuickJS code, restore pre-dump main ([46fa9dc](https://github.com/constructive-io/wavegrid/commit/46fa9dc322f5a5a445a076be318afbf219782b4b)), closes [#2](https://github.com/constructive-io/wavegrid/issues/2) [#9](https://github.com/constructive-io/wavegrid/issues/9) [#1](https://github.com/constructive-io/wavegrid/issues/1)

## [1.8.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/ui@1.8.0...@wavegrid/ui@1.8.1) (2026-12-05)

**Note:** Version bump only for package @wavegrid/ui

# [1.8.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/ui@1.7.0...@wavegrid/ui@1.8.0) (2026-12-05)

**Note:** Version bump only for package @wavegrid/ui

# [1.7.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/ui@1.6.2...@wavegrid/ui@1.7.0) (2026-12-05)

### Features

- **jetstream:** control MSP150 plugs in WaveGrid ([6e84697](https://github.com/constructive-io/wavegrid/commit/6e846973dfabf7781f2d90beb9c4bc994ef27353))

## [1.6.2](https://github.com/constructive-io/wavegrid/compare/@wavegrid/ui@1.6.1...@wavegrid/ui@1.6.2) (2026-12-05)

**Note:** Version bump only for package @wavegrid/ui

## [1.6.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/ui@1.6.0...@wavegrid/ui@1.6.1) (2026-12-05)

**Note:** Version bump only for package @wavegrid/ui

# [1.6.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/ui@1.5.0...@wavegrid/ui@1.6.0) (2026-12-05)

**Note:** Version bump only for package @wavegrid/ui

# [1.5.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/ui@1.4.0...@wavegrid/ui@1.5.0) (2026-12-05)

### Bug Fixes

- diff plugin parameter updates against brain state ([0e8b3c9](https://github.com/constructive-io/wavegrid/commit/0e8b3c9fdb067ad98fb05509340e7656d25e0833))
- limit plugin updates to explicitly changed params ([72169a5](https://github.com/constructive-io/wavegrid/commit/72169a5a8459596523f4e522de10193ef541a5c6))
- proxy plugin assets in UI development ([9497794](https://github.com/constructive-io/wavegrid/commit/94977943067bb1827c3267c69cdb08fcae90879d))
- reject reserved plugin parameter names ([b2e0bf1](https://github.com/constructive-io/wavegrid/commit/b2e0bf12b36d69551723f17bd2a3f8dd418ea439))

### Features

- register built-in UI tabs with layout visibility conditions ([b4fcf2c](https://github.com/constructive-io/wavegrid/commit/b4fcf2c0a23b6e6e5dee5e19570887f342425aa7))
- render project plugin tabs and declarative controls ([827a233](https://github.com/constructive-io/wavegrid/commit/827a2333f08a6feaa7a86ca9aae9b96d7e53e510))
- **shelly:** smart plug control with burst and wave sequences ([#189](https://github.com/constructive-io/wavegrid/issues/189)) ([0ba747a](https://github.com/constructive-io/wavegrid/commit/0ba747a7e646dbc4d281a85c15aa63229e680dc8))

# [1.4.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/ui@1.3.0...@wavegrid/ui@1.4.0) (2026-11-22)

### Bug Fixes

- **looks:** Save after Stop records the look as Solid, not the last animation ([5734ba7](https://github.com/constructive-io/wavegrid/commit/5734ba7f166acd84781cc64a8803cb6587e3e4ab))
- **looks:** Save/rename without window.prompt — Electron has none, so Save silently did nothing ([8518344](https://github.com/constructive-io/wavegrid/commit/85183449f16c6aa11bfcbaee5b5d4e0628b46272))
- **ui:** GracePaint — drop the Start button; any tap already takes over the window ([1627012](https://github.com/constructive-io/wavegrid/commit/1627012d070d17ef4c958c93b9a7e3a3ef8482f4))

### Features

- **audio:** Grace mode — music steers GracePaint colour only (slow hue/sat drift, gradient step on strong beats); brightness stays with the animation ([73a91dd](https://github.com/constructive-io/wavegrid/commit/73a91dde855f01a568115fe643a312cb132efcf5))
- **looks:** GracePaint Looks saved on the brain — Save / tap to recall / rename / delete strip, persisted in the project state dir, shared by every UI ([edd1f52](https://github.com/constructive-io/wavegrid/commit/edd1f523eef5b5c745031df857352db99c3d6c97))
- **pool:** Rotate — a constant slow turn of the whole pool under every mode ([6be5add](https://github.com/constructive-io/wavegrid/commit/6be5add65d9d7d7713ce45e67e27bfc15c8b1cb6))
- projector fixture kind, interleaved 12x2 layout, dormant projector control API ([871c274](https://github.com/constructive-io/wavegrid/commit/871c27409896dfcfbfb5aaf0595ad5cd2278f77d))
- **ui:** Audio tab hears the room — raw mic (no echo-cancel/noise-suppression/AGC), finer FFT, auto-levelling to the room; mic is the default source; Audio tab shown again ([2cededb](https://github.com/constructive-io/wavegrid/commit/2cededb46bfa354a0aef2361ef0cdf488e16b094))
- **ui:** Grace tab — 16 gradient palettes × 14 slow rotating looks; inner four of grace-28 read as centre ([3754878](https://github.com/constructive-io/wavegrid/commit/3754878ef96a4435d8e9003568b807fc1c25de97))
- **ui:** GracePaint animations read on the lasers — lit panes hold 80–100, dark panes go to 0, no all-dark moments ([42f03dc](https://github.com/constructive-io/wavegrid/commit/42f03dc507264312e623b6c4f5348ae8cfb33f42))
- **ui:** GracePaint colour controls in sub-tabs — Gradients (+ rotation), Ring Colours, Paint ([9e4e975](https://github.com/constructive-io/wavegrid/commit/9e4e975ab7d551570f5da1829603a44ff3768065))
- **ui:** GracePaint gradients and ring pairs take over the whole window (clear paint) ([08ab6df](https://github.com/constructive-io/wavegrid/commit/08ab6df17a0ca7b031d9152c522daa8336f3fdd4))
- **ui:** GracePaint polish — Still→Solid, breathers dip deep and move last, colour sub-tab icons, Preview toggle removed ([8f27802](https://github.com/constructive-io/wavegrid/commit/8f2780211832f8c1c90861b0d222262f290a260a))
- **ui:** GracePaint simplified — no Speed/Brightness, explicit Rotation speed; colour picks never restart the running animation; hide unused tabs; Unwind keeps the centre lit ([4a33287](https://github.com/constructive-io/wavegrid/commit/4a33287e76b703349ac7c92ba70b50fb2f302bf5))
- **ui:** GracePaint tab — paint pane colours while a brightness choreography runs; Grace previews ease like the receiver; drop Nova tab ([69b7d69](https://github.com/constructive-io/wavegrid/commit/69b7d690a993418b5d315194ee552e80a858424c))
- **ui:** Looks gets its own tab (moved out of GracePaint) ([68debce](https://github.com/constructive-io/wavegrid/commit/68debce0a4eadffee892dfabb2f1306fa496d657))
- **ui:** Looks tab has sub-tabs (Looks now; Playlist to follow) ([ece1f8b](https://github.com/constructive-io/wavegrid/commit/ece1f8b713e3ead77c888d7ca302688939f05199))

# [1.3.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/ui@1.2.0...@wavegrid/ui@1.3.0) (2026-09-17)

### Bug Fixes

- a UI that falls behind the state feed skips frames instead of freezing ([1601642](https://github.com/constructive-io/wavegrid/commit/1601642e43266b0ba26bcc53eb921f3e342edf56))
- **auth:** enforce session revocation on live sockets and add a sign-out button ([997b6ae](https://github.com/constructive-io/wavegrid/commit/997b6ae01a8b89117d4221a33c3ccbbbdb66f28a))
- **pool:** send the current at ~4 Hz, not every pool frame; UI keeps the last one ([7795425](https://github.com/constructive-io/wavegrid/commit/7795425a654bc3c797dcae2f48e6a10ac5f4e48b))
- **server:** isolate websocket fanout and resync clients ([0f15b7a](https://github.com/constructive-io/wavegrid/commit/0f15b7a39d678e679623ddeb3ca42dd2d86d85ce))
- **ui:** a slider gutter you can actually see, and no Debug tab in the show UI ([7079a18](https://github.com/constructive-io/wavegrid/commit/7079a18f17ba7453c589bced54737a8dc12469a7))
- **ui:** keep sync refetch outside state updates ([57f2e45](https://github.com/constructive-io/wavegrid/commit/57f2e45a5e6266bc15e5fd6b5b60292d597f4896))
- **ui:** login screen shows the product name ([755f4ba](https://github.com/constructive-io/wavegrid/commit/755f4baac02fd75ccec668587b82052c2facd7e5))
- **ui:** pool blackout stays black; markers land on Paint's orbs ([a722a01](https://github.com/constructive-io/wavegrid/commit/a722a017d9d22bded010366fbd5f01ce1957a852))
- **ui:** pool review fixes — undo orientation on touch, black out on tab leave, ring thinning, cheap source cull ([a44f0aa](https://github.com/constructive-io/wavegrid/commit/a44f0aa527f540620b34751e146e8ab482217ff1))
- **ui:** recover from a dead session instead of stranding the operator ([9d9a2d4](https://github.com/constructive-io/wavegrid/commit/9d9a2d48cd7b2faa05038b73fcc1f4f6467eae01))
- **ui:** the range gutter reads as a dark blue channel, not a grey bar ([05a359f](https://github.com/constructive-io/wavegrid/commit/05a359f74f468dd99f73766bcd8ca6e1ded57354))
- **ws:** tighten heartbeat and reconnect handling ([d944736](https://github.com/constructive-io/wavegrid/commit/d94473623abc0a38929a731015e3d05b2f5db2e2))

### Features

- **desktop,doctor:** scan-to-open QR, network diagnostics, scrollable tool panel ([a37d30b](https://github.com/constructive-io/wavegrid/commit/a37d30b69a2f139bba0659414b1a7d4e10ee272f))
- **desktop,ui:** sign the embedded artist UI in so a project switch doesn't ask for a password ([9397445](https://github.com/constructive-io/wavegrid/commit/939744535b092495953e377fff83dbac5b41749b))
- **desktop:** OSC debugging moves into Output, and looks stay in the show UI ([7b7188e](https://github.com/constructive-io/wavegrid/commit/7b7188ec9895808301b3422c4a4a85b7958750cc))
- full-screen embedded show UI, and speed+fade as the fixed master sliders ([dac9ecf](https://github.com/constructive-io/wavegrid/commit/dac9ecf3bae648d6472252a0a4018989985a2eb5))
- **pool:** Hold / Fade toggle — held strokes stay until Dissolve or Blackout ([cf86996](https://github.com/constructive-io/wavegrid/commit/cf86996cabb47a608ecb6e1597b4ab96c1e0ff76))
- **pool:** Hold works in Droplets — each ripple leaves its colour behind ([676cd46](https://github.com/constructive-io/wavegrid/commit/676cd46ab7b972916aef658bdc5581aa19cd4e4b))
- **pool:** reuse Paint's colour picker and add a beams-only preview toggle ([dc0601a](https://github.com/constructive-io/wavegrid/commit/dc0601a87e9bd77fd0008a39d43ce6fc65ee5e6d))
- **pool:** run the Pool field on the server; UI sends gestures and draws the shared field ([c4e2496](https://github.com/constructive-io/wavegrid/commit/c4e249628fcadbd9bf852f28746cec4de649a1c1))
- **pool:** the current — drags stir a slow persistent flow that carries the light ([b885847](https://github.com/constructive-io/wavegrid/commit/b8858474e4a2177a4782776c98a7450f6e97723b))
- sequences and playlists that know which rig they are for ([6c1d5a4](https://github.com/constructive-io/wavegrid/commit/6c1d5a4bc6d8066366261c1519cc9431fe781048))
- **ui,desktop:** explain a red connection dot + follow the project in use ([5848cf6](https://github.com/constructive-io/wavegrid/commit/5848cf6ca704e867380ae687614df014c94a87fe))
- **ui:** Pool tab — touch a field of light that drifts, spirals and dissolves ([187d7b1](https://github.com/constructive-io/wavegrid/commit/187d7b1a8dc83c0cba885c82fc1050c7d42638ee))

# [1.2.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/ui@1.1.0...@wavegrid/ui@1.2.0) (2026-08-09)

### Features

- **sync:** validate scopes server-side + make UI a sync consumer ([f87d214](https://github.com/constructive-io/Illuminate/commit/f87d2146b36451214cade69b95d1dba587fc2912))

# [1.1.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/ui@1.0.0...@wavegrid/ui@1.1.0) (2026-08-06)

### Bug Fixes

- **ui:** fixed 7x7 dot size for all layouts + store-authoritative JWT secret ([30d6120](https://github.com/constructive-io/Illuminate/commit/30d61206ed24bbaf055cc4e306114507b77c3dd1))

### Features

- **ui,server:** unified brain — Vite SPA served by the server + server/receiver commands ([3fb1f19](https://github.com/constructive-io/Illuminate/commit/3fb1f19843881e8fa6b18cf5f9687b61f3d454f2))
- **ui:** Nova tab — ring-motion presets + ring laser-map assignment ([499cee5](https://github.com/constructive-io/Illuminate/commit/499cee5e449c57954da57e8c231cdbae42832f81))

# [1.0.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/ui@0.4.1...@wavegrid/ui@1.0.0) (2026-08-05)

**Note:** Version bump only for package @wavegrid/ui

## [0.4.1](https://github.com/constructive-io/Illuminate/compare/@wavegrid/ui@0.4.0...@wavegrid/ui@0.4.1) (2026-08-05)

**Note:** Version bump only for package @wavegrid/ui

# [0.4.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/ui@0.3.0...@wavegrid/ui@0.4.0) (2026-08-05)

### Features

- **settings:** centralize projects, secrets, users & config in an appstash store ([c37f8c4](https://github.com/constructive-io/Illuminate/commit/c37f8c4ec076d7a25b7ebb320e1154350273f36c))

# [0.3.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/ui@0.2.0...@wavegrid/ui@0.3.0) (2026-08-05)

### Bug Fixes

- add missing test/lint scripts so all packages run in CI ([a519f93](https://github.com/constructive-io/Illuminate/commit/a519f93804818e367e59f95b76aac029a95874bd))
- add pride-ring tile to animation palette ([b022c37](https://github.com/constructive-io/Illuminate/commit/b022c373e3fda6ea88e83202ce6d9d52fb6b6350))
- always show brightness controls, move Motion tab before Debug ([bfac05c](https://github.com/constructive-io/Illuminate/commit/bfac05cf98b893f3031fda5224bc652d4914fb98))
- always show view-flip toggle button ([82fa0f2](https://github.com/constructive-io/Illuminate/commit/82fa0f2026a10fa2aa7623596ab111c1f93ad23a))
- canvas wrapper fills parent container instead of sizing to content ([4806097](https://github.com/constructive-io/Illuminate/commit/48060974a8c1450e24a981feed52ee5cec82ed3a))
- correct CSS rotation direction in view-flip counter-transform ([a5a401a](https://github.com/constructive-io/Illuminate/commit/a5a401a42f6809ef6b6cb41478f02f0c9bf1492e))
- destructure onShift in ToolContent params ([20025b2](https://github.com/constructive-io/Illuminate/commit/20025b2d74d2c0b1f5f2e6922e9cbd50e35a1788))
- fail closed when .users file is missing — reject with 503 instead of minting tokens ([37445c8](https://github.com/constructive-io/Illuminate/commit/37445c8f657e7be809e74ca310baed69bb75ec47))
- grid clear on switch, ctx.noise/xy/smoothstep, trans scene, rainbow anim, brightness ([a587b3d](https://github.com/constructive-io/Illuminate/commit/a587b3dac949a0fb1864bccb3823972ebf55b2cb))
- guard against negative radius in createRadialGradient ([c650e53](https://github.com/constructive-io/Illuminate/commit/c650e535d1f4c14df9406fc1be909e1efe07212b))
- lower speed minimum to 0.001x and apply speed to receiver patterns ([517ab81](https://github.com/constructive-io/Illuminate/commit/517ab81eef4c2c363e5a3c63e6ed2e19a07f10c8))
- make Fade slider 3x wider than Bright/Attack ([8dc8222](https://github.com/constructive-io/Illuminate/commit/8dc822277faadfe1b5b750b346de535bea67bdbf))
- make grid canvas responsive for iPhone and iPad viewports ([1b4919b](https://github.com/constructive-io/Illuminate/commit/1b4919b9355d801fe4c603b89534d80a3b498c03))
- make JWT permanent (no expiry) — login once, stay logged in forever ([450e509](https://github.com/constructive-io/Illuminate/commit/450e509feb9861303e0e4adbb1802cd2323a95d7))
- pattern engine handles mixed-format patterns, adds ctx.frame, NaN guards ([9fe860d](https://github.com/constructive-io/Illuminate/commit/9fe860d686d0061405291f5e12ae7ff1ae15b319))
- Pride tab patterns fail to evaluate on receiver and server polar() mismatch ([59be488](https://github.com/constructive-io/Illuminate/commit/59be488466d6bcc15197f85eaa5b591737ed118d))
- remove inline stop button from AnimationPalette (global stop is sufficient) ([4d7b6d6](https://github.com/constructive-io/Illuminate/commit/4d7b6d6e3410bd864627569e1cef703aff06eec4))
- remove pride-diagonal and pride-scroll, slow down pride-ring ([d428748](https://github.com/constructive-io/Illuminate/commit/d4287483727738ec7f84ccf0b717773b529dbceb))
- replace localStorage auth with server-signed JWT tokens ([1d57ec7](https://github.com/constructive-io/Illuminate/commit/1d57ec743cca403d54a4f2959ffa9ad511770a7e))
- require WG_JWT_SECRET env var — no auto-generated secret files ([893e829](https://github.com/constructive-io/Illuminate/commit/893e8296ec506e0ed22f939f491152a2297990c2))
- restore HSL-based orb rendering for vivid colors ([83d2612](https://github.com/constructive-io/Illuminate/commit/83d261209c3eb11edc3ce123b1957f754323fa2c))
- Ring animation uses polar rotation, sequences list full height ([c61e4e8](https://github.com/constructive-io/Illuminate/commit/c61e4e8fc3ba63926889ea07ec68178b3e30ffc4))
- sequences list uses responsive CSS grid (2 cols when wide, 1 when narrow) ([b18643d](https://github.com/constructive-io/Illuminate/commit/b18643d8edd49da8db882cc47be3fe9cbd489197))
- sequences tab uses full-height flexbox layout ([c477bf9](https://github.com/constructive-io/Illuminate/commit/c477bf9d53e798b10928eaa9df41df33b09c6575))
- **ui:** brightness tab snapshots colors once, only modulates brightness — no color changes ([e4cb5b0](https://github.com/constructive-io/Illuminate/commit/e4cb5b08ed17195c2e9d1b05d4d7a1a4a98f6fcb))
- **ui:** don't re-snapshot when switching between brightness modes ([8088ecf](https://github.com/constructive-io/Illuminate/commit/8088ecf66681c39bd059e5d648cc1956e5c085b8))
- **ui:** shrink phone grid 8% + remove auth middleware ([ba1f84e](https://github.com/constructive-io/Illuminate/commit/ba1f84e735687109c458c08d68f1f40ce24df4b0))
- use 3000-series ports for all processes ([b3ae920](https://github.com/constructive-io/Illuminate/commit/b3ae920b2ffdf914a3d518edf513c0f763546ee4))
- use logarithmic scale for animation speed slider (more granularity below 1x) ([8f25910](https://github.com/constructive-io/Illuminate/commit/8f25910e4ef994c46f30448df35b5c3f0e9bc652))
- use ResizeObserver for grid canvas so it always fits available space ([709a5b2](https://github.com/constructive-io/Illuminate/commit/709a5b225d7ac433cfc61d26f0541075857fa75b))
- use runtime env vars for site metadata (no rebuild per deployment) ([7c6dbfa](https://github.com/constructive-io/Illuminate/commit/7c6dbfa08049a83309ec8197c8ec1268d6340fef))
- vivid trans pink (sat 100), Solid Vibes gradients only, bump dim scenes ([423cd99](https://github.com/constructive-io/Illuminate/commit/423cd99df6861590ae6a92dba94d37b4f957e175))

### Features

- add 15 more USA animated patterns (total 27 animations) ([c48addd](https://github.com/constructive-io/Illuminate/commit/c48addda3220527d074a574172a63b7bcd83c157))
- add 30 new creative patterns to the Patterns tab ([97844ef](https://github.com/constructive-io/Illuminate/commit/97844efa4a34248ebfcef98498f297d309e558f8))
- add 40 more patterns with varied color palettes ([7bad5d6](https://github.com/constructive-io/Illuminate/commit/7bad5d66d52a41c64edaee50cb160f7ef06288aa))
- add 60 new patterns — 22 statics/solids + 38 animations ([a21c5d3](https://github.com/constructive-io/Illuminate/commit/a21c5d3ecf6b382821dbf375f82e16ad48f7bc06))
- add 7 new scenes (heart, sf, smiley, forest, fire, night, checker) and reorder tabs ([a0e391e](https://github.com/constructive-io/Illuminate/commit/a0e391e5f79fcc68fa5ce558a4c773a5556b6518))
- add animation speed slider and pride-ring animation ([616b3f0](https://github.com/constructive-io/Illuminate/commit/616b3f0dadeb2ccddfdbf0dfe6993043f88e4d85))
- add client-side view-flip toggle to counter-rotate grid display ([f42327f](https://github.com/constructive-io/Illuminate/commit/f42327fc163b82aef038ddd052235bc480ab8eaf))
- add global stop-animation button and group header controls ([ed38857](https://github.com/constructive-io/Illuminate/commit/ed388575dad9ae81730d02efe82e0efce2bd03db))
- add GRID=COLSxROWS shorthand parsing, simplify ecosystem config ([b5bbd54](https://github.com/constructive-io/Illuminate/commit/b5bbd54d2f9f863582ebc9d4cacd014906946e13))
- add lesbian flag patterns (3 static + 5 animated) to Pride tab ([2589869](https://github.com/constructive-io/Illuminate/commit/2589869cde4312b2f86c73716e36b42fc030a219))
- add local pattern preview + extend speed slider range ([9b38bc3](https://github.com/constructive-io/Illuminate/commit/9b38bc32c37cff30a66125f08b990b736dd825bc))
- add mirror controls (horizontal/vertical flip) ([816cf08](https://github.com/constructive-io/Illuminate/commit/816cf080900e3d543a96529319ecc069a8dfaa1d))
- add paint clear button and global rotation controls ([e16a118](https://github.com/constructive-io/Illuminate/commit/e16a118c953d110ae3bb9bc374bf9894fe37cafa))
- add preview toggle to Patterns tab ([51d3c45](https://github.com/constructive-io/Illuminate/commit/51d3c453f3221318a72af5430f2d8514c2f208e5))
- add Pride ROYGBIV animations (scroll, flow, diagonal, breathe, rotate) ([9df7a5f](https://github.com/constructive-io/Illuminate/commit/9df7a5fac5077aaf51cb28f3a6e5b779e0746147))
- add Pride tab (eval-based) and Patterns editor panel ([daea45a](https://github.com/constructive-io/Illuminate/commit/daea45a2fc5dda9f17642bd661a462da38dc2814)), closes [#5](https://github.com/constructive-io/Illuminate/issues/5) [#F5A9B8](https://github.com/constructive-io/Illuminate/issues/F5A9B8)
- add rainbow static variations and reorder Pride animations ([f3a13ef](https://github.com/constructive-io/Illuminate/commit/f3a13efff88b20c2d1ea15f9271cd588997dbc87))
- add realistic flag variations + more R/W/B animations, remove Motion tab ([0ec01e5](https://github.com/constructive-io/Illuminate/commit/0ec01e5b30c85a3ce1f6f47ca8329b9ca73d19e6))
- add reset-to-1x button on all speed sliders ([bd490f9](https://github.com/constructive-io/Illuminate/commit/bd490f9e5bf4ae3bf786bfca643b26370e5431c8))
- add ROYGBIV quick-pick color swatches to paint tab ([1f05076](https://github.com/constructive-io/Illuminate/commit/1f050761707ca5d924c95679dd370b01e294f5f9))
- add shift effect with radial dial UI (wrap mode) ([95e9137](https://github.com/constructive-io/Illuminate/commit/95e9137aab1936a5a0283d98446117d0c2f9402b))
- add Solid Vibes sequence, bump all scene brightness to 100% ([2891156](https://github.com/constructive-io/Illuminate/commit/2891156610e608619e158486f6e58ed9d8626323))
- add speed slider to Patterns tab, flag previews, more flags, remove smiley, fix white brightness ([5adc901](https://github.com/constructive-io/Illuminate/commit/5adc9014b6e1b22703a1672e2f23e0259a10da73))
- add static pride/trans patterns + auto-cancel playlist on new command ([4bc25a2](https://github.com/constructive-io/Illuminate/commit/4bc25a22081721643bedb22b2d1f5b44b6c54dc7))
- add Traefik reverse proxy with Let's Encrypt SSL ([2df6b42](https://github.com/constructive-io/Illuminate/commit/2df6b42e5429e413f1b0116053deddf5e7e90fe5))
- add USA flag patterns + pure red/white/blue animations (no pink) ([82d9db3](https://github.com/constructive-io/Illuminate/commit/82d9db3aa7443bc551d3adc19c4520fb45a5423c))
- add USA tab with 22 red/white/blue patterns for 250th anniversary ([613d910](https://github.com/constructive-io/Illuminate/commit/613d91080efd535980f82b5feac3e7f3351194c2))
- add Video tab — webcam-to-grid with blend modes ([ed2f0f7](https://github.com/constructive-io/Illuminate/commit/ed2f0f757bcbb7a7428bedbc1c03818538a6bd7a))
- combine animations and brightness into single Anim tab ([4a15144](https://github.com/constructive-io/Illuminate/commit/4a15144e4d8fb7cbe34569ef31efdea114526374))
- config-driven layouts (grids/rings/filled rings) + wavegrid CLI ([94313a9](https://github.com/constructive-io/Illuminate/commit/94313a9910431d1a1d584069f4c4354450059363))
- configurable site metadata per deployment (OG/SMS previews) ([3cf2db9](https://github.com/constructive-io/Illuminate/commit/3cf2db9d6adaf507db5f9f1b52f2fec08ee3cc19))
- default mini-grid preview to ON across all tabs ([8a0915b](https://github.com/constructive-io/Illuminate/commit/8a0915b6d828a6cf11f19816542e93f403c2c78d))
- default Video tab to Brightness blend mode with boosted brightness ([9c4f985](https://github.com/constructive-io/Illuminate/commit/9c4f9859a3b19253f946f20509b8bdccef12d6d9))
- default view-flip toggle to ON (user's perspective) ([b8ce0f3](https://github.com/constructive-io/Illuminate/commit/b8ce0f39dbad28acfb5252f453e6518727248b01))
- group patterns into Solids/Static/Animated sections + 10 bright patterns ([b7a6727](https://github.com/constructive-io/Illuminate/commit/b7a672762ddb2ab18167dbe389603563e5ae1f57))
- migrate React UI to QuickJS protocol ([c85644a](https://github.com/constructive-io/Illuminate/commit/c85644ab8e9efe218f6cbc66b56d6955fad3a9e2))
- multi-grid deployment — run 7×7 and 7×2 shows simultaneously ([3a8bf90](https://github.com/constructive-io/Illuminate/commit/3a8bf901b9d770297d419090072eabbad538b300))
- persist active tab in localStorage across refreshes ([9e2832f](https://github.com/constructive-io/Illuminate/commit/9e2832f53b6967f184a6097cf0b08ae363f9c212))
- playlist system + fix Pride/Patterns tabs + pride anims in Anim tab ([2177f00](https://github.com/constructive-io/Illuminate/commit/2177f00f782ab2698a1ec43ea5663ea8c01a6ad6))
- remove Flag Tight + Betsy Ross, add Flag Classic (3x3 blue canton) ([ba1d521](https://github.com/constructive-io/Illuminate/commit/ba1d52173cd4fc64ffb8c51bdc8d4ab9fb0fbac8))
- remove logout button, show fade slider on mobile always ([ccbef14](https://github.com/constructive-io/Illuminate/commit/ccbef1429ccde23c55a7b1b6e37b212e0ac8abea))
- rename simulator to server, fix broadcast, add mic input ([8813200](https://github.com/constructive-io/Illuminate/commit/8813200cd71dff69a915932d282a5952380213ea))
- reorder USA flags — Flag Classic [#1](https://github.com/constructive-io/Illuminate/issues/1), Flag V2 [#2](https://github.com/constructive-io/Illuminate/issues/2), remove Flag Wide ([32341e0](https://github.com/constructive-io/Illuminate/commit/32341e06018dbce513f91934bcbaa8cc0834fece))
- responsive ControlGrid layout for paint UI and all control tabs ([920a24f](https://github.com/constructive-io/Illuminate/commit/920a24f7dd7bcab37d97aba875db645da0930d7d))
- restore LP filter, add fade slider, bump pattern brightness ([5fd87d9](https://github.com/constructive-io/Illuminate/commit/5fd87d9af1e76f9b913b201691d640168ffae36a))
- sequences tab + server-side evalPattern preview + remove built-in HTML UI ([e43c89c](https://github.com/constructive-io/Illuminate/commit/e43c89cae84ddd022a8f609e2058d36e3b09feeb))
- server-side audio+animation compositing — audio layer blends on top of animations ([2065029](https://github.com/constructive-io/Illuminate/commit/20650291d8b0fb856f022cb70b7b118be80e09bf))
- speed slider on Pride tab, 100% brightness, trans scene, Pride & Trans sequence ([acbef76](https://github.com/constructive-io/Illuminate/commit/acbef76465ca730042a13610d2f4d3e7b4fc5881))
- state persistence, I ❤️ SF animation, clear fix, default to black ([db3635b](https://github.com/constructive-io/Illuminate/commit/db3635b2895ed9d9aa0d5d27a0f7972f4cb17385))
- sync slider state from server on UI refresh ([16ec7ff](https://github.com/constructive-io/Illuminate/commit/16ec7fffe84d8da0374ae814a776fcc982e77116))
- **ui:** Brightness tab — global overlay with breathe, ripple, wave, fire, shimmer modes ([169fdef](https://github.com/constructive-io/Illuminate/commit/169fdefa23bffaff299877408d61b412bc449ecc))
- **ui:** flag animations (spin/ripple/wave), dark purple toggle, Jordan flag ([698034c](https://github.com/constructive-io/Illuminate/commit/698034cb336ee4066f2a2b50518290a389e4fbef))
- **ui:** Flags tab — 20 country flags mapped to 7×7 grid patterns ([3dbc041](https://github.com/constructive-io/Illuminate/commit/3dbc0418c911da63f48b2c44bc77b44579ac3fc1))
- **ui:** login screen with .users file authentication ([edf1a1a](https://github.com/constructive-io/Illuminate/commit/edf1a1a67cc0009ccb365d7eaac543b9a40ad955))
- **ui:** mobile-responsive layout — iPad-first with iPhone bottom sheet ([b59af37](https://github.com/constructive-io/Illuminate/commit/b59af37f0e0fe75dd1b1a6a6f1bd12b40587393c))

### Reverts

- Revert "send beyond zones by name" ([bc84cb6](https://github.com/constructive-io/Illuminate/commit/bc84cb68b73c4b39daaccd791dbc894f1b4cb1b6))
- remove all dump/QuickJS code, restore pre-dump main ([318d263](https://github.com/constructive-io/Illuminate/commit/318d2635f787dd6df75a4288d2da6948964dccb3)), closes [#2](https://github.com/constructive-io/Illuminate/issues/2) [#9](https://github.com/constructive-io/Illuminate/issues/9) [#1](https://github.com/constructive-io/Illuminate/issues/1)

# 0.2.0 (2026-06-14)

### Features

- @wavegrid/ui — Next.js 15 + Tailwind v4 frontend with audio reactive mode ([e1f3cdb](https://github.com/constructive-io/Illuminate/commit/e1f3cdbecef1c91e98403fa97d509261a027634c))
- **ui:** all 9 creative tabs + global audio engine + remove Brush tab ([a676085](https://github.com/constructive-io/Illuminate/commit/a67608513c2bcace41f76a8c7f35a9ea571617a5))
- **ui:** iPad layout, canvas-rendered lights, audio drops + blend modes ([bb2334a](https://github.com/constructive-io/Illuminate/commit/bb2334a7c560f2393af0b44ec15d7da71c97d79f))
- **ui:** layout toggle — swap tool panel between bottom dock and right sidebar ([49cf25e](https://github.com/constructive-io/Illuminate/commit/49cf25eb99d31096ce59108520b626b957b8fa75))
- **ui:** slider readouts, audio loop/seek, motion path, drops handles, delete Symmetry ([65953ff](https://github.com/constructive-io/Illuminate/commit/65953ff3a1f678fe99a0b10881ed4ec1fe787a22))
