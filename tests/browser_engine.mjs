/* Chooses the browser engine for every check runner.

   RP_BROWSER_ENGINE picks chromium (the default), firefox or webkit. Install the engine first, for example
   npx playwright install firefox webkit. RP_BROWSER_CHANNEL (for example msedge or chrome) picks an installed
   browser, and it applies only to chromium. */
import * as playwright from "playwright";

export const engine = (process.env.RP_BROWSER_ENGINE || "chromium").toLowerCase();
const ENGINES = ["chromium", "firefox", "webkit"];
if (!ENGINES.includes(engine)) {
  console.error(`RP_BROWSER_ENGINE must be one of ${ENGINES.join(", ")}, not "${engine}"`);
  process.exit(2);
}
const channel = process.env.RP_BROWSER_CHANNEL || undefined;
if (channel && engine !== "chromium") {
  console.error(`RP_BROWSER_CHANNEL applies only to chromium, but RP_BROWSER_ENGINE is ${engine}`);
  process.exit(2);
}

export function launch(options = {}) {
  return playwright[engine].launch({ ...options, channel });
}
