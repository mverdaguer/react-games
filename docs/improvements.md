# Improvement plan

A working reference for the showcase improvements. The current work is [Next PRs](#next-prs). Everything here is free.

An item is finished when these four pass with no warnings:

```bash
pnpm lint && pnpm build && pnpm test && pnpm test:e2e
```

## Next PRs

Each row is its own pull request.

| PR | Item | Size | Why this order |
| --- | --- | --- | --- |
| 4 | [Shared game loop](#pr-4-shared-game-loop) | Large | Snake, Tetris, Pang, and Arkanoid keep their own actions. The production keyboard check is already in [`e2e/keyboard.spec.ts`](../e2e/keyboard.spec.ts). |
| 5 | [README clip](#pr-5-readme-clip) | Small | Last, so the shelf sentence is on screen. |

The remaining PRs leave the screenshots alone.

---

## PR 4. Shared game loop

**Problem.** Snake, Tetris, Pang, and Arkanoid each own a hook that repeats the same machine: `newSeed`, `isFieldTarget`, `isActivationTarget`, a tick interval while `status === "playing"`, tick counting through `pastTickLimit`, and the `blur` plus `visibilitychange` pause. The rules and the actions differ, and they should stay in each game.

Add one hook under `src/games/shared/`, used by the four `use*Game` hooks. It takes the playing flag, the interval, `onTick`, `onAutoPause`, `onKeyDown`, and an optional `onKeyUp`. It subscribes to the window, clears the interval and the listeners on cleanup, and leaves the event interpretation to the caller. Move `isFieldTarget` and `isActivationTarget` next to it. Snake and Tetris keep `isPrimaryKey` if the two copies are not the same check.

What stays in the game hook:

- Actions. Snake keeps `steer`. Tetris keeps DAS, `holdStart`, `holdEnd`, `rotate`, `onDrag`, and `onScreenTap`. Pang and Arkanoid keep theirs.
- Settings, sound, and the best-score write.
- Tetris keeps `installedGravity`, the `tetris:gravity-ms` key, and `customSpeed`. A run with that key stays unranked.
- Tetris calls `releaseHolds` from its own `onAutoPause` before it pauses.

Start with Snake, then switch the other three in the same pull request. The existing `*.test.tsx` files pass without edits. A test that has to change is a behavior change, and it stops the extraction.

**Done when**

- [ ] The four hooks subscribe through the shared hook. Each game still decides what a key and a tick mean.
- [ ] `src/games/{snake,tetris,pang,arkanoid}/*.test.tsx` pass unedited.
- [ ] [`e2e/keyboard.spec.ts`](../e2e/keyboard.spec.ts) still sees `heading up`.
- [ ] A Tetris run with `tetris:gravity-ms` set is still not submitted.

---

## PR 5. README clip

**Problem.** Screenshots cannot show the View Transitions, which the README lists as a highlight.

Playwright records video for free. Use a separate config so it never runs with the tests:

1. Add `playwright.recording.config.ts`, modelled on [`playwright.screenshots.config.ts`](../playwright.screenshots.config.ts), with these differences:

   ```ts
   testDir: "./scripts/recording",
   outputDir: "test-results/recording",
   use: {
     baseURL: "http://localhost:4173",
     viewport: { width: 1280, height: 720 },
     colorScheme: "dark",
     video: { mode: "on", size: { width: 1280, height: 720 } },
   },
   ```

   **Leave out `reducedMotion: "reduce"`.** [`src/index.css`](../src/index.css) sets every view-transition animation to zero seconds under reduced motion, so the clip would show no transitions. For the same reason, do not reuse the `prepare()` helper from the screenshot spec as it is; it also emulates reduced motion.
2. Add the new config file to the `include` list in [`tsconfig.node.json`](../tsconfig.node.json). That list names each config file, so a new one is not typechecked until you add it.
3. Write `scripts/recording/tour.spec.ts`: open the shelf, click the Tetris card, start and move a few pieces, switch to Pang from the sidebar, go back to the shelf. Use `page.waitForTimeout` between steps to pace it. That is wrong in a test and right in a recording.
4. Add a script: `"record": "playwright test -c playwright.recording.config.ts"`.
5. The video is written as `.webm` under `test-results/recording/`, which is gitignored. Convert it to a GIF, which GitHub plays inline:

   ```bash
   ffmpeg -i video.webm -vf "fps=15,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse" docs/screenshots/tour.gif
   ```

   `ffmpeg` is free (`brew install ffmpeg`). Aim for 8 to 10 seconds and under about 3 MB.

Two things I have not tested: whether headless Chromium captures the transitions in the video, and how sharp Playwright's video is at this size. If the first recording shows hard cuts, run it headed with `--headed`.

An alternative that keeps the binary out of the repo: edit the README on github.com and drag an `.mp4` into the editor. GitHub hosts it and renders a player.

**Done when**

- [ ] The clip sits near the top of the README and shows a forward, a lateral, and a back transition.
