# Shared transcript playback

Recorded 2026-11-27. The `feat/b1-cue-player` worktree starts at `ui-vue-v0.6.6` (`9eb8882`) so the extraction preserves the version already used by `phenom-renwen`; the primary checkout's older Vue package is not a release source for this change.

## Ownership and artifact

`packages/vue/src/components/transcript/` owns `CuePlayer.vue`, `RateControl.vue`, and the framework-independent `cueTime.js`. The initial source is `phenom-renwen/src/components/transcript/` as inspected before extraction. It contains player behavior only, with no episode, book, speaker, transcript, or audio data.

The local artifact is `packages/vue/phenomcanvas-ui-vue-0.6.7-b1.0.tgz` (SHA-256 `0271934d8ad7b6aed0a34a9257482772160a31facef8bd6a12af426a3caf7057`). It is an unpublished prerelease, not a registry release or production deployment. Rebuild from this worktree with `cd packages/vue && npm pack`. The version identifies these bytes; do not replace an already consumed same-name artifact after later edits. Use another prerelease version.

Consumers copy the artifact into `vendor/`, install that exact file, and retain the package-lock integrity. `phenom-renwen` keeps `src/components/transcript/cueTime.js` and `CuePlayer.vue` as compatibility exports; all behavior is in the shared package. Do not add new local playback implementations.

## Contract

```js
import { CuePlayer } from '@phenomcanvas/ui-vue';
import { cueAnchor, formatClock } from '@phenomcanvas/ui-vue/transcript';
```

- `src`: audio URL, required. The component does not fetch transcript data.
- `cues`: ordered `{ id, anchor, start, end }` entries. Times are seconds, including fractions. The consumer owns data validation and source mapping.
- `scope`: selector for the transcript click container, default `main`.
- `duration`: optional known duration; loaded media metadata replaces it.
- `seekStep`: keyboard seek distance, default 5 seconds.
- `rateKey`: optional per-site storage key. Blocked storage is allowed.
- `respectCueEnd`: false by default, preserving Renwen's highlight through gaps. True clears the highlight at a cue's end and during following silence; use true for aligned language-learning material.
- `autoplayFromUrl`: false by default. A `?t=` link seeks silently. Renwen opts into true to retain its previous timed-link behavior; browsers may still refuse automatic playback.

Each cue's DOM element needs `id=anchor` and `data-cue`. A seek link uses `data-cue-link=anchor`. `data-no-seek`, buttons, other links, and selected text suppress text-click playback. A consumer must key the player by track/episode so changing tracks unmounts the prior media, removes global listeners, and clears state.

The component writes its measured height to `--cue-player-h`. Consumers reserve page bottom space with that variable. Shared `MobileRail` adds that height to its normal safe-area inset; its `bottomOffset` prop can override the offset for other consumers.

## Corrections included in the extraction

Shared links retain fractional onset instead of flooring to the preceding second. Browser storage is acquired within a try/catch. Malformed percent-encoded hashes cannot abort mounting. Mid-drag unmounting and pointer cancellation remove drag listeners. Unmounting pauses old media. Ended media synchronizes state and stops its animation frame.

The extraction does not establish transcript completeness or alignment accuracy. Those are data-source and track-level checks. No speaker identities are inferred by the player.

## Verification and maintenance

Run `node --test tests/transcript.test.mjs tests/vue-cue-player.test.mjs tests/vue-cue-ssr.test.mjs tests/vue-ssr.test.mjs tests/vue-mount.test.mjs`. Tests cover interval boundaries, legacy gap behavior, exact fractional links, storage failures, malformed hashes, silent deep links, SSR, and cleanup after an unfinished drag. The audio element is stubbed: tests never emit sound.

After changing a shared component, pack a new unique version, update every consuming site's vendor and lockfile, then run each site's tests and build. Do not update production consumers merely by changing an unpinned local dependency. Future changes to the cue contract need corresponding data validators in the consumers; an apparently successful build cannot validate audio/text synchronization.

Validation record: the 22 shared tests above pass under the existing pinned Node 22.23.4. Renwen passes its complete 82-test suite and isolated `verify:full` build (2010 HTML pages, 179 episode pages, 5108 output files). The browser check reused installed Chromium headless shell revision 1243 through a temporary launch override, since its Playwright default revision 1234 was absent; no assertions were changed and the override was removed. No commits, tags, pushes, production changes, or source-data changes were made.

## Flat mobile navigation, 0.6.7-b1.1

The site owner's 2026-11-27 correction replaces the floating pill navigation globally in `MobileRail` with a full-width solid paper strip. The strip uses a thin top rule and balanced icon-plus-label controls, at least 52 px high; it has no capsule, blur, or shadow. Drawers, Escape and focus return retain their behavior.

`MobileRail` measures its actual visible height into `--mobile-rail-h`, including a safe-area inset when no player occupies the bottom. It becomes zero on desktop and is removed on unmount. `ArticleLayout` reserves this height plus one rem on mobile. A consumer with a player only needs to reserve the player's height separately; adding both heights again would double-count the navigation. The shared player's follow-scroll uses the viewport space remaining above both bars, including short landscape windows.

The new artifact `packages/vue/phenomcanvas-ui-vue-0.6.7-b1.1.tgz` has SHA-256 `176f9be8959ccb87b3a827f89e963ebb3478364c4b7b371ad92a6aec6d44479f`. The old `.0` artifact remains immutable. Shared tests now cover 24 cases, including a navigation resize, drawer Escape/focus return, and listener/height cleanup.

The `.1` consumer check passes the full Renwen 82-test suite and isolated build again (2010 HTML pages, 179 episode pages, 5108 output files). The follow-scroll test also covers a 300 px landscape window with 100 px player plus 52 px navigation, verifying that the sentence clears both fixed strips.

## Measured top inset, 0.6.7-b1.2

`CuePlayer.topInset` accepts the measured bottom edge of a consumer sticky toolbar, in CSS pixels (default 0). Follow-scroll uses at least that inset while still reserving both bottom strips. The consumer measures its own toolbar rather than supplying a site-specific scroll patch. A regression test covers text at 102 px behind a 112 px toolbar in a 400 px viewport. The `.2` artifact SHA-256 is `90f8b2db319aec9c365dc1719e38582ad515c4f5db252e694f823d336d47327c`; earlier prerelease artifacts remain immutable.

The `.2` focused shared suite passes seven tests; Renwen passes its ten playback/time-helper tests and the full isolated build again (2010 HTML pages, 179 episode pages, 5108 output files). The complete 82-test suite passed for `.1`, and `.2` preserves Renwen’s default inset.

## Final local integration — 2026-11-27

Current consumer artifact: `0.6.7-b1.6`, SHA-256 `03c203fd00664a99f57a6d0229e831c008ffec4e3e694fd3b752d1d6d87ea66b`. MobileRail teleports compact icon actions into the existing SiteHeader row when available, otherwise uses a flat fallback. The shared header publishes `--site-header-visible-h` and `phenom-header-change`; dependent sticky rows use the same 200ms curve. Learning-only controls add single/continuous/repeat and next sentence. `cue.seekStart` / `cue.stopAt` accept measured acoustic pause cuts; no blanket offset. Non-learning consumers keep their prior speed presets and continuous behavior. Manual wheel/touch stops follow, including through a repeat loop.

Final verified artifact supersedes the intermediate prereleases: `0.6.7-b1.7`, SHA-256 `0d0c8109c28ade866a35c44c214529a29b191f12ab4d14b1f0beecbc54d26234`. Final verification: 25 shared tests, 10 Renwen cue/rate tests, and French live mobile learning/single/next/repeat/quiet-cut/sticky synchronization tests pass. Existing legacy 3× presets remain available outside learning mode.

Latest `0.6.7-b1.9` (`25707c0f1c8616f0c386b456fb883030f6d77c16c0a8a82faa0da21d3a5c5789`): optional clipBaseUrl serves bounded native-rate PCM intervals, tracks a logical sourceOffset and uses physical EOF for learning single/repeat playback. Source cuts remain acoustic; no global time shift. Header secondary slot collapses language controls as one unit. Return-to-playback is an icon-only fixed-width slot; visible mode label added. Full 25-test shared suite,12 API tests, mobile interaction tests and stream-only real audio-output comparisons pass.

## Release 0.6.7 — 2026-12-07

Tag `ui-vue-v0.6.7` on `feat/b1-cue-player`, not merged into main (same practice as 0.6.0–0.6.6). Package contents are byte-identical to `0.6.7-b1.11` except the `version` field. Artifact `packages/vue/phenomcanvas-ui-vue-0.6.7.tgz`, SHA-256 `1741b68ce17f792ca4a776b0a0e61acace19044a063c37f8ac9d223cfa99dde3`. `npm test`: 109 tests pass. First consumer: phenom-renwen, released with EP179.

## Release 0.7.3 — 2026-12-12

Base: `ui-vue-v0.7.2` (1496c0c on `ui-vue-0.7-search`). The CuePlayer in 0.7.2 is byte-identical to 0.6.7, so segment playback (`seekStart`/`stopAt`, `clipBaseUrl`, `sourceOffset`, physical EOF), the fixed return-icon slot and header density already reached the mainline through the 619982c merge. The two later commits from `feat/b1-cue-player` are cherry-picked unchanged:

| Commit on side branch | Content |
|---|---|
| 0ebc866 (0.6.7-fsi.1) | `wholeFile`: full recordings end at native EOF, repeat restarts from 0; `singleLabel` |
| 19e4843 (0.6.7-fsi.2) | Shadow mode: `SHADOW_GAP` (factor 1.5, 1.5–12 s) and `SHADOW_PLAY_COUNTS` in `cueTime.js`, plays per sentence, listen-first veil, gap drawn on the track in `--tone-rose-bg` / `--tone-rose-tx`; not offered with `wholeFile` |

Changes on top of the cherry-picks:

- The learning-mode selector is a Reka UI `Select` (trigger `role=combobox`, name 播放模式) in place of the native `<select>`. The menu opens upward (`side="top"`, `phenom-motion-pop`), the highlighted item uses `--tone-rose-bg`, the checked item `--tone-rose-tx`. The trigger stays within 4rem so the narrow-screen bar does not wrap further.
- The player root carries `data-mode`; `setMode(value)` is exposed. Tests pick a mode through `tests/helpers/cue-mode.mjs` (open trigger, choose `[role=option][data-value]`).
- AppearanceMenu: the compact rule targeted `.phenom-appearance-trigger`, a class the Reka trigger no longer has, so at enlarged root font size the compact button grew with rem (88px at 2×). The rule now targets `.phenom-appearance-button`; a test checks the selector against the rendered class.
