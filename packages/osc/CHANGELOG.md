# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [1.5.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/osc@1.5.0...@wavegrid/osc@1.5.1) (2026-12-22)

**Note:** Version bump only for package @wavegrid/osc

# 1.5.0 (2026-12-22)

### Bug Fixes

- **osc:** calibrate ColorSlider to usable 28–218 range ([d38699b](https://github.com/constructive-io/wavegrid/commit/d38699b9eaebd37d14ee35977586d2613e170580))
- **osc:** drop Saturation (not working via OSC), use white zone for desaturated colors ([18a19b3](https://github.com/constructive-io/wavegrid/commit/18a19b3e977978cc4965554de482cb5ac44b7743))
- **osc:** explicit float typing + diff-only sending ([dba290e](https://github.com/constructive-io/wavegrid/commit/dba290eb9472b7fb5bce6cd88c2252c3c23162cf))
- **osc:** log unreachable OSC targets instead of crashing the receiver ([#178](https://github.com/constructive-io/wavegrid/issues/178)) ([89aa01e](https://github.com/constructive-io/wavegrid/commit/89aa01e0e1c6982caeaeda7c4ce096f4b626c76b))
- **osc:** use /beyond/zone/ addressing instead of /beyond/projector/ ([0e7dfba](https://github.com/constructive-io/wavegrid/commit/0e7dfba503353db7bf4d81e8a07fdd5375556a6a))
- **osc:** use ColorSlider/Saturation/Brightness for BEYOND livecontrol ([3973c38](https://github.com/constructive-io/wavegrid/commit/3973c38fa130da5dfcf14a3e76a4f7e41a98ff06))
- **receiver:** static import of @wavegrid/osc, break circular dep, clean error logging ([7f35811](https://github.com/constructive-io/wavegrid/commit/7f35811d3bbb1b4f72bbae59bb7864b2985f33a2))

### Features

- **cli:** wavegrid signals — send, probe and listen to OSC for debugging Pangolin ([f67695b](https://github.com/constructive-io/wavegrid/commit/f67695bae7d187454eb4fc1225807483d8fe6b3d))
- modularize laser system — new QuickJS pattern packages ([e5d2982](https://github.com/constructive-io/wavegrid/commit/e5d2982176ca37bd00b39af46d453101a3a77c75))
- **osc:** add 'rgb' color mode — separate alpha+R+G+B livecontrol messages ([74bdc3f](https://github.com/constructive-io/wavegrid/commit/74bdc3f4c01ac485d3c7ab3216cd802db32b6eb6))
- **osc:** add RGBA color mode as alternative to ColorSlider ([1459989](https://github.com/constructive-io/wavegrid/commit/14599893cc3240bca266204a023cbf21cc5d2f54))
- **osc:** DEBUG_OSC logging flag + default BEYOND port to 7001 ([f77dcba](https://github.com/constructive-io/wavegrid/commit/f77dcba2510debbbbd851001aaaa4201296425a9))
- probe the OSC target, default BEYOND to 8000, add an in-app OSC debugger ([74a13bc](https://github.com/constructive-io/wavegrid/commit/74a13bc66314513a70ac0bf314eb936845cb76f8))
- projector fixture kind, interleaved 12x2 layout, dormant projector control API ([f1e3c51](https://github.com/constructive-io/wavegrid/commit/f1e3c516e16bf75ce8ac0276eca4c066b1cb4535))
- rename simulator to server, fix broadcast, add mic input ([b222368](https://github.com/constructive-io/wavegrid/commit/b222368624a494d73ac64d0c1a648e43f34cff18))

### Reverts

- Revert "send beyond zones by name" ([1555a7f](https://github.com/constructive-io/wavegrid/commit/1555a7fe6c852b9168a02035eeb6856dc6705921))
- remove all dump/QuickJS code, restore pre-dump main ([46fa9dc](https://github.com/constructive-io/wavegrid/commit/46fa9dc322f5a5a445a076be318afbf219782b4b)), closes [#2](https://github.com/constructive-io/wavegrid/issues/2) [#9](https://github.com/constructive-io/wavegrid/issues/9) [#1](https://github.com/constructive-io/wavegrid/issues/1)

# [1.4.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/osc@1.3.1...@wavegrid/osc@1.4.0) (2026-12-05)

**Note:** Version bump only for package @wavegrid/osc

## [1.3.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/osc@1.3.0...@wavegrid/osc@1.3.1) (2026-12-05)

**Note:** Version bump only for package @wavegrid/osc

# [1.3.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/osc@1.2.1...@wavegrid/osc@1.3.0) (2026-12-05)

**Note:** Version bump only for package @wavegrid/osc

## [1.2.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/osc@1.2.0...@wavegrid/osc@1.2.1) (2026-12-05)

### Bug Fixes

- **osc:** log unreachable OSC targets instead of crashing the receiver ([#178](https://github.com/constructive-io/wavegrid/issues/178)) ([bdc1c1d](https://github.com/constructive-io/wavegrid/commit/bdc1c1d2e9d5dcda59af8b71eb0ca802076548fb))

# [1.2.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/osc@1.1.0...@wavegrid/osc@1.2.0) (2026-11-22)

### Features

- projector fixture kind, interleaved 12x2 layout, dormant projector control API ([871c274](https://github.com/constructive-io/wavegrid/commit/871c27409896dfcfbfb5aaf0595ad5cd2278f77d))

# [1.1.0](https://github.com/constructive-io/wavegrid/compare/@wavegrid/osc@1.0.1...@wavegrid/osc@1.1.0) (2026-09-17)

### Features

- **cli:** wavegrid signals — send, probe and listen to OSC for debugging Pangolin ([37079fe](https://github.com/constructive-io/wavegrid/commit/37079fe96d597bc4820ceef6c357849a30a18ca2))
- probe the OSC target, default BEYOND to 8000, add an in-app OSC debugger ([db95d9e](https://github.com/constructive-io/wavegrid/commit/db95d9e47aa68f1e70e88bec852f2fc870de2793))

## [1.0.1](https://github.com/constructive-io/wavegrid/compare/@wavegrid/osc@1.0.0...@wavegrid/osc@1.0.1) (2026-08-09)

**Note:** Version bump only for package @wavegrid/osc

# [1.0.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/osc@0.2.0...@wavegrid/osc@1.0.0) (2026-08-05)

**Note:** Version bump only for package @wavegrid/osc

# [0.2.0](https://github.com/constructive-io/Illuminate/compare/@wavegrid/osc@0.1.1...@wavegrid/osc@0.2.0) (2026-08-05)

### Bug Fixes

- **osc:** calibrate ColorSlider to usable 28–218 range ([da3804d](https://github.com/constructive-io/Illuminate/commit/da3804dc43e7152c7a633a2e8a779616abc1f4ec))
- **osc:** drop Saturation (not working via OSC), use white zone for desaturated colors ([280c902](https://github.com/constructive-io/Illuminate/commit/280c902f76d8d9f97213844d686410be12a315c7))
- **osc:** explicit float typing + diff-only sending ([bc302c7](https://github.com/constructive-io/Illuminate/commit/bc302c7235f1d4f7d6a8bcc3399bda6402329100))
- **osc:** use /beyond/zone/ addressing instead of /beyond/projector/ ([d0bdf22](https://github.com/constructive-io/Illuminate/commit/d0bdf226e86206a2752406820fb1165c64754a56))
- **osc:** use ColorSlider/Saturation/Brightness for BEYOND livecontrol ([aeac3fe](https://github.com/constructive-io/Illuminate/commit/aeac3fec7874dfd2631159b0c2161712aacc9998))
- **receiver:** static import of @wavegrid/osc, break circular dep, clean error logging ([50420a8](https://github.com/constructive-io/Illuminate/commit/50420a8a08cecc1741f596318cb495d3c37bbf0c))

### Features

- modularize laser system — new QuickJS pattern packages ([f49a983](https://github.com/constructive-io/Illuminate/commit/f49a9833e5063d4ca8885b975139810b36aa88a3))
- **osc:** add 'rgb' color mode — separate alpha+R+G+B livecontrol messages ([9418c9f](https://github.com/constructive-io/Illuminate/commit/9418c9f6a3117e8729b896185cad1444bc99fdb8))
- **osc:** add RGBA color mode as alternative to ColorSlider ([6ab1c6f](https://github.com/constructive-io/Illuminate/commit/6ab1c6f0a5596aa9956d24a204fa3758fecda15a))
- **osc:** DEBUG_OSC logging flag + default BEYOND port to 7001 ([76ea6c9](https://github.com/constructive-io/Illuminate/commit/76ea6c9aa79d40decad7dff9ba1e3379db8399a5))
- rename simulator to server, fix broadcast, add mic input ([8813200](https://github.com/constructive-io/Illuminate/commit/8813200cd71dff69a915932d282a5952380213ea))

### Reverts

- Revert "send beyond zones by name" ([bc84cb6](https://github.com/constructive-io/Illuminate/commit/bc84cb68b73c4b39daaccd791dbc894f1b4cb1b6))
- remove all dump/QuickJS code, restore pre-dump main ([318d263](https://github.com/constructive-io/Illuminate/commit/318d2635f787dd6df75a4288d2da6948964dccb3)), closes [#2](https://github.com/constructive-io/Illuminate/issues/2) [#9](https://github.com/constructive-io/Illuminate/issues/9) [#1](https://github.com/constructive-io/Illuminate/issues/1)

## 0.1.1 (2026-06-14)

**Note:** Version bump only for package @wavegrid/osc
