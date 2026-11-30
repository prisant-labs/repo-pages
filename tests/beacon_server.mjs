/* A local server that stands in for another host. The browser and render checks point their hostile diagram fixtures
   at it and count what arrives. Playwright's routing sees a request from the diagram frame only when the frame shares
   the page's process; Edge runs the frame in its own process, so only a real server sees what that frame sends.

   It listens on another port of 127.0.0.1, which is another origin. It answers every request 200 with no-store, so a
   repeated address is fetched again, and calls onHit with the full URL of each request. */
import { createServer } from "node:http";

export async function startBeacon(onHit) {
  const server = createServer((req, res) => {
    onHit(origin + req.url);
    res.writeHead(200, { "content-type": "text/plain", "cache-control": "no-store", "access-control-allow-origin": "*" });
    res.end("");
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  const origin = `http://127.0.0.1:${server.address().port}`;
  // Every fixture address carries /rp-beacon/, so the checks that look for an address left in a drawing still find it.
  return { origin, base: origin + "/rp-beacon/", close: () => server.close() };
}
