import { expect, test } from "@playwright/test"

test("arrow up starts snake and turns it", async ({ page }) => {
  await page.goto("/games/snake")
  const main = page.getByRole("main")
  await expect(
    main.getByRole("img", { name: /Snake board, score 0, heading right/ }),
  ).toBeVisible()

  // The listener is attached in an effect, after the board is painted.
  // A later ArrowUp is the same turn once the first one has landed.
  await expect(async () => {
    await page.locator("body").focus()
    await page.keyboard.press("ArrowUp")
    await expect(main.getByRole("img", { name: /heading up/ })).toBeVisible({ timeout: 1_000 })
  }).toPass()
})
