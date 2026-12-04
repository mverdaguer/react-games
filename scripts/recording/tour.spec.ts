import { expect, test } from "@playwright/test"

test("shelf, tetris, pang, and back", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("arcade-theme:v1", "dark")
    localStorage.setItem("tetris:gravity-ms", "120")
  })

  await page.goto("/")
  const main = page.getByRole("main")
  const sidebar = page.locator('[data-sidebar="sidebar"]')
  const shelf = main.getByRole("heading", { name: "A small shelf of games, ready to play." })
  await expect(shelf).toBeVisible()
  await page.waitForTimeout(1400)

  const tetrisCard = main.getByRole("link", { name: /^Tetris/ })
  await tetrisCard.scrollIntoViewIfNeeded()
  await tetrisCard.hover()
  await page.waitForTimeout(700)

  await tetrisCard.click()
  await expect(main.getByRole("heading", { level: 1, name: "Tetris" })).toBeVisible()
  await page.waitForTimeout(400)

  await page.getByRole("button", { name: "Start" }).click()
  await page.waitForTimeout(250)
  await page.keyboard.press("ArrowLeft")
  await page.keyboard.press("ArrowUp")
  await page.keyboard.down("ArrowDown")
  await page.waitForTimeout(500)
  await page.keyboard.up("ArrowDown")
  await page.keyboard.press("ArrowRight")
  await page.keyboard.down("ArrowDown")
  await page.waitForTimeout(450)
  await page.keyboard.up("ArrowDown")
  await page.waitForTimeout(500)

  const pang = sidebar.getByRole("link", { name: "Pang" })
  await pang.hover()
  await page.waitForTimeout(350)
  await pang.click()
  await expect(main.getByRole("heading", { level: 1, name: "Pang" })).toBeVisible()
  await page.waitForTimeout(1200)

  await sidebar.getByRole("link", { name: /^Arcade/ }).click()
  await expect(shelf).toBeVisible()
  await page.waitForTimeout(1800)
})
