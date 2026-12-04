import { useEffect, useEffectEvent } from "react"

export function newSeed() {
  return Math.floor(Math.random() * 2 ** 32)
}

export function isFieldTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" ||
      target.isContentEditable)
  )
}

export function isActivationTarget(target: EventTarget | null) {
  return target instanceof HTMLElement && target.closest("button, a, [role=button]") !== null
}

export function useGameLoop({
  playing,
  interval,
  onTick,
  onAutoPause,
  onKeyDown,
  onKeyUp,
}: {
  playing: boolean
  interval: number
  onTick: () => void
  onAutoPause: () => void
  onKeyDown: (event: KeyboardEvent) => void
  onKeyUp?: (event: KeyboardEvent) => void
}) {
  const tick = useEffectEvent(onTick)
  const autoPause = useEffectEvent(onAutoPause)
  const keyDown = useEffectEvent(onKeyDown)
  const keyUp = useEffectEvent((event: KeyboardEvent) => {
    onKeyUp?.(event)
  })
  const listenKeyUp = onKeyUp !== undefined

  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(tick, interval)
    return () => window.clearInterval(id)
  }, [playing, interval])

  useEffect(() => {
    function onBlur() {
      autoPause()
    }
    function onVisibility() {
      if (document.hidden) autoPause()
    }
    window.addEventListener("blur", onBlur)
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      window.removeEventListener("blur", onBlur)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [])

  useEffect(() => {
    window.addEventListener("keydown", keyDown)
    if (!listenKeyUp) return () => window.removeEventListener("keydown", keyDown)
    window.addEventListener("keyup", keyUp)
    return () => {
      window.removeEventListener("keydown", keyDown)
      window.removeEventListener("keyup", keyUp)
    }
  }, [listenKeyUp])
}
