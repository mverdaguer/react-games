import { Suspense, use, useEffect, useOptimistic, useState, useTransition, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  BOARD_SIZE,
  checkName,
  levelLabel,
  qualifies,
  type GameId,
  type RecordedRun,
} from "@/games/shared/leaderboard"
import { fetchScores, submitRun, type BoardResult, type ScoreRow } from "@/lib/leaderboard-client"

const NAME_LENGTH = 3
const FORMAT_HINT = "Use 3 letters."

let nextSavedRowId = 0

function nextSavedId(): number {
  nextSavedRowId -= 1
  return nextSavedRowId
}

type ScoreRequest = {
  game: GameId
  retry: number
  promise: Promise<BoardResult>
}

type Notice = { key: string; text: string }

type SavedScore = {
  id: number
  key: string
  name: string
  level: number
  score: number
  rank: number
}

type BoardView = {
  board: BoardResult
  notice: Notice | null
}

function LoadingScores() {
  return <p className="text-sm text-muted-foreground">Loading scores…</p>
}

function insertSaved(scores: readonly ScoreRow[], saved: SavedScore): ScoreRow[] {
  if (scores.some((row) => row.id === saved.id)) return scores.slice(0, BOARD_SIZE)
  const at = Math.min(Math.max(saved.rank, 1), scores.length + 1) - 1
  const next = scores.slice()
  next.splice(at, 0, {
    id: saved.id,
    name: saved.name,
    score: saved.score,
    level: saved.level,
  })
  return next.slice(0, BOARD_SIZE)
}

function withSaved(current: BoardView, saved: SavedScore): BoardView {
  if (current.board.status !== "ok") return current
  return {
    board: { status: "ok", scores: insertSaved(current.board.scores, saved) },
    notice: { key: saved.key, text: `Saved at rank ${saved.rank}.` },
  }
}

export function Leaderboard({ game, run }: { game: GameId; run: RecordedRun | null }) {
  const [retry, setRetry] = useState(0)
  const [request, setRequest] = useState<ScoreRequest | null>(null)
  const current = request !== null && request.game === game && request.retry === retry ? request : null

  useEffect(() => {
    let active = true
    const promise = fetchScores(game).then((result) => {
      if (active) return result
      return new Promise<BoardResult>(() => {})
    })
    queueMicrotask(() => {
      if (active) setRequest({ game, retry, promise })
    })
    return () => {
      active = false
    }
  }, [game, retry])

  function retryScores() {
    setRetry((count) => count + 1)
  }

  return (
    <section className="flex w-full max-w-sm flex-col gap-3" aria-labelledby="top-scores-heading">
      <h2 id="top-scores-heading" className="font-heading text-base font-medium">
        Top scores
      </h2>
      <Suspense fallback={<LoadingScores />}>
        {current ? (
          <ScoreBoard
            key={`${current.game}:${current.retry}`}
            promise={current.promise}
            game={game}
            run={run}
            onRetry={retryScores}
          />
        ) : (
          <LoadingScores />
        )}
      </Suspense>
      {run?.unranked === "custom-speed" ? (
        <p className="text-sm">Scores from a custom fall speed are not submitted.</p>
      ) : null}
      {run?.unranked === "too-long" ? (
        <p className="text-sm">This game ran too long to verify, so it is not submitted.</p>
      ) : null}
    </section>
  )
}

function ScoreBoard({
  promise,
  game,
  run,
  onRetry,
}: {
  promise: Promise<BoardResult>
  game: GameId
  run: RecordedRun | null
  onRetry: () => void
}) {
  const loaded = use(promise)
  const [board, setBoard] = useState(loaded)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [view, addSaved] = useOptimistic({ board, notice }, withSaved)
  const [failure, setFailure] = useState<Notice | null>(null)
  const [pending, startTransition] = useTransition()
  const [submittingKey, setSubmittingKey] = useState<string | null>(null)
  const [dismissedKey, setDismissedKey] = useState<string | null>(null)
  const runKey = run ? `${run.seed}:${run.score}:${run.log.length}` : ""
  const shown = view.notice?.key === runKey ? view.notice.text : null
  const failed = failure?.key === runKey ? failure.text : null
  const places = Boolean(
    run &&
      run.unranked === null &&
      view.board.status === "ok" &&
      qualifies(run.score, view.board.scores),
  )
  const checking = pending && submittingKey === runKey
  const ask = Boolean(run && places && !shown)
  const dismissed = dismissedKey === runKey

  function submit(name: string) {
    if (!run) return
    const key = runKey
    const level = run.level
    const submittedRun = run
    setFailure(null)
    setSubmittingKey(key)
    startTransition(async () => {
      try {
        const submitted = await submitRun(submittedRun, name)
        if (submitted.status === "saved") {
          const saved = {
            id: nextSavedId(),
            key,
            name,
            level,
            score: submitted.score,
            rank: submitted.rank,
          }
          addSaved(saved)
          setNotice({ key, text: `Saved at rank ${submitted.rank}.` })
          const loadedScores = await fetchScores(game)
          if (loadedScores.status === "ok") setBoard(loadedScores)
          else {
            setBoard((current) =>
              current.status === "ok" ? { status: "ok", scores: insertSaved(current.scores, saved) } : current,
            )
          }
          return
        }
        if (submitted.status === "not-placed") {
          setNotice({ key, text: "That score didn't make the top ten." })
          return
        }
        if (submitted.status === "rejected") {
          setNotice({ key, text: "That score couldn't be verified." })
          return
        }
        setFailure({ key, text: "The leaderboard could not be reached. Try again." })
      } finally {
        setSubmittingKey((current) => (current === key ? null : current))
      }
    })
  }

  return (
    <>
      <ScoreList board={view.board} game={game} />
      {view.board.status === "unavailable" ? (
        <Button type="button" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
      {ask && run && !dismissed ? (
        <Dialog
          open
          onOpenChange={(next) => {
            if (!next && !checking) setDismissedKey(runKey)
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Save your score</DialogTitle>
              <DialogDescription>{run.score} points.</DialogDescription>
            </DialogHeader>
            <NameForm key={runKey} pending={checking} failure={failed} onSubmit={submit} />
          </DialogContent>
        </Dialog>
      ) : null}
      {ask && dismissed ? (
        <Button type="button" variant="outline" onClick={() => setDismissedKey(null)}>
          Enter initials
        </Button>
      ) : null}
      {shown ? <p className="text-sm">{shown}</p> : null}
    </>
  )
}

function NameForm({
  pending,
  failure,
  onSubmit,
}: {
  pending: boolean
  failure: string | null
  onSubmit: (name: string) => void
}) {
  const [draft, setDraft] = useState("")
  const [nameError, setNameError] = useState<string | null>(null)

  function onSubmitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = checkName(draft)
    if (!name.ok) {
      setNameError(name.reason === "rude" ? "That name isn't allowed. Try another." : FORMAT_HINT)
      return
    }
    setNameError(null)
    onSubmit(name.name)
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={onSubmitForm}>
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline gap-2">
          <label htmlFor="score-name" className="text-sm font-medium">
            Initials
          </label>
          <p id="score-name-hint" className="text-xs text-muted-foreground">
            {FORMAT_HINT}
          </p>
        </div>
        <Input
          id="score-name"
          value={draft}
          maxLength={NAME_LENGTH}
          autoFocus
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={nameError !== null}
          aria-describedby="score-name-hint"
          className="w-16 font-mono tracking-widest"
          onChange={(event) => {
            const next = [...event.target.value.toLocaleUpperCase()].slice(0, NAME_LENGTH).join("")
            setDraft(next)
            if (next.length < draft.length) setNameError(null)
          }}
        />
        {nameError ? (
          <p role="alert" className="text-sm text-destructive">
            {nameError}
          </p>
        ) : null}
        {failure ? (
          <p role="alert" className="text-sm text-destructive">
            {failure}
          </p>
        ) : null}
      </div>
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending ? "Checking score…" : "Submit"}
        </Button>
      </DialogFooter>
    </form>
  )
}

function ScoreList({ board, game }: { board: BoardResult; game: GameId }) {
  if (board.status === "unavailable") return <p className="text-sm">Leaderboard unavailable</p>
  if (board.scores.length === 0) return <p className="text-sm text-muted-foreground">No scores yet.</p>
  return (
    <ol className="flex flex-col gap-1 text-sm">
      {board.scores.map((row, index) => (
        <li key={row.id} className="flex items-baseline justify-between gap-3">
          <span>
            {index + 1}. {row.name}
          </span>
          <span className="tabular-nums text-muted-foreground">
            {row.score} · {levelLabel(game, row.level)}
          </span>
        </li>
      ))}
    </ol>
  )
}
