#!/usr/bin/env node
/* Take the landing page's pictures from the demo, so they always show the current viewer.

   Usage:
     node landing/screenshots.mjs <site>

   <site> is the folder .github/workflows/demo.yml publishes, with the demo at <site>/demo/index.html.
   The script opens the hero route and each card's route from landing/cards.json, in a light and a dark
   color scheme, presses the card's button when it names one, and writes <site>/img/<id>-light.jpg and
   <site>/img/<id>-dark.jpg. It stops with an error when a route does not open or a button is missing,
   so a picture never shows the wrong thing.

   Install Playwright first: npm install --no-save --no-package-lock playwright
   RP_BROWSER_CHANNEL and RP_BROWSER_ENGINE work as they do for the check runners. */
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "../tests/browser_engine.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const site = resolve(process.argv[2] || join(HERE, "..", "_site"));
const { hero, cards } = JSON.parse(await readFile(join(HERE, "cards.json"), "utf8"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json" };

const server = createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (path.endsWith("/")) path += "index.html";
  const file = normalize(join(site, path));
  if (!file.startsWith(site)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(ok => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}/demo/`;

const shots = [{ id: "hero", route: hero.route }, ...cards];
const CONTENT = [300, 39, 800, 500]; // the content area right of the sidebar and below the demo bar, 16 by 10
const browser = await launch();
let failed = 0;
try {
  await mkdir(join(site, "img"), { recursive: true });
  for (const scheme of ["light", "dark"]) {
    // Each picture gets a fresh page, so no popover or tab carries over from the one before.
    for (const shot of shots) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, colorScheme: scheme, reducedMotion: "reduce" });
      try {
        await page.goto(base + shot.route);
        await page.waitForFunction(() => typeof state !== "undefined" && state.route, null, { timeout: 15000 });
        await page.waitForLoadState("networkidle");
        if (shot.press) {
          await page.click(shot.press, { timeout: 5000 });
          await page.waitForTimeout(400);
        }
        await page.waitForTimeout(300);
        await page.mouse.move(0, 799); // keep a hover state out of the picture
        // A card keeps only part of the window, so its text stays readable at card size. The hero keeps all of it.
        const [x, y, width, height] = shot.id === "hero" ? [0, 0, 1280, 800] : shot.clip || CONTENT;
        await page.screenshot({ path: join(site, "img", `${shot.id}-${scheme}.jpg`), type: "jpeg", quality: 85, clip: { x, y, width, height } });
      } catch (e) {
        failed++;
        console.error(`FAIL: ${shot.id} (${scheme}) at ${shot.route}: ${e.message.split("\n")[0]}`);
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `screenshots: ${failed} failed` : `screenshots: ${shots.length * 2} written to ${join(site, "img")}`);
process.exit(failed ? 1 : 0);
