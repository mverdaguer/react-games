import { useState } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { userEvent } from "vitest/browser"
import { render } from "vitest-browser-react"

import { Leaderboard } from "@/components/Leaderboard"
import type { RecordedRun } from "@/games/shared/leaderboard"

const run: RecordedRun = {
  game: "snake",
  level: 4,
  seed: 1,
  score: 12,
  log: [[0, 0]],
  unranked: null,
}

const calls: string[] = []

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

beforeEach(() => {
  calls.length = 0
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function stub(handler: (request: Request) => Response | Promise<Response>) {
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    const url = request.url
    if (url.includes("/api/runs")) calls.push(url.includes("/continue") ? "continue" : "post")
    return Promise.resolve(handler(request))
  })
}

test("shows the top scores for the game", async () => {
  stub(() =>
    json({
      scores: [
        { id: 1, name: "Ada", score: 40, level: 9 },
        { id: 2, name: "Bea", score: 10, level: 2 },
      ],
    }),
  )
  const screen = await render(<Leaderboard game="snake" run={null} />)
  await expect.element(screen.getByText("1. Ada")).toBeVisible()
  await expect.element(screen.getByText("40 · Level 9")).toBeVisible()
  await expect.element(screen.getByText("2. Bea")).toBeVisible()
})

test("says the leaderboard is unavailable when the response is not JSON", async () => {
  vi.stubGlobal(
    "fetch",
    () => Promise.resolve(new Response("<html></html>", { headers: { "content-type": "text/html" } })),
  )
  const screen = await render(<Leaderboard game="snake" run={null} />)
  await expect.element(screen.getByText("Leaderboard unavailable")).toBeVisible()
})

test("keeps the initials to three letters", async () => {
  stub(() => json({ scores: [] }))
  const screen = await render(<Leaderboard game="snake" run={run} />)
  const initials = screen.getByRole("textbox", { name: "Initials" })
  await userEvent.fill(initials, "abcde")
  await expect.element(initials).toHaveValue("ABC")
})

test("asks for a name when the score would place", async () => {
  stub(() => json({ scores: [{ id: 1, name: "Ada", score: 4, level: 1 }] }))
  const screen = await render(<Leaderboard game="snake" run={run} />)
  await expect.element(screen.getByRole("dialog", { name: "Save your score" })).toBeVisible()
  await expect.element(screen.getByRole("textbox", { name: "Initials" })).toBeVisible()
})

test("closes the initials dialog and opens it again", async () => {
  stub(() => json({ scores: [] }))
  const screen = await render(<Leaderboard game="snake" run={run} />)
  await expect.element(screen.getByRole("textbox", { name: "Initials" })).toBeVisible()
  await screen.getByRole("button", { name: "Close" }).click()
  expect(screen.getByRole("textbox", { name: "Initials" }).elements()).toHaveLength(0)
  await screen.getByRole("button", { name: "Enter initials" }).click()
  await expect.element(screen.getByRole("textbox", { name: "Initials" })).toBeVisible()
})

test("does not ask when the board is full and the score only ties it", async () => {
  stub(() =>
    json({
      scores: Array.from({ length: 10 }, (_, index) => ({
        id: index + 1,
        name: "Ada",
        score: 100 - index,
        level: 1,
      })),
    }),
  )
  const screen = await render(<Leaderboard game="snake" run={{ ...run, score: 91 }} />)
  await expect.element(screen.getByText("1. Ada")).toBeVisible()
  expect(screen.getByRole("textbox", { name: "Initials" }).elements()).toHaveLength(0)
})

test("submits the run and keeps checking until it is saved", async () => {
  let continued = 0
  const posts: { method: string; url: string; body: unknown }[] = []
  stub(async (request) => {
    const url = new URL(request.url)
    if (request.method === "POST" && url.pathname === "/api/runs") {
      posts.push({ method: request.method, url: url.pathname, body: await request.json() })
      return json({ status: "running", id: "run-1" }, 202)
    }
    if (request.method === "POST" && url.pathname === "/api/runs/run-1/continue") {
      posts.push({ method: request.method, url: url.pathname, body: null })
      continued += 1
      if (continued === 1) return json({ status: "running", id: "run-1" })
      return json({ status: "saved", rank: 2, score: 12 }, 201)
    }
    return json({ scores: [] })
  })

  const screen = await render(<Leaderboard game="snake" run={run} />)
  await userEvent.fill(screen.getByRole("textbox", { name: "Initials" }), "Ada")
  await screen.getByRole("button", { name: "Submit" }).click()
  await expect.element(screen.getByText("Saved at rank 2.")).toBeVisible()
  expect(posts.map((post) => `${post.method} ${post.url}`)).toEqual([
    "POST /api/runs",
    "POST /api/runs/run-1/continue",
    "POST /api/runs/run-1/continue",
  ])
  expect(posts[0]?.body).toMatchObject({ game: "snake", name: "ADA", claimed: 12, log: [[0, 0]] })
  expect(calls.filter((call) => call === "continue")).toHaveLength(2)
})

test("shows the submitted name while the scores reload", async () => {
  let saving = false
  stub((request) => {
    const url = new URL(request.url)
    if (request.method === "POST" && url.pathname === "/api/runs") {
      saving = true
      return json({ status: "running", id: "run-1" }, 202)
    }
    if (request.method === "POST" && url.pathname === "/api/runs/run-1/continue") {
      return json({ status: "saved", rank: 1, score: 12 }, 201)
    }
    if (!saving) return json({ scores: [{ id: 2, name: "Bea", score: 4, level: 1 }] })
    return new Promise(() => {})
  })

  const screen = await render(<Leaderboard game="snake" run={run} />)
  await expect.element(screen.getByText("1. Bea")).toBeVisible()
  await userEvent.fill(screen.getByRole("textbox", { name: "Initials" }), "Ada")
  await screen.getByRole("button", { name: "Submit" }).click()
  await expect.element(screen.getByText("Saved at rank 1.")).toBeVisible()
  await expect.element(screen.getByText("1. ADA")).toBeVisible()
  await expect.element(screen.getByText("12 · Level 4")).toBeVisible()
  await expect.element(screen.getByText("2. Bea")).toBeVisible()
})

test("drops the tenth score while a full board reloads", async () => {
  let saving = false
  const scores = Array.from({ length: 10 }, (_, index) => ({
    id: index + 1,
    name: `R${index + 1}`,
    score: 100 - index,
    level: 1,
  }))
  stub((request) => {
    const url = new URL(request.url)
    if (request.method === "POST" && url.pathname === "/api/runs") {
      saving = true
      return json({ status: "running", id: "run-1" }, 202)
    }
    if (request.method === "POST" && url.pathname === "/api/runs/run-1/continue") {
      return json({ status: "saved", rank: 1, score: 200 }, 201)
    }
    if (!saving) return json({ scores })
    return new Promise(() => {})
  })

  const screen = await render(<Leaderboard game="snake" run={{ ...run, score: 200 }} />)
  await expect.element(screen.getByText("10. R10")).toBeVisible()
  await userEvent.fill(screen.getByRole("textbox", { name: "Initials" }), "Ada")
  await screen.getByRole("button", { name: "Submit" }).click()
  await expect.element(screen.getByText("1. ADA")).toBeVisible()
  await expect.element(screen.getByText("10. R9")).toBeVisible()
  expect(screen.getByRole("listitem").elements()).toHaveLength(10)
  expect(screen.getByText("11. R10").elements()).toHaveLength(0)
})

test("does not ask to save a run that loses to the score on screen", async () => {
  let saving = false
  const scores = Array.from({ length: 9 }, (_, index) => ({
    id: index + 1,
    name: `R${index + 1}`,
    score: 100 - index,
    level: 1,
  }))
  stub((request) => {
    const url = new URL(request.url)
    if (request.method === "POST" && url.pathname === "/api/runs") {
      saving = true
      return json({ status: "running", id: "run-1" }, 202)
    }
    if (request.method === "POST" && url.pathname === "/api/runs/run-1/continue") {
      return json({ status: "saved", rank: 1, score: 200 }, 201)
    }
    if (!saving) return json({ scores })
    return new Promise(() => {})
  })

  let nextRun = () => {}
  function Board() {
    const [current, setCurrent] = useState({ ...run, score: 200 })
    nextRun = () => setCurrent({ ...run, seed: 2, score: 1 })
    return <Leaderboard game="snake" run={current} />
  }

  const screen = await render(<Board />)
  await expect.element(screen.getByText("9. R9")).toBeVisible()
  await userEvent.fill(screen.getByRole("textbox", { name: "Initials" }), "Ada")
  await screen.getByRole("button", { name: "Submit" }).click()
  await expect.element(screen.getByText("1. ADA")).toBeVisible()
  await expect.element(screen.getByText("10. R9")).toBeVisible()
  nextRun()
  await expect.poll(() => screen.getByText("Saved at rank 1.").elements().length).toBe(0)
  expect(screen.getByRole("textbox", { name: "Initials" }).elements()).toHaveLength(0)
})

test("keeps both saved rows when a later refresh also fails", async () => {
  let saving = false
  let continued = 0
  stub((request) => {
    const url = new URL(request.url)
    if (request.method === "POST" && url.pathname === "/api/runs") {
      saving = true
      return json({ status: "running", id: "run-1" }, 202)
    }
    if (request.method === "POST" && url.pathname.endsWith("/continue")) {
      continued += 1
      const score = continued === 1 ? 12 : 30
      return json({ status: "saved", rank: 1, score }, 201)
    }
    if (!saving) return json({ scores: [{ id: 2, name: "Bea", score: 4, level: 1 }] })
    return new Response("<html></html>", { headers: { "content-type": "text/html" } })
  })

  let nextRun = () => {}
  function Board() {
    const [current, setCurrent] = useState(run)
    nextRun = () => setCurrent({ ...run, seed: 2, score: 30 })
    return <Leaderboard game="snake" run={current} />
  }

  const screen = await render(<Board />)
  await userEvent.fill(screen.getByRole("textbox", { name: "Initials" }), "Ada")
  await screen.getByRole("button", { name: "Submit" }).click()
  await expect.element(screen.getByText("1. ADA")).toBeVisible()
  await expect.element(screen.getByText("2. Bea")).toBeVisible()
  nextRun()
  await userEvent.fill(screen.getByRole("textbox", { name: "Initials" }), "Bob")
  await screen.getByRole("button", { name: "Submit" }).click()
  await expect.element(screen.getByText("1. BOB")).toBeVisible()
  await expect.element(screen.getByText("2. ADA")).toBeVisible()
  await expect.element(screen.getByText("3. Bea")).toBeVisible()
})

test("ignores scores that arrive after leaving the game", async () => {
  let releaseSnake: ((response: Response) => void) | undefined
  stub((request) => {
    const game = new URL(request.url).searchParams.get("game")
    if (game === "tetris") return json({ scores: [{ id: 1, name: "Bea", score: 4, level: 1 }] })
    return new Promise((resolve) => {
      releaseSnake = resolve
    })
  })

  function Board() {
    const [current, setCurrent] = useState<"snake" | "tetris">("snake")
    return (
      <>
        <button type="button" onClick={() => setCurrent("tetris")}>
          Switch game
        </button>
        <Leaderboard game={current} run={null} />
      </>
    )
  }

  const screen = await render(<Board />)
  await screen.getByRole("button", { name: "Switch game" }).click()
  await expect.element(screen.getByText("1. Bea")).toBeVisible()
  releaseSnake?.(json({ scores: [{ id: 2, name: "Ada", score: 9, level: 3 }] }))
  await new Promise((resolve) => setTimeout(resolve, 50))
  await expect.element(screen.getByText("1. Bea")).toBeVisible()
  expect(screen.getByText("Ada").elements()).toHaveLength(0)
})

test("keeps the loaded scores when a submission cannot be checked", async () => {
  stub((request) => {
    if (request.method === "POST") return json({ error: "body" }, 400)
    return json({ scores: [{ id: 1, name: "Ada", score: 4, level: 1 }] })
  })
  const screen = await render(<Leaderboard game="snake" run={run} />)
  await expect.element(screen.getByText("1. Ada")).toBeVisible()
  await userEvent.fill(screen.getByRole("textbox", { name: "Initials" }), "Ada")
  await screen.getByRole("button", { name: "Submit" }).click()
  await expect.element(screen.getByRole("alert")).toHaveTextContent(
    "The leaderboard could not be reached. Try again.",
  )
  await expect.element(screen.getByText("1. Ada")).toBeVisible()
  await expect.element(screen.getByRole("textbox", { name: "Initials" })).toBeVisible()
})

test("loads the scores again from the unavailable board", async () => {
  let recovered = false
  vi.stubGlobal("fetch", () => {
    if (!recovered) {
      return Promise.resolve(new Response("<html></html>", { headers: { "content-type": "text/html" } }))
    }
    return Promise.resolve(json({ scores: [{ id: 1, name: "Ada", score: 4, level: 1 }] }))
  })
  const screen = await render(<Leaderboard game="snake" run={run} />)
  await expect.element(screen.getByText("Leaderboard unavailable")).toBeVisible()
  expect(screen.getByRole("textbox", { name: "Initials" }).elements()).toHaveLength(0)
  recovered = true
  await screen.getByRole("button", { name: "Try again" }).click()
  await expect.element(screen.getByText("1. Ada")).toBeVisible()
  await expect.element(screen.getByRole("textbox", { name: "Initials" })).toBeVisible()
})

test("lets a newer run be submitted while an earlier check is still running", async () => {
  let release: ((response: Response) => void) | undefined
  stub((request) => {
    if (request.method === "POST") {
      return new Promise((resolve) => {
        release = resolve
      })
    }
    return json({ scores: [] })
  })

  let nextRun = () => {}
  function Board() {
    const [current, setCurrent] = useState(run)
    nextRun = () => setCurrent({ ...run, seed: 2, score: 30 })
    return <Leaderboard game="snake" run={current} />
  }

  const screen = await render(<Board />)
  await userEvent.fill(screen.getByRole("textbox", { name: "Initials" }), "Ada")
  await screen.getByRole("button", { name: "Submit" }).click()
  await expect.element(screen.getByRole("button", { name: "Checking score…" })).toBeVisible()
  nextRun()
  await expect.element(screen.getByRole("button", { name: "Submit" })).toBeEnabled()
  release?.(json({ status: "not-placed" }))
})

test("clears the format error when a letter is removed", async () => {
  stub(() => json({ scores: [] }))
  const screen = await render(<Leaderboard game="snake" run={run} />)
  const initials = screen.getByRole("textbox", { name: "Initials" })
  await userEvent.fill(initials, "AB")
  await screen.getByRole("button", { name: "Submit" }).click()
  await expect.element(screen.getByRole("alert")).toHaveTextContent("Use 3 letters.")
  await userEvent.fill(initials, "A")
  await expect.element(initials).toHaveValue("A")
  expect(screen.getByRole("alert").elements()).toHaveLength(0)
})

test("rejects a blocked name before sending it", async () => {
  stub(() => json({ scores: [] }))
  const screen = await render(<Leaderboard game="snake" run={run} />)
  await userEvent.fill(screen.getByRole("textbox", { name: "Initials" }), "ass")
  await screen.getByRole("button", { name: "Submit" }).click()
  await expect.element(screen.getByRole("alert")).toHaveTextContent("That name isn't allowed. Try another.")
  expect(calls).not.toContain("post")
})
