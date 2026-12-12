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
    assert.match(policy,/style-src 'self';/);
    assert.match(html,/<link rel="stylesheet" href="desk\.css">/);
    assert.match(html,/Node Desk 首页/);
    for (const [,icon] of html.matchAll(/<use href="#([^"]+)"/g)) {
      assert.ok(html.includes('<symbol id="' + icon + '"'),"missing symbol " + icon);
    }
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

test("shared light layout, local assets and demo routes", () => {
  const css = page("desk.css");
  assert.match(css,/color-scheme:\s*light/);
  assert.doesNotMatch(css,/prefers-color-scheme|@import|url\(/i);
  assert.equal(css.split("{").length,css.split("}").length);
  const html = page("index.html");
  assert.match(html,/img-src 'self';/);
  assert.ok(html.includes('href="https://node-desk.onrender.com/preview#routing-settings"'));
  assert.match(html,/src="network\.svg"/);
  const artwork = page("network.svg");
  assert.match(artwork,/viewBox="0 0 660 400"/);
  assert.doesNotMatch(artwork,/<script|<image|href="(?!#)/i);
  for (const route of ["login","dashboard","admin"]) {
    assert.ok(html.includes('href="#' + route + '"'));
    assert.ok(html.includes('<template id="view-' + route + '"'));
  }
});

const element = {addEventListener() {}};
const config = runInNewContext(inline(page("config.html")) + "\n({bundleLinks, encodeBundle, validate, generate, parseLink})",{
  URL, URLSearchParams, TextEncoder, btoa, window:element, document:{getElementById:() => element}
});
const uuid = "12345678-1234-1234-1234-123456789012";
const xhttpModes = ["stream-one","stream-up","packet-up"];
const testLinks = [
  config.generate(config.validate({
    host:"192.0.2.1", port:443, uuid, key:"a".repeat(43), sni:"example.org",
    sid:"1234", fp:"chrome", name:"示例直连"
  })).uri,
  "vless://" + uuid + "@192.0.2.1:8443?type=grpc&security=reality&serviceName=example&fp=chrome&pbk=" +
    "a".repeat(43) + "&sid=1234&sni=example.org#gRPC",
  ...xhttpModes.map(mode => "vless://" + uuid + "@192.0.2.1:9443?type=xhttp&security=reality&path=%2Fexample&mode=" +
    mode + "&fp=chrome&pbk=" + "a".repeat(43) + "&sid=1234&sni=example.org#XHTTP-" + mode)
];
test("REALITY TCP, gRPC and all three XHTTP modes round trip with CRLF and UTF-8", () => {
  assert.equal(config.parseLink(testLinks[0]).name,"示例直连");
  const links = config.bundleLinks(testLinks.join("\r\n") + "\r\n");
  assert.equal(links.length,5);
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
test("five REALITY choices share one daily Xray counter per member, including the 31st in Beijing", () => {
  const html = page("index.html");
  const listings = html.match(/<ul class="node-list"[^>]*>([\s\S]*?)<\/ul>/)[1];
  assert.deepEqual([...listings.matchAll(/<li>(.*?)<\/li>/g)].map(m => m[1]),
    ["TCP","gRPC",...xhttpModes.map(mode => "XHTTP · " + mode)]);
  assert.match(html,/同一台 VPS/);
  assert.match(html,/1 分钟内自动开通/);
  assert.match(html,/约每 15 分钟更新/);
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

test("deleting demo members requires confirmation and handles an empty or rebuilt roster", () => {
  // Exercise the page's event handlers with a tiny in-memory DOM, offline.
  class Element {
    constructor(id) { this.id = id; this.children = []; this.events = {}; this.style = {}; }
    get firstElementChild() { return this.children[0]; }
    append(...values) { this.children.push(...values); }
    replaceChildren(...values) { this.children = values; }
    setAttribute(name,value) { this[name] = value; }
    removeAttribute(name) { delete this[name]; }
    addEventListener(name,fn) { this.events[name] = fn; }
    click() { this.events.click(); }
    showModal() { this.open = true; }
    close() { this.open = false; }
    checkValidity() { return true; }
    focus() { this.focused = true; }
  }
  const html = page("index.html");
  const script = inline(html);
  const window = {};
  const nodes = new Map();
  const get = id => nodes.get(id);
  const document = {
    documentElement:{dataset:{}},getElementById:get,
    createElement:() => new Element(),querySelectorAll:() => []
  };
  runInNewContext(script.slice(0,script.indexOf("})();")+5),{
    window, document, Node:Element, Option:Element
  });
  const mount = view => {
    nodes.clear();
    const template = html.split('id="view-' + view + '"')[1].split("</template>")[0];
    for (const [, id] of template.matchAll(/\bid="([^"]+)"/g)) nodes.set(id,new Element(id));
    window.initDemoView(view);
  };
  const submit = () => get("edit-form").events.submit({preventDefault() {}});
  const account = index => get("members").children[index].firstElementChild.firstElementChild;
  mount("admin");
  get("history-user").value = "1";
  const remove = account(0).firstElementChild;
  assert.equal(remove.textContent,"删除示例账号");
  remove.click();
  assert.ok(get("editor").open && get("cancel").focused);
  assert.match(get("edit-title").textContent,/演示成员 A/);
  assert.match(get("edit-description").textContent,/仅影响本次演示/);
  assert.equal(get("submit").textContent,"确认删除");
  get("cancel").click();
  submit(); // A closed dialog cannot authorize deletion.
  assert.equal(get("members").children.length,2);
  remove.click();
  submit();
  assert.equal(get("members").children.length,1);
  assert.equal(account(0).textContent,"演示成员 B");
  assert.equal(get("history-user").value,"");
  assert.equal(get("history").children.length,30);
  account(0).firstElementChild.click();
  submit();
  assert.match(get("members").firstElementChild.firstElementChild.textContent,/暂无示例账号/);
  mount("dashboard");
  assert.match(get("notice").textContent,/尚无示例账号/);
  mount("admin");
  get("create-member").click();
  assert.equal(get("submit").textContent,"确认");
  submit();
  assert.equal(account(0).textContent,"演示成员 3");
  mount("dashboard");
  assert.equal(get("current-user").textContent,"演示成员 3");
  assert.equal(get("card-today-val").textContent,"—");
  assert.match(get("chart-range-text").textContent,/暂无用量记录/);
});
