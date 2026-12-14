import { chromium, type Browser, type Page } from "playwright";
import { mkdirSync } from "fs";
import { dirname, resolve } from "path";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  return value && !value.startsWith("--") ? value : "true";
}

const url = arg("url") ?? "http://localhost:3000";
const out = resolve(process.cwd(), arg("out") ?? "screenshots/screenshot.png");
const width = Number(arg("width") ?? (arg("mobile") ? 390 : 1280));
const height = Number(arg("height") ?? (arg("mobile") ? 844 : 800));
const fullPage = arg("full-page") === "true";
const waitMs = Number(arg("wait") ?? 1000);
const password = arg("password") ?? process.env.SCREENSHOT_PASSWORD ?? "";

async function launchBrowser(): Promise<Browser> {
  const preferred = process.env.SCREENSHOT_BROWSER;
  const channels = preferred ? [preferred] : ["chrome", "msedge"];
  for (const channel of channels) {
    try {
      return await chromium.launch({ channel });
    } catch {
      // try next channel
    }
  }
  // Fall back to Playwright's bundled Chromium (requires `bunx playwright install chromium`)
  return chromium.launch();
}

async function loginIfNeeded(page: Page) {
  const input = page.locator(".login-input");
  try {
    await input.waitFor({ state: "visible", timeout: 1500 });
  } catch {
    return;
  }
  if (!password) {
    console.warn("Login screen detected. Pass --password <pw> or set SCREENSHOT_PASSWORD to capture past it.");
    return;
  }
  await input.fill(password);
  await page.locator(".login-button").click();
  await input.waitFor({ state: "hidden", timeout: 10000 }).catch(() => {});
}

const browser = await launchBrowser();
try {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: Number(arg("scale") ?? 1),
  });
  const page = await context.newPage();
  const response = await page.goto(url, { waitUntil: "networkidle" });
  if (response && !response.ok()) {
    console.warn(`Page responded with HTTP ${response.status()}`);
  }
  await loginIfNeeded(page);
  await page.waitForTimeout(waitMs);
  mkdirSync(dirname(out), { recursive: true });
  await page.screenshot({ path: out, fullPage });
  console.log(`Screenshot saved to ${out}`);
} finally {
  await browser.close();
}
