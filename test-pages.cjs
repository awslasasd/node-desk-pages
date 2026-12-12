const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext, Script } = require("node:vm");
const { createHash } = require("node:crypto");

const page = name => readFileSync(join(__dirname,name), "utf8").replace(/\r\n?/g, "\n");
const inline = html => html.match(/<script>([\s\S]+?)<\/script>/)[1];

for (const file of ["index.html", "config.html"]) {
  test(file + " — syntax, CSP and links", () => {
    const html = page(file);
    new Script(inline(html));
    const policy = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
    assert.match(policy,/connect-src 'none'/);
    assert.match(policy,/form-action 'none'/);
    assert.doesNotMatch(policy,/unsafe-inline/);
    for (const [, tag, content] of html.matchAll(/<(style|script)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
      const digest = createHash("sha256").update(content).digest("base64");
      const directive = policy.split(";").find(part => part.trim().startsWith(tag + "-src "));
      assert.ok(directive.includes("'sha256-" + digest + "'"), "stale CSP digest for " + tag);
    }
    assert.doesNotMatch(inline(html),/\b(localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest)\b/);
    assert.match(html,/href="https:\/\/node-desk\.onrender\.com\/"/);
  });
}

const element = {addEventListener() {}};
const config = runInNewContext(inline(page("config.html")) + "\n({bundleLinks, encodeBundle, validate, generate, parseLink})",{
  URL, URLSearchParams, TextEncoder, btoa, window:element, document:{getElementById:() => element}
});
const uuid = "12345678-1234-1234-1234-123456789012";
const testLinks = [
  config.generate(config.validate({
    host:"2001:db8::1", port:443, uuid, key:"a".repeat(43), sni:"example.org",
    sid:"1234", fp:"chrome", name:"示例直连"
  })).uri,
  "vless://" + uuid + "@[2001:db8::1]:8443?type=grpc&security=reality&serviceName=example&fp=chrome&pbk=" +
    "a".repeat(43) + "&sid=1234&sni=example.org#gRPC"
];
test("REALITY TCP and gRPC links round trip with CRLF, UTF-8 and IPv6", () => {
  assert.equal(config.parseLink(testLinks[0]).name,"示例直连");
  const links = config.bundleLinks(testLinks.join("\r\n") + "\r\n");
  assert.deepEqual([...links],testLinks);
  assert.equal(Buffer.from(config.encodeBundle(links),"base64").toString("utf8"),testLinks.join("\n") + "\n");
});
test("the local utility still accepts other client link formats", () => {
  const other = [
    "vless://" + uuid + "@ws.example.org:443?type=ws&security=tls&path=%2Fvless-ws#直连",
    "hysteria2://member%3Ademo@ws.example.org:38443?sni=ws.example.org#HY2",
    "hy2://a:b@host.example:443/"
  ];
  assert.deepEqual([...config.bundleLinks(other.join("\n"))],other);
});
test("reject invalid batches without echoing credentials", () => {
  for (const bad of ["https://example.org", "vless://secret@example.org:443",
                     "hy2://secret@example.org:0", "hy2://secret@example.org:443?private_key=secret",
                     "hy2://secret@example.org:443?path=%0A", testLinks[0]]) {
    assert.throws(() => config.bundleLinks(testLinks[0] + "\n" + bad),
      error => error.message.includes("第 2 行") && !error.message.includes("secret"));
  }
  assert.throws(() => config.bundleLinks(" \n\n"));
  const batch = Array.from({length:17}, (_,i) => "hy2://example@host.example:" + (i+1));
  assert.throws(() => config.bundleLinks(batch.join("\n")));
});
test("two REALITY transports share one daily Xray counter per member, including the 31st in Beijing", () => {
  const html = page("index.html");
  const listings = html.match(/<ul class="node-list"[^>]*>([\s\S]*?)<\/ul>/)[1];
  assert.deepEqual([...listings.matchAll(/<li>(.*?)<\/li>/g)].map(m => m[1]),
    ["VLESS · REALITY · TCP","VLESS · REALITY · gRPC"]);
  assert.doesNotMatch(html,/HY2|Cloudflare|Hysteria|history-protocol/);
  const script = inline(html);
  const model = script.slice(script.indexOf("  const beijing"),script.indexOf("  function announce"));
  const { members, historyFor, total, monthEntries } = runInNewContext(model +
    "\n({members,historyFor,total,monthEntries})",{
      document:{documentElement:{dataset:{}}},
      Date:class extends Date { static now() { return Date.parse("2026-12-30T16:05:00Z"); } }
    });
  const all = members.flatMap(historyFor);
  assert.equal(total(all),members.reduce((sum,m) => sum + total(historyFor(m)),0));
  for (const member of members) {
    const daily = historyFor(member);
    assert.equal(monthEntries(daily).length,31);
    assert.equal(new Set(daily.map(day => day.date)).size,31);
    assert.equal(daily.at(-1).date,"2026-12-31");
    assert.equal(daily.slice(-30).length,30);
    for (const day of daily) {
      assert.equal(day.label,member.label);
      assert.equal(day.total,day.up + day.down);
    }
  }
});
