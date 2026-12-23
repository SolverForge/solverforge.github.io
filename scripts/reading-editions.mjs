import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { parseHTML } from "linkedom";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";

const root = process.argv[2];
const origin = "https://solverforge.org";
const { documents } = JSON.parse(readFileSync(join(root, "search-index.json")));
const md = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced" });
md.use(gfm);
md.addRule("listing", {
  filter: "pre",
  replacement(_, node) {
    const lang = node.closest('[class*="language-"]')?.className.match(/language-([\w-]+)/)?.[1] || "";
    const text = node.textContent.trimEnd();
    const fence = "`".repeat(Math.max(3, ...Array.from(text.matchAll(/`+/g), m => m[0].length + 1)));
    return `\n\n${fence}${lang}\n${text}\n${fence}\n\n`;
  },
});
const groups = new Map();
for (const page of documents.filter(d => d.entry_type === "page")) {
  const path = join(root, page.url, "index.html");
  const html = readFileSync(path, "utf8");
  const { document } = parseHTML(html);
  const content = document.querySelector("main .docs-shell__content, main .post-shell") || document.querySelector("main") || document.body;
  if (!content) throw new Error(`Missing content: ${page.url}`);
  content.querySelectorAll("script,style,svg,nav,.use-case-lightbox,[data-reading-link]").forEach(n => n.remove());
  const url = new URL(page.url, origin);
  for (const n of content.querySelectorAll("a[href],img[src],video[src],source[src]")) {
    const key = n.hasAttribute("href") ? "href" : "src";
    n.setAttribute(key, new URL(n.getAttribute(key), url).href);
  }
  for (const video of content.querySelectorAll("video")) {
    const link = document.createElement("a");
    link.href = video.getAttribute("src") || video.querySelector("source")?.getAttribute("src") || url.href;
    link.textContent = video.getAttribute("aria-label") || "Watch the walkthrough";
    if (video.hasAttribute("poster")) {
      const poster = document.createElement("a");
      poster.href = new URL(video.getAttribute("poster"), url).href;
      poster.textContent = "Preview image";
      video.replaceWith(link, document.createTextNode(" · "), poster);
    } else {
      video.replaceWith(link);
    }
  }
  const address = new URL("index.md", url);
  const title = page.title.replace(/\s+/g, " ");
  const group = page.date_iso ? "Dated articles and releases" : page.group_label || page.kind_label;
  if (!groups.has(group)) groups.set(group, []);
  const body = md.turndown(content.innerHTML);
  const heading = content.querySelector("h1") ? "" : `# ${title}\n\n`;
  const edition = `${heading}[${title}](${url})${page.date_iso ? ` · ${page.date_iso}` : ""}\n\n${body}\n`;
  const revision = createHash("sha256").update(edition).digest("hex");
  groups.get(group).push(`- [${title}](${address}) · [HTML](${url})${page.date_iso ? ` · ${page.date_iso}` : ""} — ${page.description} · sha256:${revision}`);
  writeFileSync(join(root, page.url, "index.md"), edition);
  if (!html.includes("data-reading-link")) {
    const link = `<p class="reading-links" data-reading-link><a href="${page.url}index.md">Read as Markdown</a> · <a href="/llms.txt">Documentation index</a></p>`;
    writeFileSync(path, html.replace("</head>", `<link rel="alternate" type="text/markdown" href="${address}"></head>`).replace(/<\/(main|body)>/, `${link}</$1>`));
  }
}
const index = ["# SolverForge","> Start with a planning problem. Use the product manuals for current behavior and dated notes for earlier versions."];
for (const [group, entries] of groups) index.push(`## ${group}\n\n${entries.sort().join("\n")}`);
writeFileSync(join(root, "llms.txt"), index.join("\n\n") + "\n");
