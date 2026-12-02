// Screenshots /explore at phone and desktop widths using the installed Chrome.
// Usage: npx tsx scripts/screenshot.ts [baseUrl] [outDir]   (server must be running)
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const [baseUrl = "http://localhost:3000", outDir = "screenshots"] = process.argv.slice(2);
const VIEWPORTS = [
  { name: "explore-390", width: 390, height: 844 },
  { name: "explore-1440", width: 1440, height: 900 },
];

async function main() {
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const vp of VIEWPORTS) {
      const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
      const errors: string[] = [];
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      await page.goto(`${baseUrl}/explore`);
      await page.locator('section[aria-label="Assets"][aria-busy="false"]').waitFor();
      // Viewport shots, not fullPage: fullPage misplaces fixed and sticky elements (tab bar, sidebar).
      for (const at of ["top", "bottom"] as const) {
        if (at === "bottom") await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        const file = `${outDir}/${vp.name}-${at}.png`;
        await page.screenshot({ path: file });
        console.log(file);
      }
      console.log(`  console errors: ${errors.length ? errors.join(" | ") : "none"}`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
