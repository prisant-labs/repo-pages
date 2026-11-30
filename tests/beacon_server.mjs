/* A local HTTP proxy that stands in for every other host. The browser and render checks launch the browser through it
   and count the hostile diagram fixtures' requests that reach it. The browser's network layer sends it requests from
   every process, so it sees a diagram frame whether or not that frame shares the page's process, without depending
   on how Playwright's routing attaches to a frame.

   The fixtures keep their rp-beacon.invalid addresses. An address that named this server would need a port, and
   Mermaid's style parsing splits on a colon, so a port changed what several style fixtures test. The site itself is
   served from 127.0.0.1, which bypasses the proxy.

   It answers a plain request for rp-beacon.invalid 200 with no-store, so a repeated address is fetched again, and
   refuses a CONNECT, which is how an https address arrives. Either way it calls onHit with the address: the full URL
   for http, and https://host:port/ for https, whose path the proxy never sees. It refuses any other host without
   counting it, because a browser such as Edge sends its own background requests through the proxy too. */
import { createServer } from "node:http";

export const BEACON_HOST = "rp-beacon.invalid";

export async function startBeacon(onHit) {
  const server = createServer((req, res) => {
    let host = "";
    try { host = new URL(req.url).hostname; } catch { /* not a proxy request */ }
    if (host !== BEACON_HOST) { res.writeHead(502).end(); return; }
    onHit(req.url); // a proxy request carries the absolute URL
    res.writeHead(200, { "content-type": "text/plain", "cache-control": "no-store", "access-control-allow-origin": "*" });
    res.end("");
  });
  server.on("connect", (req, socket) => {
    if (req.url.replace(/:\d+$/, "") === BEACON_HOST) onHit(`https://${req.url}/`);
    socket.end("HTTP/1.1 502 Bad Gateway\r\n\r\n");
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  const proxy = { server: `http://127.0.0.1:${server.address().port}`, bypass: "127.0.0.1,localhost" };
  return { proxy, close: () => server.close() };
}
