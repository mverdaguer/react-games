# Arcade

[![CI](https://github.com/mverdaguer/react-games/actions/workflows/ci.yml/badge.svg)](https://github.com/mverdaguer/react-games/actions/workflows/ci.yml)

A small single-page app for playing web games in the browser. A sidebar lists the games, and the one you pick opens in the main frame at its own URL.

Live demo: [games.mverdaguer.workers.dev](https://games.mverdaguer.workers.dev)

![Tour of the shelf, Tetris, and Pang](docs/screenshots/tour.gif)

![The arcade shelf](docs/screenshots/home-light.png#gh-light-mode-only)
![The arcade shelf](docs/screenshots/home-dark.png#gh-dark-mode-only)

## Games

| Game | URL | How to play |
| --- | --- | --- |
| Tic-Tac-Toe | `/games/tic-tac-toe` | Play the computer on Easy or Hard, or two players on one device. Line up three marks. The score carries across rounds. |
| Memory Match | `/games/memory` | Flip cards on a 4×4 board and find every pair. Moves and time are tracked. |
| Minesweeper | `/games/minesweeper` | Clear every safe square. Left click opens, right click flags. Beginner, Intermediate, and Expert. |
| Snake | `/games/snake` | Eat the food and grow. Walls wrap around. Arrow keys, swipes, or the keypad. The best score is kept for each level. |
| Tetris | `/games/tetris` | Clear lines on a 10×20 well. No hold, no hard drop, one next piece. Arrow keys, the D-pad, or touch. The best score is kept for each start level. |
| Pang | `/games/pang` | Pop the bouncing balls before they reach you. Eight boosts drop as they split. Clearing a stage starts the next one with one more ball. |
| Arkanoid | `/games/arkanoid` | Break the bricks with the Vaus as capsules fall and each cleared round comes back faster. |

`/` is the shelf of games. Any other address shows a not-found page.

<img alt="Pang in an arcade cabinet" src="docs/screenshots/pang-dark.png" width="32%">
<img alt="Arkanoid on a Game Boy Color" src="docs/screenshots/arkanoid-dark.png" width="32%">
<img alt="Tetris, paused, on a handheld-style device" src="docs/screenshots/tetris-dark.png" width="32%">
<img alt="Minesweeper after opening a region of the board" src="docs/screenshots/minesweeper-light.png" width="32%">
<img alt="Snake on a phone, with the on-screen keypad" src="docs/screenshots/snake-mobile-dark.png" width="32%">

## Highlights

- Seven games, written as plain TypeScript. There is no game-engine library.
- Each game has its own URL and loads only when you open it.
- Moving between the shelf and a game, or from one game to another, animates with the View Transition API.
- Three test layers: Node unit tests, component tests in a real browser, and Playwright against the production build.
- Sound is synthesized in the browser. The pages are static files on Cloudflare Workers. Snake, Tetris, Pang, and Arkanoid also post scores to a Worker backed by D1.

## Architecture

[`src/games/registry.ts`](src/games/registry.ts) is the list of games. The sidebar and the `games/:slug` route in [`src/App.tsx`](src/App.tsx) both read it, so adding a game is one entry plus a folder. Each entry is a `lazy()` import, and [`TransitionLink`](src/components/page-transition.tsx) starts that import when the link is hovered or focused.

The rules of a game live in `logic.ts`: pure functions, with a seeded random generator where the game needs one. Snake, Tetris, Pang, and Arkanoid run the loop, the keyboard, and saved scores from a hook. The smaller games keep that state in the component. Either way, the screen components only draw the current state.

Navigation uses React `<ViewTransition>`. A link tags the change as forward (shelf to a game), back (game to the shelf), or lateral (game to game), and [`GamePage`](src/pages/GamePage.tsx) fades the board in when its `Suspense` boundary finishes loading.

```mermaid
flowchart LR
  Registry["registry.ts"] --> Sidebar
  Registry --> Route["games/:slug route"]
  Route --> GamePage
  GamePage -->|"lazy import"| GameIndex["game index.tsx"]
  GameIndex --> Hook["useGame hook: loop, input, storage"]
  Hook --> Logic["logic.ts: pure rules, seeded RNG"]
  GameIndex --> View["Screen and Device components"]
```

## Design decisions

- **Rules stay pure and seeded.** `logic.ts` takes a state and returns the next one. Randomness comes from a seed, so a test can replay a game step by step in Node without a DOM.
- **Three test layers.** `src/**/*.test.ts` runs in Node. `src/**/*.test.tsx` runs in Vitest Browser Mode, in Chromium. `e2e/*.spec.ts` runs in Playwright against `pnpm build && pnpm preview`, the same files that get deployed.
- **The theme is painted before the first frame.** An inline script in [`index.html`](index.html) reads the saved theme and sets the document class before React loads, so the page does not flash the wrong colors. The Content Security Policy in [`public/_headers`](public/_headers) allows that script by its hash and nothing else inline.
- **Saved data uses versioned keys.** Scores and settings live under keys like `snake:best-scores:v1`. The theme provider still reads the old `arcade-theme` key and moves it to `arcade-theme:v1`.
- **No audio files.** Snake, Tetris, Pang, and Arkanoid build their sounds with the Web Audio API when you turn sound on.
- **Static hosting, with one Worker for scores.** [`wrangler.jsonc`](wrangler.jsonc) serves `dist` from Cloudflare Workers. A non-API GET that reaches the Worker is answered with `index.html`, so a request for `/games/snake` still receives the app shell. [`public/_headers`](public/_headers) adds the security headers. Deploys run from GitHub Actions after CI passes on main, and the deploy applies the D1 migrations first.
- **A score is the replay, not the number the browser sends.** Snake, Tetris, Pang, and Arkanoid record the seed and the inputs. The Worker runs the same `logic.ts` and stores the score that comes out, and only when that score matches the claim. A long game is replayed in chunks, a few thousand steps per request, so it stays inside the free plan's CPU limit. Each game keeps ten rows. A board with fewer than ten accepts any verified score. On a full board, a score is stored only when it beats the tenth. A tie with the tenth leaves the older score in place, and an equal score still places when it beats the tenth. Equal scores rank the older one first. This shows the moves were legal. It does not show that a person played them: a bot, or a browser slowed down on purpose, still produces a valid log. The daily request quota is shared by everyone who can reach the site. The D1 database id in [`wrangler.jsonc`](wrangler.jsonc) is a placeholder. Run `pnpm wrangler d1 create arcade`, then set the GitHub Actions secret `CLOUDFLARE_D1_DATABASE_ID` to the id it prints. The deploy job writes that id into the config before migrating and deploying. Local `pnpm dev:api` does not need it.

## Trade-offs and what's next

- End-to-end tests run in Chromium only.
- The best score on this device still lives in `localStorage`. It works when the leaderboard does not.
- Names are exactly 3 letters, stored in capitals. A shared word list blocks rude names in English, Spanish, and Catalan, including simple disguises such as accents, digit swaps, and stretched letters. It misses spellings and languages it does not know. To remove a row, copy the config and replace the placeholder `database_id` in that copy with the production id, then list and delete by id. `wrangler.production.jsonc` is gitignored.

  ```bash
  cp wrangler.jsonc wrangler.production.jsonc
  pnpm wrangler d1 execute arcade --config wrangler.production.jsonc --remote --command "SELECT id, game, name, score FROM scores"
  pnpm wrangler d1 execute arcade --config wrangler.production.jsonc --remote --command "DELETE FROM scores WHERE id = 42"
  ```

- Axe runs in the end-to-end tests, on every route, in light and dark. It checks contrast, names, and ARIA. It does not check that a game is playable by keyboard.

## Scripts

```bash
pnpm dev         # start the dev server
pnpm dev:api     # apply the local D1 migration, then start the Worker (needs a build in dist/; pnpm build first)
pnpm build       # typecheck and build for production
pnpm preview     # serve the production build
pnpm lint        # run oxlint
pnpm test        # run unit and component tests once
pnpm test:watch  # run unit and component tests in watch mode
pnpm test:e2e    # run Playwright against the production preview
pnpm screenshots # rebuild the README images
pnpm record      # record the README tour (separate from the tests)
pnpm bench       # time one replay chunk of Snake, Tetris, Pang, and Arkanoid
```

## Tests

`src/**/*.test.ts` runs in Node. `src/**/*.test.tsx` runs in Vitest Browser Mode. `e2e/*.spec.ts` runs in Playwright. `pnpm screenshots` and `pnpm record` are separate Playwright runs and do not run with the end-to-end tests.

Install Chromium once before the end-to-end tests or the screenshots:

```bash
pnpm exec playwright install chromium
```

## Stack

Vite, React, and TypeScript. Tailwind CSS for styling, shadcn/ui for the interface, and React Router for the per-game URLs. Light, dark, and system themes are saved in the browser.

## Adding a game

Games are registered in [`src/games/registry.ts`](src/games/registry.ts). The sidebar and the routes both read that list.

1. Add a component under `src/games/<slug>/index.tsx` and export it as the default. Wrap the board in `GameShell` so the title, description, and toolbar match the other games.
2. Add an entry to `games` with a slug, name, description, icon, tags, and a `lazy` import of that component.

The game is then available at `/games/<slug>`. Run `pnpm screenshots` afterwards so the shelf images stay current.

## Author

Built by Marc Verdaguer, a senior frontend engineer working in TypeScript, React, and Vue.

[GitHub](https://github.com/mverdaguer)
