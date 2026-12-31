import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

test.afterEach(async ({ page }, info) => {
  if (info.status !== info.expectedStatus && !page.isClosed()) {
    await page.screenshot({
      path: info.outputPath("masked.png"),
      mask: [page.locator("input, textarea")],
    });
  }
});

test("company, retail, offline recovery and service", async ({ page, context }) => {
  const password = randomUUID();
  const owner = "o" + randomUUID().slice(0, 6);
  const staff = "s" + owner;
  const errors: string[] = [];
  let offline = false;
  const workspace = "/api/workspace";
  page.on("pageerror", e => errors.push(e.name));
  page.on("requestfailed", r => {
    if (r.url().includes("/api/") && !(offline && r.postDataJSON().type === "sale"))
      errors.push("API request failed");
  });
  const initial = page.waitForResponse(r => r.url().endsWith(workspace));
  await page.goto("/");
  expect((await initial).status()).toBe(401);
  page.on("response", r => {
    if (r.url().includes("/api/") && !r.ok()) errors.push("API " + r.status());
  });

  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const click = (name: string) => button(name).click();
  async function layout() {
    expect(errors).toEqual([]);
    await expect.poll(() => page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth
    )).toBeLessThanOrEqual(0);
  }
  async function navigate(name: string) {
    await click(name);
    await expect(page.locator("h1")).toHaveText(name);
    await layout();
  }
  async function submit(name: string, fields: Record<string,string> = {}) {
    const form = page.locator("form").filter({ has: button(name) });
    for (const [field, value] of Object.entries(fields))
      await form.locator('[name="' + field + '"]').fill(value);
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith(workspace), {timeout: 10000}),
      click(name),
    ]);
    expect(response.status()).toBe(201);
    await expect(button("Refresh")).toBeEnabled();
    await layout();
  }
  await click("Bahasa Inggeris");
  await click("Change theme");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
  await click("Malay");
  await expect(page.locator("h1")).toHaveText("Log masuk");
  await click("Bahasa Inggeris");
  await submit("Continue", { login: "platform", password: process.env.KX_ADMIN_PASSWORD! });
  await navigate("Companies");
  await submit("Register", { name: owner, login: owner, password });
  await expect(page.getByText(owner, {exact:true}).first()).toBeVisible();
  await click("Sign out");
  await submit("Continue", { login: owner, password });
  await navigate("Team");
  await submit("Create staff", {login:staff, password});
  await expect(button("Disable")).toBeVisible();

  await navigate("POS");
  await page.getByText("Create product", {exact:true}).click();
  await submit("Save product", {sku:"KIT", name:"Camera", price:"25", stock:"6"});
  await submit("Open shift", {opening:"0"});
  await click("Add");
  await submit("Record sale");
  await click("Receipt");
  await expect(page.locator(".receipt")).toContainText("Camera × 1");
  await expect(button("Print receipt")).toBeEnabled();
  await layout();
  await click("Back");
  await click("Add");
  offline = true;
  await context.setOffline(true);
  await click("Record sale");
  await expect(button("Sync")).toBeVisible();
  await expect(button("Receipt")).toHaveCount(1);
  await context.setOffline(false);
  offline = false;
  await submit("Sync");
  await expect(button("Sync")).toHaveCount(0);
  await expect(button("Receipt")).toHaveCount(2);
  await expect(page.getByText("KIT · RM 25.00 · 4", {exact:true})).toBeVisible();

  await navigate("Inventory");
  await submit("Save order", {supplier:"Vendor", cost:"10", qty:"2"});
  await page.getByText("Receive goods", {exact:true}).click();
  await submit("Receive into store", {qty:"2"});
  await expect(page.getByText("Received", {exact:true})).toBeVisible();
  await page.getByText("Counter stocktake", {exact:true}).click();
  await submit("Confirm count", {reason:"Recount", qty:"3"});
  await navigate("Guardian · 1");
  await submit("Close review", {result:"Verified count"});
  await expect(page.getByText(/Reviewed.*Verified count/)).toBeVisible();

  await navigate("Documents");
  await submit("Create quote", {name:"Customer", contact:"test@example.invalid", description:"Install", amount:"100"});
  await submit("Record payment", {amount:"25"});
  await submit("Convert to invoice");
  await expect(page.getByText("RM 75.00", {exact:true})).toBeVisible();
  await navigate("CRM");
  await submit("Generate link");
  const portal = page.getByLabel("Portal URL");
  await expect(portal).toBeVisible();
  await submit("Revoke link");
  await expect(portal).toHaveCount(0);
  await navigate("Service");
  await page.locator("select[name=technician]").selectOption(staff);
  await submit("Schedule", {day:"2027-02-01"});
  await submit("Start job");
  await submit("Complete job", {evidence:"Test work", warranty:"2028-02-01", cost:"5"});
  await expect(page.getByText("Completed", {exact:true})).toBeVisible();
  await click("Sign out");
  await expect(page.locator("h1")).toHaveText("Sign in");
  await layout();
});
