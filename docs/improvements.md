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
| 1 | [Shelf line](#pr-1-shelf-line) | Small | The live site is what a reviewer opens first. No other PR depends on it. |
| 2 | [Keyboard on the production build](#pr-2-keyboard-on-the-production-build) | Small | Lands before the shared loop, so that refactor has a production-build check. |
| 3 | [Leaderboard list](#pr-3-leaderboard-list) | Medium | The only form and the only network call in the UI. Independent of the others. |
| 4 | [Shared game loop](#pr-4-shared-game-loop) | Large | After PR 2. Snake, Tetris, Pang, and Arkanoid keep their own actions. |
| 5 | [README clip](#pr-5-readme-clip) | Small | Last, so the shelf sentence is on screen. |

PR 1 regenerates `docs/screenshots/home-light.png`, `docs/screenshots/home-dark.png`, and `public/og.png`, because those shots include the shelf paragraph. The other PRs leave the screenshots alone.

---

## PR 1. Shelf line

**Problem.** The shelf says "A small shelf of games, ready to play." The sidebar footer is the version and a link to the repository root. The replay check, the code-split routes, and the tests are described in the README and nowhere on the page a reviewer opens.

Keep the heading. [`scripts/screenshots/readme.spec.ts`](../scripts/screenshots/readme.spec.ts) waits for it, and the page should still read as a shelf. Add one sentence under the existing paragraph in [`src/pages/Home.tsx`](../src/pages/Home.tsx): Snake, Tetris, Pang, and Arkanoid send the seed and the inputs, and the server stores a score only after replaying that log. Link the sentence to `https://github.com/mverdaguer/react-games#architecture`.

[`e2e/navigation.spec.ts`](../e2e/navigation.spec.ts) already checks that the game links are present. Extend the home test so the new sentence's link is visible. Then run `pnpm screenshots` and commit the three home images.

**Done when**

- [ ] The heading is unchanged. One new sentence names the replay check and links to the Architecture section.
- [ ] The home end-to-end test finds that link.
- [ ] `home-light.png`, `home-dark.png`, and `public/og.png` show the new sentence.

---

## PR 2. Keyboard on the production build

**Problem.** Snake's component test presses the arrows and reads the heading from the board label. Playwright never sends a key. [`e2e/leaderboard.spec.ts`](../e2e/leaderboard.spec.ts) starts Snake from the on-screen button and watches `data-head`, which moves on a tick with no input. The README already says axe does not check that a game is playable by keyboard.

Add one test in `e2e/`, against the production preview, for Snake:

1. Open `/games/snake`.
2. Focus the page body, so the key is not typed into a field. The initials dialog is closed on a fresh visit.
3. Press `ArrowUp`. From the ready state this starts the game and turns the snake. The default level is fine.
4. Wait until the board's accessible name matches `/heading up/`. The name is built in [`src/games/snake/Screen.tsx`](../src/games/snake/Screen.tsx).

That assertion fails if the key is ignored, and it passes only after the snake has turned. A tick alone leaves the heading at `right`.

Leave the component tests as they are. One game is enough: the same key path is what the shared loop will sit under.

**Done when**

- [ ] `pnpm test:e2e` sends `ArrowUp` to Snake on the production build and sees `heading up`.
- [ ] The test does not click Start or the keypad.

---

## PR 3. Leaderboard list

**Problem.** [`src/components/Leaderboard.tsx`](../src/components/Leaderboard.tsx) loads the list in `useEffect` with an ignore flag, then renders "Loading scores…". After a save it waits for a second `fetchScores` before the new row appears. This is the file a reviewer opens, because it is the only form.

The list suspends. Keep `fetchScores` returning `{ status: "unavailable" }` for a non-JSON response. `pnpm preview` and [`e2e/leaderboard.spec.ts`](../e2e/leaderboard.spec.ts) depend on that: the panel says "Leaderboard unavailable" and Snake still plays. A rejected request is a resolved value, so this does not need an error boundary.

- Hold the in-flight request as a promise keyed by game and a retry count. "Try again" replaces that promise.
- A child reads it with `use()`. While it is pending, a `<Suspense>` fallback inside `Leaderboard` shows the current "Loading scores…" line. The game page's own `Suspense` stays wrapped around the lazy game only.
- Add no `<ViewTransition>` around the list. The game is already inside one, and a second boundary would slide the board when the scores arrive.
- The component that has read the scores owns the list and `useOptimistic`. On `{ status: "saved", rank, score }`, insert the submitted name, level, and score at that rank before the follow-up GET resolves. When the GET succeeds, show the server rows. When it fails, keep the inserted row and the "Saved at rank N." notice.

[`src/components/Leaderboard.test.tsx`](../src/components/Leaderboard.test.tsx) already covers the list, the unavailable state, and a saved rank. Add one case: the follow-up GET stays pending, and the submitted name is visible with its rank.

**Done when**

- [ ] The first load and "Try again" show "Loading scores…" from a Suspense fallback.
- [ ] A non-JSON response still shows "Leaderboard unavailable", and the Snake end-to-end test passes.
- [ ] A component test sees the saved name while the follow-up GET has not returned.
- [ ] The game board does not play its enter animation when the scores arrive.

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
- [ ] The PR 2 end-to-end test still sees `heading up`.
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
