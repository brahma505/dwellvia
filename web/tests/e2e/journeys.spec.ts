// The MVP's critical journeys, end to end in a real browser against the local stack:
// J1 treasurer onboarding, F2/F3 owner payments (card, bank return), checks, F8 report, board-viewer limits.
// Mail is read from the local test inbox (Mailpit). Each run uses a fresh HOA and fresh .test addresses.
import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const MAILPIT = process.env.MAILPIT_URL!;
const admin = createClient(SUPABASE_URL, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

const run = randomUUID().slice(0, 6);
const TZ = "America/New_York";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const email = (who: string) => `${who}-${run}@example.test`;

// ---- local test inbox

async function latestMail(to: string, subjectPart = ""): Promise<{ text: string; html: string; subject: string }> {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}&limit=20`);
    const { messages } = (await res.json()) as { messages: { ID: string; Subject: string }[] };
    const hit = messages.find((m) => m.Subject.includes(subjectPart));
    if (hit) {
      const m = (await (await fetch(`${MAILPIT}/api/v1/message/${hit.ID}`)).json()) as { Text: string; HTML: string; Subject: string };
      return { text: m.Text, html: m.HTML, subject: m.Subject };
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no mail to ${to}${subjectPart ? ` about "${subjectPart}"` : ""}`);
}

function linkIn(mail: { text: string; html: string }, pattern: RegExp): string {
  const m = (mail.text + "\n" + mail.html).match(pattern);
  if (!m) throw new Error(`no link matching ${pattern} in:\n${mail.text}`);
  return m[0].replaceAll("&amp;", "&").replace("127.0.0.1", "localhost");
}

const BALANCE_LINK = /https?:\/\/(localhost|127\.0\.0\.1):3000\/b\/[A-Za-z0-9_-]+/;
const CONFIRM_LINK = /https?:\/\/(localhost|127\.0\.0\.1):3000\/auth\/confirm\?[^\s"<]+/;

/** Signs in through the real email flow: /login form → inbox → magic link. */
async function signInByEmail(page: Page, address: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(address);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByText("a sign-in link is on its way")).toBeVisible();
  await page.goto(linkIn(await latestMail(address), CONFIRM_LINK));
}

async function ownerPage(browser: Browser, ownerEmail: string, subjectPart: string): Promise<Page> {
  const link = linkIn(await latestMail(ownerEmail, subjectPart), BALANCE_LINK);
  const page = await (await browser.newContext()).newPage(); // owners have no account or session
  await page.goto(link);
  return page;
}

// ---- fixture: a fresh HOA whose treasurer has an account (as after the operator's invitation)

let hoaId = "";
const treasurer = email("treasurer");
const hoaName = `E2E Hollow ${run}`;
const roster = [
  "Lot,Owner,Email,Address,Balance",
  `1,Rosa Delgado,${email("lot1")},1 Test Ln,0.00`,
  `2,Marcus Webb,${email("lot2")},2 Test Ln,185.00`,
  `3,Priya Raman,${email("lot3")},3 Test Ln,0.00`,
  `4,Tom Fisk,${email("lot4")},4 Test Ln,370.00`,
  `5,Ana Ilic,${email("lot5")},5 Test Ln,-25.00`,
  `6,Jordan Kim,${email("lot6")},6 Test Ln,0.00`,
].join("\n");

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const { data: user, error } = await admin.auth.admin.createUser({ email: treasurer, email_confirm: true });
  if (error) throw error;
  const { data: hoa, error: hErr } = await admin.from("hoas").insert({ name: hoaName, state: "OR", timezone: TZ }).select("id").single();
  if (hErr) throw hErr;
  hoaId = hoa.id;
  const { error: mErr } = await admin.from("memberships").insert({ hoa_id: hoaId, user_id: user.user.id, role: "treasurer" });
  if (mErr) throw mErr;
});

test("J1: the treasurer signs in, imports the roster, approves balances, sets dues and the job sends notices", async ({ page }) => {
  await signInByEmail(page, treasurer);
  await expect(page).toHaveURL(new RegExp(`/hoa/${hoaId}$`)); // one HOA: straight to it
  await expect(page.getByRole("heading", { name: hoaName })).toBeVisible();

  await page.getByRole("link", { name: "Import", exact: true }).click();
  await page.getByLabel("Roster file").setInputFiles({ name: "roster.csv", mimeType: "text/csv", buffer: Buffer.from(roster) });
  await page.getByRole("button", { name: "Check the file" }).click();
  await expect(page.getByText("6 homes ready to import")).toBeVisible();
  await page.getByRole("button", { name: "Import 6 homes" }).click();

  await expect(page.getByRole("heading", { name: "Approve the opening balances" })).toBeVisible();
  await expect(page.getByRole("row", { name: /Total/ })).toContainText("$530.00");
  await page.getByRole("button", { name: "Approve opening balances" }).click();
  await expect(page.getByText("Tick the box to confirm")).toBeVisible(); // can't approve without confirming
  await page.getByText("These match my records").click();
  await page.getByRole("button", { name: "Approve opening balances" }).click();

  await expect(page.getByRole("heading", { name: "Dues schedule" })).toBeVisible();
  await page.getByLabel("Dues per home").fill("185.00");
  await page.getByText("Quarterly", { exact: true }).click();
  await page.getByLabel("First due date").fill(today);
  await page.getByRole("button", { name: "Save dues schedule" }).click();
  await expect(page.getByText("Dues schedule saved.")).toBeVisible();

  await page.getByRole("link", { name: "Overview" }).first().click();
  await page.getByRole("button", { name: "Run today's dues job now" }).click();
  await expect(page.getByText("Done: 6 charges posted, 6 notices sent, 0 late fees.")).toBeVisible();
  await page.getByRole("button", { name: "Run today's dues job now" }).click(); // running again charges nothing
  await expect(page.getByText("Done: 0 charges posted, 0 notices sent, 0 late fees.")).toBeVisible();

  const notice = await latestMail(email("lot2"), "for Lot 2");
  expect(notice.text).toContain("You owe $370.00 in total.");
});

test("F2: an owner pays by card from the emailed link, with no account", async ({ browser }) => {
  const owner = await ownerPage(browser, email("lot2"), "for Lot 2");
  await expect(owner).toHaveURL(/\/b$/); // token moved out of the URL
  await expect(owner.locator(".dv-plate__amount")).toHaveText("$370.00");
  await expect(owner.getByText("Marcus Webb")).toHaveCount(0); // no name on the owner page
  await owner.getByRole("button", { name: "Pay $370.00" }).click();
  await expect(owner).toHaveURL(/\/b\/test-checkout$/);
  await owner.getByRole("button", { name: "Pay by card (succeeds now)" }).click();
  await expect(owner.getByText("Thank you. Your payment went through.")).toBeVisible();
  await expect(owner.getByText("You're all paid up.")).toBeVisible();
});

test("ACH-1: a bank payment clears later, and a returned one puts the balance back and tells everyone", async ({ browser }) => {
  const owner = await ownerPage(browser, email("lot4"), "for Lot 4");
  await expect(owner.locator(".dv-plate__amount")).toHaveText("$555.00");
  await owner.getByRole("button", { name: "Pay $555.00" }).click();
  await owner.getByRole("button", { name: "Pay from bank account (clears later)" }).click();
  await expect(owner.getByText("Payment in progress")).toBeVisible();
  await expect(owner.getByText("Nothing more to pay right now")).toBeVisible();
  await expect(owner.getByRole("button", { name: /^Pay / })).toHaveCount(0); // can't pay twice while it clears

  await owner.getByRole("button", { name: "Bank returns it" }).click();
  // Nothing is clearing any more, so the page goes back to what is owed (the test-mode panel goes with it).
  await expect(owner.getByText("Payment in progress")).toHaveCount(0);
  await owner.reload();
  await expect(owner.locator(".dv-plate__amount")).toHaveText("$555.00");
  await expect(owner.getByRole("button", { name: "Pay $555.00" })).toBeVisible();

  await latestMail(email("lot4"), "your payment was returned");
  await latestMail(treasurer, "a payment for Lot 4 was returned");
});

test("F3 + F8: the treasurer records a check, confirms the deposit and reads the monthly report", async ({ page }) => {
  await signInByEmail(page, treasurer);
  await page.goto(`/hoa/${hoaId}/homes`);
  await expect(page.getByRole("row", { name: /Marcus Webb/ })).toContainText("Paid");
  await expect(page.getByRole("row", { name: /Ana Ilic/ })).toContainText("$160.00"); // 185 dues − 25 credit

  await page.getByLabel("Home", { exact: true }).selectOption({ label: "Lot 6, Jordan Kim" });
  await page.getByLabel("Amount", { exact: true }).fill("185");
  await page.getByLabel("Check number (optional)").fill("1042");
  await page.getByRole("button", { name: "Record check" }).click();
  await expect(page.getByText("Check recorded.")).toBeVisible();

  await page.getByRole("link", { name: "Reports" }).first().click();
  await expect(page.getByRole("heading", { name: /report$/ })).toBeVisible();
  await expect(page.locator("section", { hasText: "Returned payments" })).toContainText("Lot 4");
  // The returned payment is an open problem, so the books must not claim to reconcile.
  await expect(page.getByText("The books reconcile")).toHaveCount(0);
  await expect(page.getByText("$555.00 payment returned or failed")).toBeVisible();

  await page.getByText("Lot 6: $185.00").click();
  await page.getByRole("button", { name: "Confirm ticked deposits" }).click();
  // Nothing is left to confirm, so the form goes away and the totals show it.
  await expect(page.getByRole("button", { name: "Confirm ticked deposits" })).toHaveCount(0);
  await expect(page.locator(".dv-dl div", { hasText: "Waiting for confirmation" })).toContainText("$0.00");

  const csv = await page.request.get(`/api/hoas/${hoaId}/export.csv`);
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
});

test("board members read the report but can't change anything, and other HOAs stay hidden", async ({ page, browser }) => {
  const viewer = email("board");
  await signInByEmail(page, treasurer);
  await page.goto(`/hoa/${hoaId}/members`);
  await page.getByLabel("Email", { exact: true }).fill(viewer);
  await page.getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByText(`Invitation sent to ${viewer}.`)).toBeVisible();

  const board = await (await browser.newContext()).newPage();
  await board.goto(linkIn(await latestMail(viewer, "invited"), CONFIRM_LINK));
  await board.getByRole("button", { name: "Accept invitation" }).click();
  await expect(board).toHaveURL(new RegExp(`/hoa/${hoaId}$`));

  await board.goto(`/hoa/${hoaId}/report`);
  await expect(board.getByRole("heading", { name: /report$/ })).toBeVisible();
  await expect(board.getByRole("button", { name: "Confirm ticked deposits" })).toHaveCount(0);
  await board.goto(`/hoa/${hoaId}/homes`);
  await expect(board.getByRole("button", { name: "Record check" })).toHaveCount(0);
  expect((await board.goto(`/hoa/${hoaId}/members`))?.status()).toBe(404);
  expect((await board.request.get(`/api/hoas/${hoaId}/export.csv`)).status()).toBe(404);

  const { data: otherHoa } = await admin.from("hoas").select("id").eq("name", "Cedar Hollow HOA").maybeSingle();
  if (otherHoa) expect((await board.goto(`/hoa/${otherHoa.id}`))?.status()).toBe(404);
});
