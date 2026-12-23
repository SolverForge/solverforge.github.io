import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { parseHTML } from "linkedom";
const root = process.argv[2] || "output";
const read = (...parts) => readFileSync(join(root,...parts), "utf8");
const baseline = JSON.parse(readFileSync(new URL("./fixtures/reading-paths.json", import.meta.url)));
const { documents } = JSON.parse(read("search-index.json"));
const index = read("llms.txt");
const pages = new Set(documents.filter(d => d.entry_type === "page").map(d => d.url));
const failures = [];
let rules = 0;
const plain = text => text.replace(/\s+/g, " ").trim();
const contracts = new Map([
  ["/docs/solverforge/solver/termination/", ["p", "An unparsable best_score_limit fails the solve.", "warning"]],
  ["/docs/solverforge/solver/settings/", ["tr", "aspiration_enabled", "tabu row"]],
]);
for (const route of new Set([...Object.keys(baseline), ...pages])) {
  const file = route.endsWith("/") ? "index.html" : "";
  const { document } = parseHTML(read(route, file));
  const sections = documents.filter(d => d.page_url === route && d.entry_type === "section");
  for (const id of [...(baseline[route] || []), ...sections.map(s => s.url.split("#")[1])]) {
    if (!document.getElementById(id)) failures.push(`${route}#${id}`);
  }
  if (["/404.html", "/500.html", "/search/"].includes(route)) continue;
  if (!pages.has(route) || !index.includes(`https://solverforge.org${route}index.md)`)) failures.push(`Not indexed: ${route}`);
  const text = read(route,"index.md");
  const address = `https://solverforge.org${route}`;
  const revision = createHash("sha256").update(text).digest("hex");
  if (!index.split("\n").some(line => line.includes(`](${address}index.md)`) && line.endsWith(`sha256:${revision}`))) {
    failures.push(`Stale Markdown revision: ${route}`);
  }
  const content = document.querySelector("main .docs-shell__content, main .post-shell") || document.querySelector("main") || document.body;
  for (const node of content.querySelectorAll("a[href], img[src], video, video source[src], [data-use-case-lightbox-src]")) {
    if (node.closest("nav, [data-reading-link], .use-case-lightbox, svg")) continue;
    for (const key of ["href", "src", "poster", "data-use-case-lightbox-src"]) {
      if (!node.hasAttribute(key)) continue;
      const target = new URL(node.getAttribute(key), address).href;
      if (!text.includes(target)) failures.push(`Missing Markdown destination: ${route} → ${target}`);
    }
  }
  if (contracts.has(route)) {
    const [selector, expected, label] = contracts.get(route);
    const nodes = [...document.querySelectorAll(`main ${selector}`)];
    if (!nodes.some(n => plain(n.textContent).includes(expected)) || !text.replaceAll("`", "").includes(expected)) {
      failures.push(`Missing ${label}: ${route}`);
    }
  }
  for (const rule of document.querySelectorAll("main .studio-rule[id]")) {
    rules++;
    if (!plain(text).includes(plain(rule.textContent))) failures.push(`Missing rule: ${route}#${rule.id}`);
  }
  if (!document.querySelector("[data-reading-link]") || !text.includes(`https://solverforge.org${route})`) || text.length < 100) failures.push(`Incomplete: ${route}`);
  // Markdown lists indent the entire fence. Strip only that prefix, never code indentation.
  const listings = Array.from(text.matchAll(/^( *)(`{3,})[^\n]*\n([\s\S]*?)^\1\2 *$/gm),
    ([, prefix, , body]) => body.split("\n").map(line => line.startsWith(prefix) ? line.slice(prefix.length) : line).join("\n").trimEnd());
  for (const pre of document.querySelectorAll("main pre")) {
    if (!listings.includes(pre.textContent.trimEnd())) failures.push(`Listing mismatch: ${route} ${pre.textContent.slice(0,30)}`);
  }
}
if (documents.some(d => /^\/(404|500)(?:\b|\.)/.test(d.url))) failures.push("Error page in search");
if (rules !== 250) failures.push(`Expected 250 generated rules, found ${rules}`);
if (failures.length) throw new Error(failures.join("\n"));
console.log(`${pages.size} Markdown pages, ${documents.length} search targets, ${Object.keys(baseline).length} original routes checked`);
