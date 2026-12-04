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
| 5 | [README clip](#pr-5-readme-clip) | Small | Last, so the shelf sentence is on screen. |

The remaining PRs leave the screenshots alone.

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
