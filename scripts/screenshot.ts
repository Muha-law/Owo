// Screenshots pages at phone and desktop widths using the installed Chrome.
// Usage: npx tsx scripts/screenshot.ts [baseUrl] [outDir] [--at=ISO] [--fill=0.5] [--search=text] [--click=Name] [--tag=x] [--only=390|1440] [paths...]
//   (server must be running)
//   e.g. npx tsx scripts/screenshot.ts http://localhost:3000 screenshots asset/apple asset/gold
//   --at pins the browser clock (e.g. a Saturday) to show the closed-market state at any hour.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
const at = args.find((a) => a.startsWith("--at="))?.slice(5);
const click = args.find((a) => a.startsWith("--click="))?.slice(8); // e.g. --click="Add money"
const fill = args.find((a) => a.startsWith("--fill="))?.slice(7); // types into the trade amount box first
const search = args.find((a) => a.startsWith("--search="))?.slice(9); // types into Explore's search box
const only = args.find((a) => a.startsWith("--only="))?.slice(7); // one viewport (the desktop and mobile trade UIs differ)
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6); // file-name suffix for several states of one page
const [baseUrl = "http://localhost:3000", outDir = "screenshots", ...paths] = args.filter((a) => !a.startsWith("--"));
// Leading slash optional: Git Bash on Windows rewrites "/asset/x" args into file paths.
const PAGES = (paths.length ? paths : ["explore"]).map((p) => `/${p.replace(/^\/+/, "")}`);
const VIEWPORTS = [
  { name: "390", width: 390, height: 844 },
  { name: "1440", width: 1440, height: 900 },
];

async function main() {
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const path of PAGES) {
      for (const vp of VIEWPORTS.filter((v) => !only || v.name === only)) {
        const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
        if (at) await page.clock.setFixedTime(new Date(at)); // Date only; timers still run
        const errors: string[] = [];
        page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
        await page.goto(`${baseUrl}${path}`, { waitUntil: "networkidle" });
        await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
        // Skeletons (.animate-pulse) gone means the data has arrived. Strings: tsx would inject helpers into functions.
        await page.waitForFunction("!document.querySelector('.animate-pulse')", null, { timeout: 45_000 });
        await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" }); // the dev-mode "N" badge
        if (search) {
          await page.getByRole("searchbox").first().fill(search);
        }
        await page.waitForTimeout(500); // let the chart canvas paint
        // Asset logos are lazy next/image images: wait (capped) until those on screen have loaded.
        await page.waitForFunction("[...document.images].every((i) => i.complete || i.getBoundingClientRect().top > innerHeight)", null, { timeout: 10_000 }).catch(() => {});
        if (fill) {
          await page.getByLabel("Amount in dollars").first().fill(fill);
          await page.waitForLoadState("networkidle"); // the quote for the typed amount
          await page.waitForTimeout(1500);
        }
        if (click) {
          await page.getByRole("button", { name: click }).first().click();
          await page.waitForLoadState("networkidle"); // e.g. the buy button builds an order first
          await page.waitForTimeout(800);
        }
        // Viewport shots, not fullPage: fullPage misplaces fixed and sticky elements (tab bar, sidebar).
        const slug = (path.replace(/^\//, "").replace(/\?.*$/, "").replace(/\//g, "-") || "home") + (tag ? `-${tag}` : "");
        for (const where of ["top", "bottom"] as const) {
          if (where === "bottom" && click) break; // a dialog is open: one shot is enough
          if (where === "bottom") {
            await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
            await page.waitForFunction("[...document.images].every((i) => i.complete || i.getBoundingClientRect().bottom < 0)", null, { timeout: 10_000 }).catch(() => {});
          }
          const file = `${outDir}/${slug}-${vp.name}-${where}${at ? "-at" : ""}.png`;
          await page.screenshot({ path: file });
          console.log(file);
        }
        console.log(`  console errors: ${errors.length ? errors.join(" | ") : "none"}`);
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
