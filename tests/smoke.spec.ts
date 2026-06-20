import { test, expect } from "@playwright/test";

test("smoke test - loads login page and redirects", async ({ page }) => {
  // Go to root page
  const response = await page.goto("/");
  
  // Verify response is successful
  expect(response?.status()).toBeLessThan(500);

  // We should be redirected to /login
  await expect(page).toHaveURL(/\/login/);

  // Verify the page title/content is correct
  await expect(page.locator("h1")).toContainText("ckbk");
  
  // Verify login elements exist
  const emailInput = page.locator("input[type='email']");
  const passwordInput = page.locator("input[type='password']");
  const submitBtn = page.locator("button[type='submit']");
  
  await expect(emailInput).toBeVisible();
  await expect(passwordInput).toBeVisible();
  await expect(submitBtn).toBeVisible();
});
