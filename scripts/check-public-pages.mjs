import { checkComparison } from "./check-benchmark-comparison.mjs";
import { createServer } from "node:http";
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { extname, join, dirname, normalize, relative, resolve } from "node:path";
import { chromium } from "playwright";

// The benchmarks page renders one section per publishable problem and one table
// per tested budget. The expected set comes from the imported data file rather
// than a hand-written list, so a problem that joins the page is checked and a
// problem that silently drops out fails.
const benchmarksDataPath = resolve("src/_data/benchmarks.json");

// Rank by feasibility, earlier-gate coverage, then quality—not runtime.
// This is an independent reimplementation of that rule: if it agreed
// with the importer only by construction, a bug in the importer would move the
// rendered order and the check would move with it instead of failing.
function rankSolvers(problem, budget = Math.max(...problem.time_limits_seconds)) {
  const rows = problem.summaries.filter((row) => row.budget === budget);
  const compareOptional = (a, b) => {
    if (a == null) return b == null ? 0 : 1;
    if (b == null) return -1;
    return a - b;
  };
  const earlierCoverage = (a, b) => {
    for (const gate of [...problem.time_limits_seconds].sort((x, y) => x - y)) {
      if (gate >= budget) break;
      const count = (solver) => problem.summaries.find((row) => row.solver === solver && row.budget === gate).feasible;
      const difference = count(b) - count(a);
      if (difference) return difference;
    }
    return 0;
  };
  return [...rows].sort((a, b) => (
    (a.total - a.feasible) - (b.total - b.feasible) ||
    earlierCoverage(a.solver, b.solver) ||
    compareOptional(a.gap_percent, b.gap_percent) ||
    compareOptional(a.mean_cost, b.mean_cost) ||
    a.solver.localeCompare(b.solver)
  )).map((row) => row.solver);
}

// Markers are small, but two can still land on the same interface element. An
// overlap means the reader cannot tell which number names which region. This is
// injected into the page, so it is written as a string rather than a closure.

const outputDir = resolve("output");
const stalePatterns = [
  /public surface/i,
  /technical surface/i,
  /commercial side/i,
  /commercial surface/i,
  /ecosystem/i,
  /sits on top of/i,
  /where companies engage/i,
  /demo footprint/i,
  /story behind/i,
  /service line/i,
  /foundation/i,
  /content architecture/i,
  /site is/i,
  /website as/i,
  /public project surface/i,
  /current surfaces/i,
  /Integration Surfaces/,
  /Ecosystem Maintainer/,
  // Copy says what the reader can see or do, never how a page or its media was
  // made: production notes read as filler and date the page.
  /demoscene intro/i,
  /software-rendered/i,
  /choreograph/i,
  /(recorded|rendered|written|generated|produced|assembled) by (an? )?(agent|AI|LLM)/i,
  /this (page|video|walkthrough) (was|is) (built|made|assembled|generated|verified|recorded)/i,
];

// Documentation and reference pages state SolverForge's own checkable facts and
// never name a competing solver; the benchmark results page carries the tested
// solver list as data.
const docsStalePatterns = [
  /Timefold/i,
  /OptaPlanner/i,
  /OR-Tools/i,
  /\bHiGHS\b/,
  /PyVRP/i,
  /Hygese/i,
  /\bVROOM\b/,
  /jsprit/i,
  /Hexaly/i,
];

// Products built on SolverForge (Studio, Planner123 and the two Hermes Agent plugins)
// are not web demos: each slide and page carries a video with a cue sheet and
// plain captures instead of annotated screenshots. Pinned here, not read from
// the rendered page, so a case that loses or gains the variant fails instead of
// being re-classified.
const PRODUCT_CASES = {
  "solverforge-studio": { video: "/videos/use-cases/solverforge-studio-film.mp4", repo: "https://github.com/SolverForge/solverforge-studio", cues: 12, captures: 8 },
  planner123: { video: "/videos/use-cases/planner123-demoscene.mp4", repo: "https://github.com/blackopsrepl/Planner123", cues: 9, captures: 4 },
  "hermes-planner": {
    video: "/videos/use-cases/hermes-solverforge-planner-demo.mp4",
    repo: "https://github.com/blackopsrepl/hermes-solverforge-planner",
    catalog: "https://hermes-agent.nousresearch.com/marketplace/solverforge-planner",
    cues: 11,
    captures: 4,
  },
  "hermes-routing": {
    video: "/videos/use-cases/hermes-solverforge-routing-demo.mp4",
    repo: "https://github.com/blackopsrepl/hermes-solverforge-routing",
    catalog: "https://hermes-agent.nousresearch.com/marketplace/solverforge-routing",
    cues: 9,
    captures: 4,
  },
};
const ALL_CASES = ["hospital", "lessons", "deliveries", "field-service", "furnace", "orders", "fleet", "flightcrew", "ev", "solverforge-studio", "planner123", "hermes-planner", "hermes-routing"];

function walk(dir, predicate, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) {
      walk(path, predicate, out);
    } else if (predicate(path)) {
      out.push(path);
    }
  }
  return out;
}

function pagePaths() {
  return walk(outputDir, (path) => path.endsWith("index.html"))
    .sort()
    .map((file) => {
      const dir = dirname(relative(outputDir, file));
      return dir === "." ? "/" : `/${dir}/`;
    });
}

function contentType(path) {
  switch (extname(path)) {
    case ".css":
      return "text/css";
    case ".js":
      return "text/javascript";
    case ".svg":
      return "image/svg+xml";
    case ".webp":
      return "image/webp";
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".ico":
      return "image/x-icon";
    case ".mp4":
      return "video/mp4";
    case ".webm":
      return "video/webm";
    default:
      return "text/html";
  }
}

function startServer() {
  const server = createServer((req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const decoded = decodeURIComponent(url.pathname);
    const requested = decoded.endsWith("/")
      ? join(outputDir, decoded, "index.html")
      : join(outputDir, decoded);
    const normalized = normalize(requested);

    if (!normalized.startsWith(outputDir) || !existsSync(normalized)) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const body = readFileSync(normalized);
    const type = contentType(normalized);
    // Chromium fetches media with a Range request and will not settle a video
    // element without a 206, so serve ranges the way a real host does.
    const range = req.headers.range;
    const match = range && /bytes=(\d+)-(\d*)/.exec(range);
    if (match) {
      const start = Number(match[1]);
      const end = match[2] ? Number(match[2]) : body.length - 1;
      res.writeHead(206, {
        "content-type": type,
        "content-range": `bytes ${start}-${end}/${body.length}`,
        "accept-ranges": "bytes",
      });
      res.end(body.subarray(start, end + 1));
      return;
    }

    res.writeHead(200, { "content-type": type, "accept-ranges": "bytes" });
    res.end(body);
  });

  return new Promise((resolveServer) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolveServer({ server, origin: `http://127.0.0.1:${address.port}` });
    });
  });
}

function checkStaleCopy() {
  const failures = [];
  for (const file of walk(outputDir, (path) => path.endsWith(".html"))) {
    const html = readFileSync(file, "utf8");
    const path = relative(outputDir, file);
    const docsPage = path.startsWith("docs/") || path.startsWith("reference/");
    // Studio ships this worker. Keep the prohibition on competitor comparisons.
    const workerTerms = {
      "docs/solverforge-studio/index.html": ["bundled HiGHS worker"],
      "docs/solverforge-studio/architecture/index.html": ["HiGHS 1.12.0", "pinned HiGHS and the generated SolverForge model"],
      "docs/solverforge-studio/export-format/index.html": ["Linux HiGHS export", "HiGHS 1.12.0"],
      "docs/solverforge-studio/what-a-check-proves/index.html": ["HiGHS checks, bounds and repairs", "native HiGHS probe"],
    };
    const copy = (workerTerms[path] || []).reduce((text, phrase) => text.replaceAll(phrase, ""), html);
    for (const pattern of docsPage ? [...stalePatterns, ...docsStalePatterns] : stalePatterns) {
      if (pattern.test(copy)) {
        failures.push({ file: path, pattern: pattern.toString() });
      }
    }
  }
  return failures;
}

function checkInternalLinks() {
  const misses = [];
  for (const file of walk(outputDir, (path) => path.endsWith(".html"))) {
    const html = readFileSync(file, "utf8");
    for (const match of html.matchAll(/\s(?:href|src)=["']([^"']+)["']/g)) {
      const raw = match[1];
      if (
        !raw ||
        raw.startsWith("#") ||
        raw.startsWith("http:") ||
        raw.startsWith("https:") ||
        raw.startsWith("mailto:") ||
        raw.startsWith("tel:") ||
        raw.startsWith("data:")
      ) {
        continue;
      }

      const clean = raw.split("#")[0].split("?")[0];
      if (!clean) continue;

      const target = clean.startsWith("/")
        ? join(outputDir, clean)
        : normalize(join(dirname(file), clean));
      if (![target, join(target, "index.html")].some(existsSync)) {
        misses.push({ file: relative(outputDir, file), link: raw });
      }
    }
  }
  return misses;
}

function checkDocsIndexTargets() {
  const docsIndex = join(outputDir, "docs", "index.html");
  const failures = [];
  if (!existsSync(docsIndex)) return failures;

  const docsHtml = readFileSync(docsIndex, "utf8");
  const expectedFooterLinks = new Map([
    ["solverforge-cli", "/docs/solverforge-cli/"],
    ["solverforge-ui", "/docs/solverforge-ui/"],
    ["solverforge-maps", "/docs/solverforge-maps/"],
  ]);
  for (const match of docsHtml.matchAll(/<a\s+href=["']([^"']+)["'][^>]*>\s*(solverforge-cli|solverforge-ui|solverforge-maps)\s*<\/a>/g)) {
    const href = match[1];
    const title = match[2];
    const expected = expectedFooterLinks.get(title);
    if (expected && href !== expected) {
      failures.push({ surface: "footer", title, expected, link: href });
    }
  }

  const hospitalPage = join(outputDir, "docs", "getting-started", "solverforge-hospital-use-case", "index.html");
  if (existsSync(hospitalPage)) {
    const hospitalHtml = readFileSync(hospitalPage, "utf8");
    const expectedSidebarLinks = [
      ["Getting Started", "/docs/getting-started/"],
      ["Start with solverforge-cli", "/docs/solverforge-cli/getting-started/"],
      ["SolverForge Hospital Use Case", "/docs/getting-started/solverforge-hospital-use-case/"],
      ["Setup", "/docs/getting-started/solverforge-hospital-use-case/#getting-started"],
      ["Data Model", "/docs/getting-started/solverforge-hospital-use-case/#understanding-the-data-model"],
      ["Constraints", "/docs/getting-started/solverforge-hospital-use-case/#writing-constraints"],
      ["Solver Policy", "/docs/getting-started/solverforge-hospital-use-case/#solver-policy"],
      ["Runtime", "/docs/getting-started/solverforge-hospital-use-case/#runtime-and-browser-behavior"],
    ];

    for (const [title, href] of expectedSidebarLinks) {
      const linkPattern = new RegExp(
        `<a\\s+class="docs-sidebar__link"\\s+href="${escapeRegExp(href)}"[\\s\\S]*?>\\s*${escapeRegExp(title)}\\s*<\\/a>`,
      );
      if (!linkPattern.test(hospitalHtml)) {
        failures.push({ surface: "hospital-sidebar", title, expected: href });
      }
    }
  }

  const cliGettingStartedPage = join(outputDir, "docs", "solverforge-cli", "getting-started", "index.html");
  if (existsSync(cliGettingStartedPage)) {
    const cliHtml = readFileSync(cliGettingStartedPage, "utf8");
    const activeSidebarLinks = [...cliHtml.matchAll(/<li class="docs-sidebar__item is-active">[\s\S]*?<a\s+class="docs-sidebar__link"\s+href="([^"]+)"[\s\S]*?>([^<]+)<\/a>/g)]
      .map((match) => ({ href: match[1], title: match[2].trim() }));
    const crossLinkActive = activeSidebarLinks.some(
      (link) => link.href === "/docs/solverforge-cli/getting-started/" && link.title === "Start with solverforge-cli",
    );
    if (crossLinkActive) {
      failures.push({
        surface: "cli-sidebar-active",
        title: "Start with solverforge-cli",
        link: "/docs/solverforge-cli/getting-started/",
      });
    }
  }

  return failures;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// The media checks need H.264/AAC. Playwright's bundled Chromium ships without
// them, so every MP4 on the site stays unloadable there: CI runs Google Chrome
// (PLAYWRIGHT_CHANNEL=chrome) and a host uses its system Chromium.
function chromiumOptions() {
  if (process.env.PLAYWRIGHT_CHANNEL) return { channel: process.env.PLAYWRIGHT_CHANNEL };
  const executablePath = existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined;
  return {
    executablePath,
    args: executablePath ? ["--no-sandbox"] : [],
  };
}

async function checkLayout(origin, paths) {
  const browser = await chromium.launch({
    ...chromiumOptions(),
  });
  const viewports = [
    { label: "desktop", width: 1440, height: 1100, isMobile: false },
    { label: "mobile", width: 390, height: 1000, isMobile: true },
  ];
  const failures = [];

  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: viewport.isMobile,
    });
    const page = await context.newPage();

    for (const path of paths) {
      const response = await page.goto(`${origin}${path}`, { waitUntil: "load" });
      const status = response?.status() ?? 0;
      const layout = await page.evaluate(() => {
        const ignored =
          "pre, code, table, svg, img, video, canvas, .terminal-card, .code-tabs, .showcase, .planner-page";
        const viewportWidth = window.innerWidth;
        const offenders = [];

        for (const element of document.querySelectorAll("body *")) {
          if (element.closest(ignored)) continue;
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          if (rect.width <= 0 || rect.height <= 0) continue;
          if (style.position === "fixed") continue;
          if (rect.left < -2 || rect.right > viewportWidth + 2) {
            offenders.push({
              tag: element.tagName.toLowerCase(),
              className: String(element.className).slice(0, 80),
              text: (element.textContent || "").trim().replace(/\s+/g, " ").slice(0, 120),
              left: Math.round(rect.left),
              right: Math.round(rect.right),
              width: Math.round(rect.width),
            });
          }
        }

        return {
          title: document.title,
          innerWidth: viewportWidth,
          scrollWidth: document.documentElement.scrollWidth,
          offenderCount: offenders.length,
          offenders: offenders.slice(0, 5),
        };
      });

      if (status >= 400 || layout.scrollWidth > layout.innerWidth + 2 || layout.offenderCount > 0) {
        failures.push({ viewport: viewport.label, path, status, ...layout });
      }
    }

    await context.close();
  }

  await browser.close();
  return failures;
}

async function checkUseCaseShowcase(origin) {
  const browser = await chromium.launch({
    ...chromiumOptions(),
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
  });
  const page = await context.newPage();
  const failures = [];
  const path = "/use-cases/";

  try {
    await page.goto(`${origin}${path}`, { waitUntil: "load" });

    const showcase = await page.evaluate(() => {
      const carousel = document.querySelector("[data-use-case-carousel]");
      if (!carousel) return null;

      const slides = [...carousel.querySelectorAll("[data-use-case-slide]")];
      const selectors = [...carousel.querySelectorAll("[data-use-case-select]")];

      return {
        slides: slides.map((slide) => ({
          id: slide.dataset.useCaseCase,
          hidden: slide.hidden,
          metrics: slide.querySelectorAll(".use-case-proof__metric").length,
          constraints: slide.querySelectorAll(".use-case-proof__constraint").length,
          screenshots: slide.querySelectorAll(".use-case-showcase__item").length,
          annotated: slide.querySelectorAll(".use-case-showcase__marker").length,
          calloutsOffFrame: [...slide.querySelectorAll(".use-case-showcase__marker")].filter((marker) => {
            const frame = marker.closest(".use-case-showcase__trigger").getBoundingClientRect();
            const box = marker.getBoundingClientRect();
            return box.left < frame.left - 2 || box.right > frame.right + 2
              || box.top < frame.top - 2 || box.bottom > frame.bottom + 2;
          }).length,
          calloutLegend: slide.querySelectorAll(".use-case-showcase__legend-item").length,
          calloutOverlaps: (() => {
            let overlaps = 0;
            for (const item of slide.querySelectorAll(".use-case-showcase__item")) {
              const boxes = [...item.querySelectorAll(".use-case-showcase__marker")].map((m) => m.getBoundingClientRect());
              for (let a = 0; a < boxes.length; a += 1) {
                for (let b = a + 1; b < boxes.length; b += 1) {
                  const x = Math.min(boxes[a].right, boxes[b].right) - Math.max(boxes[a].left, boxes[b].left);
                  const y = Math.min(boxes[a].bottom, boxes[b].bottom) - Math.max(boxes[a].top, boxes[b].top);
                  if (x > 1 && y > 1) overlaps += 1;
                }
              }
            }
            return overlaps;
          })(),
          cues: slide.querySelectorAll("[data-demoscene-cue]").length,
          captures: slide.querySelectorAll(".use-case-demoscene__capture").length,
          repoLinks: [...slide.querySelectorAll(".use-case-doc-link")].map((link) => link.getAttribute("href")),
          videos: [...slide.querySelectorAll("video")].map((video) => ({
            poster: Boolean(video.getAttribute("poster")),
            src: video.querySelector("source")?.getAttribute("src") || "",
          })),
          badges: slide.querySelectorAll(".use-case-showcase__badge").length,
          spaceRibbon: slide.querySelectorAll(".use-case-space-ribbon").length,
          docs: [...slide.querySelectorAll(".use-case-doc-link")].map((link) => link.getAttribute("href")).find((href) => href?.startsWith("/docs/")) || "",
          repo: [...slide.querySelectorAll(".use-case-doc-link")].map((link) => link.getAttribute("href")).find((href) => href?.includes("github.com/SolverForge")) || "",
          casePage: [...slide.querySelectorAll(".use-case-doc-link")].map((link) => link.getAttribute("href")).find((href) => /^\/use-cases\/[a-z0-9-]+\/$/.test(href || "")) || "",
          space: slide.querySelector(".use-case-space-link")?.getAttribute("href") || "",
        })),
        selectors: selectors.map((selector) => selector.dataset.useCaseSelect),
        selected: selectors.filter((selector) => selector.getAttribute("aria-selected") === "true").map((selector) => selector.dataset.useCaseSelect),
      };
    });

    if (!showcase) {
      failures.push({ path, issue: "missing use-case carousel" });
    } else {
      if (showcase.slides.length !== ALL_CASES.length) failures.push({ path, issue: `expected ${ALL_CASES.length} slides`, found: showcase.slides.length });
      if (showcase.selectors.length !== showcase.slides.length) {
        failures.push({ path, issue: "selector count does not match slide count", selectors: showcase.selectors.length, slides: showcase.slides.length });
      }

      const visible = showcase.slides.filter((slide) => !slide.hidden);
      if (visible.length !== 1) failures.push({ path, issue: "expected exactly one visible slide", visible: visible.length });

      for (const slide of showcase.slides) {
        if (slide.metrics !== 6) failures.push({ path, slide: slide.id, issue: "expected 6 metrics", found: slide.metrics });
        if (slide.constraints !== 6) failures.push({ path, slide: slide.id, issue: "expected 6 constraints", found: slide.constraints });
        const product = PRODUCT_CASES[slide.id];
        if (product) {
          if (slide.screenshots !== 0 || slide.annotated !== 0) failures.push({ path, slide: slide.id, issue: "product case must not carry annotated screenshots", screenshots: slide.screenshots });
          if (slide.cues !== product.cues) failures.push({ path, slide: slide.id, issue: `expected ${product.cues} video cues`, found: slide.cues });
          if (slide.captures !== product.captures) failures.push({ path, slide: slide.id, issue: `expected ${product.captures} app captures`, found: slide.captures });
          if (slide.videos.length !== 1 || !slide.videos[0].poster || slide.videos[0].src !== product.video) {
            failures.push({ path, slide: slide.id, issue: "product video missing, unposted, or wrong", videos: slide.videos });
          }
          if (!slide.repoLinks.includes(product.repo)) failures.push({ path, slide: slide.id, issue: "product case does not link its source", links: slide.repoLinks });
          if (product.catalog && !slide.repoLinks.includes(product.catalog)) failures.push({ path, slide: slide.id, issue: "plugin case does not link its Hermes Marketplace entry", links: slide.repoLinks });
          if (slide.spaceRibbon !== 0 || slide.space) failures.push({ path, slide: slide.id, issue: "product case must not claim a Space" });
          if (slide.casePage !== `/use-cases/${slide.id}/`) failures.push({ path, slide: slide.id, issue: "case page link does not match the case", casePage: slide.casePage });
          continue;
        }
        if (slide.cues !== 0 || slide.captures !== 0) failures.push({ path, slide: slide.id, issue: "web-demo case rendered the product layout", cues: slide.cues });
        // Every case carries at least six annotated captures; a case may ship more.
        if (slide.screenshots < 6) failures.push({ path, slide: slide.id, issue: "expected at least 6 screenshots", found: slide.screenshots });
        if (slide.annotated !== slide.screenshots * 2) {
          failures.push({ path, slide: slide.id, issue: "expected two annotations per capture", found: slide.annotated, screenshots: slide.screenshots });
        }
        if (slide.badges !== slide.screenshots) failures.push({ path, slide: slide.id, issue: "each capture needs its caption", found: slide.badges, screenshots: slide.screenshots });
        if (slide.calloutsOffFrame !== 0) failures.push({ path, slide: slide.id, issue: "annotations extend past their capture", found: slide.calloutsOffFrame });
        if (slide.calloutLegend !== slide.annotated) failures.push({ path, slide: slide.id, issue: "every marker needs a legend line", markers: slide.annotated, legend: slide.calloutLegend });
        if (slide.calloutOverlaps !== 0) failures.push({ path, slide: slide.id, issue: "markers overlap, so a number cannot be matched to its region", found: slide.calloutOverlaps });
        if (slide.videos.length !== 1) failures.push({ path, slide: slide.id, issue: "expected one runtime video", found: slide.videos.length });
        if (!slide.videos[0]?.poster) failures.push({ path, slide: slide.id, issue: "runtime video is missing its poster" });
        if (!slide.videos[0]?.src.includes(`/videos/use-cases/solverforge-${slide.id === "field-service" ? "fsr" : slide.id}-demo.mp4`)) {
          failures.push({ path, slide: slide.id, issue: "unexpected runtime video source", src: slide.videos[0]?.src });
        }
        // Each case links to its own page, generated from this same data file.
        if (slide.casePage !== `/use-cases/${slide.id}/`) {
          failures.push({ path, slide: slide.id, issue: "case page link does not match the case", casePage: slide.casePage });
        }
        const hasSpace = slide.space.startsWith("https://huggingface.co/spaces/SolverForge/");
        // The Space badge is the page's discriminant, so it must track the link.
        if (hasSpace && slide.spaceRibbon !== 1) failures.push({ path, slide: slide.id, issue: "Space case without its badge", spaceRibbon: slide.spaceRibbon });
        if (!hasSpace && slide.spaceRibbon !== 0) failures.push({ path, slide: slide.id, issue: "badge without a Space link", spaceRibbon: slide.spaceRibbon, space: slide.space });
        // A case with a written guide links it; a repository-only case must not.
        const hasGuide = slide.docs.startsWith("/docs/getting-started/");
        const hasRepo = slide.repo.startsWith("https://github.com/SolverForge/solverforge-usecases/");
        if (!hasGuide && !hasRepo) failures.push({ path, slide: slide.id, issue: "case links neither a guide nor its app source", docs: slide.docs });
      }

      // Switching cases must move the selection, the visible slide, and the URL hash.
      const second = showcase.selectors[1];
      await page.click(`[data-use-case-select="${second}"]`);
      const afterSelect = await page.evaluate(() => {
        const carousel = document.querySelector("[data-use-case-carousel]");
        const slides = [...carousel.querySelectorAll("[data-use-case-slide]")];
        const selectors = [...carousel.querySelectorAll("[data-use-case-select]")];
        return {
          hash: window.location.hash,
          visible: slides.filter((slide) => !slide.hidden).map((slide) => slide.dataset.useCaseCase),
          selected: selectors.filter((selector) => selector.getAttribute("aria-selected") === "true").map((selector) => selector.dataset.useCaseSelect),
          active: carousel.dataset.useCaseActive,
        };
      });

      if (afterSelect.visible.length !== 1 || afterSelect.visible[0] !== second) {
        failures.push({ path, issue: "selector click did not reveal its slide", ...afterSelect });
      }
      if (afterSelect.selected.length !== 1 || afterSelect.selected[0] !== second) {
        failures.push({ path, issue: "selector click did not move aria-selected", ...afterSelect });
      }
      if (afterSelect.active !== second || !afterSelect.hash.endsWith(`#${second}`)) {
        failures.push({ path, issue: "selector click did not update the deep link", ...afterSelect });
      }

      // Deep links activate the matching case on load.
      await page.goto(`${origin}${path}#${second}`, { waitUntil: "load" });
      const deepLinked = await page.evaluate(() => {
        const carousel = document.querySelector("[data-use-case-carousel]");
        return [...carousel.querySelectorAll("[data-use-case-slide]")]
          .filter((slide) => !slide.hidden)
          .map((slide) => slide.dataset.useCaseCase);
      });
      if (deepLinked.length !== 1 || deepLinked[0] !== second) {
        failures.push({ path, issue: "deep link did not activate its case", hash: second, visible: deepLinked });
      }

      // Switching cases must stop the previous walkthrough: `hidden` alone
      // leaves a playing video audible in the background.
      await page.goto(`${origin}${path}`, { waitUntil: "load" });
      const playingSlide = await page.evaluate(async () => {
        const carousel = document.querySelector("[data-use-case-carousel]");
        const slides = [...carousel.querySelectorAll("[data-use-case-slide]")];
        const first = slides[0];
        const video = first.querySelector("video");
        if (!video) return { skipped: true, reason: "no video" };
        // Autoplay is muted so the check does not need user activation. `play()`
        // is wrapped in a bounded race so a media element that cannot settle can
        // never stall the gate. readiness is taken from readyState rather than a
        // `loadeddata` listener, which can fire before this code runs.
        video.muted = true;
        if (video.readyState < 2) {
          const ready = await Promise.race([
            new Promise((resolve) => video.addEventListener("loadeddata", () => resolve(true), { once: true })),
            new Promise((resolve) => setTimeout(() => resolve(false), 8000)),
          ]);
          if (!ready) return { skipped: true, reason: "media never became ready" };
        }
        try {
          await Promise.race([
            video.play(),
            new Promise((_, reject) => setTimeout(() => reject(new Error("play() did not settle")), 8000)),
          ]);
        } catch (error) {
          return { skipped: true, reason: String(error) };
        }
        return { skipped: false, playing: !video.paused, id: first.dataset.useCaseCase };
      });

      // A walkthrough that cannot play is a failure, not a pass: a skipped
      // check here once hid that CI's browser could not decode any MP4.
      if (playingSlide.skipped) {
        failures.push({ path, issue: "the first walkthrough did not play, so the pause check could not run", reason: playingSlide.reason });
      } else {
        const otherCase = await page.evaluate(() => {
          const carousel = document.querySelector("[data-use-case-carousel]");
          return [...carousel.querySelectorAll("[data-use-case-slide]")][1].dataset.useCaseCase;
        });
        await page.click(`[data-use-case-select="${otherCase}"]`);
        const afterSwitch = await page.evaluate(() => {
          const all = [...document.querySelectorAll("[data-use-case-slide] video")];
          return all.map((video) => ({ paused: video.paused }));
        });
        if (afterSwitch.some((entry) => !entry.paused)) {
          failures.push({ path, issue: "a previous case's walkthrough kept playing after switching", videos: afterSwitch });
        }
      }

      // Each product case's video must stop too when the reader moves on.
      for (const id of Object.keys(PRODUCT_CASES)) {
        await page.goto(`${origin}${path}#${id}`, { waitUntil: "load" });
        const started = await page.evaluate(async (caseId) => {
          const video = document.querySelector(`[data-use-case-case="${caseId}"] video`);
          if (!video) return { ok: false, reason: "no video" };
          video.muted = true;
          if (video.readyState < 2) {
            const ready = await Promise.race([
              new Promise((resolve) => video.addEventListener("loadeddata", () => resolve(true), { once: true })),
              new Promise((resolve) => setTimeout(() => resolve(false), 8000)),
            ]);
            if (!ready) return { ok: false, reason: "media never became ready", diagnostics: { readyState: video.readyState, networkState: video.networkState, error: video.error?.code ?? null, h264: video.canPlayType('video/mp4; codecs="avc1.640020"'), src: video.currentSrc } };
          }
          try {
            await Promise.race([
              video.play(),
              new Promise((_, reject) => setTimeout(() => reject(new Error("play() did not settle")), 8000)),
            ]);
          } catch (error) {
            return { ok: false, reason: String(error) };
          }
          return { ok: !video.paused };
        }, id);
        if (!started.ok) {
          failures.push({ path, slide: id, issue: "product video did not play", reason: started.reason, diagnostics: started.diagnostics });
          continue;
        }
        await page.click(`[data-use-case-select="${ALL_CASES.find((other) => other !== id)}"]`);
        const paused = await page.evaluate((caseId) => document.querySelector(`[data-use-case-case="${caseId}"] video`).paused, id);
        if (!paused) failures.push({ path, slide: id, issue: "product video kept playing after switching cases" });
      }
      // Leave the carousel on the second case, as the checks below expect.
      await page.click(`[data-use-case-select="${second}"]`);

      // Arrow keys move between cases.
      await page.evaluate(() => document.querySelector("[data-use-case-carousel]").focus());
      await page.keyboard.press("ArrowRight");
      const afterArrow = await page.evaluate(() => {
        const carousel = document.querySelector("[data-use-case-carousel]");
        return {
          active: carousel.dataset.useCaseActive,
          visible: [...carousel.querySelectorAll("[data-use-case-slide]")].filter((slide) => !slide.hidden).map((slide) => slide.dataset.useCaseCase),
        };
      });
      if (afterArrow.visible.length !== 1 || afterArrow.visible[0] === second) {
        failures.push({ path, issue: "ArrowRight did not advance the carousel", ...afterArrow });
      }

      // The viewer opens the clicked capture and closes on Escape.
      const trigger = page.locator("[data-use-case-slide]:not([hidden]) [data-use-case-lightbox]").first();
      const expectedCaption = await trigger.getAttribute("data-use-case-lightbox-caption");
      await trigger.click();
      const opened = await page.evaluate(() => {
        const lightbox = document.querySelector("[data-use-case-lightbox-root]");
        return {
          hidden: lightbox.hidden,
          src: lightbox.querySelector(".use-case-lightbox__image")?.getAttribute("src") || "",
          caption: lightbox.querySelector(".use-case-lightbox__caption")?.textContent || "",
          bodyLocked: document.body.classList.contains("use-case-lightbox-open"),
        };
      });

      if (opened.hidden || !opened.src.includes("/images/use-cases/") || opened.caption !== expectedCaption || !opened.bodyLocked) {
        failures.push({ path, issue: "lightbox did not open with the capture metadata", ...opened });
      }

      await page.keyboard.press("Escape");
      const closed = await page.evaluate(() => document.querySelector("[data-use-case-lightbox-root]").hidden);
      if (!closed) failures.push({ path, issue: "lightbox did not close on Escape" });
    }
  } catch (error) {
    failures.push({ path, issue: "showcase check threw", error: String(error) });
  }

  await context.close();
  await browser.close();
  return failures;
}

// A product case page opens on its video: the cue sheet has to seek it and
// mark the scene on screen, and the plain captures open in the viewer.
async function checkProductPage(page, caseId) {
  const product = PRODUCT_CASES[caseId];
  const path = `/use-cases/${caseId}/`;
  const failures = [];
  const detail = await page.evaluate(() => {
    const root = document.querySelector(".use-case-detail");
    if (!root) return null;
    const stage = root.querySelector(".use-case-demoscene-stage");
    const video = root.querySelector("[data-demoscene-video]");
    return {
      stylesheets: document.querySelectorAll('link[rel="stylesheet"]').length,
      heading: stage?.querySelector("h1")?.textContent?.trim() || "",
      videoFirst: Boolean(stage && video && stage.contains(video) && root.firstElementChild === stage),
      videos: root.querySelectorAll("video").length,
      poster: Boolean(video?.getAttribute("poster")),
      src: video?.querySelector("source")?.getAttribute("src") || "",
      cues: [...root.querySelectorAll("[data-demoscene-cue]")].map((cue) => Number(cue.dataset.demosceneCue)),
      metrics: root.querySelectorAll(".use-case-proof__metric").length,
      constraints: root.querySelectorAll(".use-case-proof__constraint").length,
      captures: root.querySelectorAll(".use-case-demoscene__capture [data-use-case-lightbox]").length,
      // A capture whose declared size is not its own is drawn at the wrong shape.
      misSized: [...root.querySelectorAll(".use-case-demoscene__capture img")]
        .filter((img) => img.naturalWidth && (img.naturalWidth !== Number(img.getAttribute("width")) || img.naturalHeight !== Number(img.getAttribute("height"))))
        .map((img) => img.getAttribute("src")),
      annotated: root.querySelectorAll(".use-case-showcase__marker").length,
      links: [...root.querySelectorAll(".use-case-doc-link")].map((link) => link.getAttribute("href")),
      otherCases: root.querySelectorAll(".use-case-detail__nav a").length,
    };
  });
  if (!detail) return [{ path, issue: "case page has no detail shell" }];
  if (detail.stylesheets === 0) failures.push({ path, issue: "case page loaded without the site stylesheet" });
  if (!detail.heading) failures.push({ path, issue: "case page has no heading on its stage" });
  if (!detail.videoFirst) failures.push({ path, issue: "the video does not open the page" });
  if (detail.videos !== 1 || !detail.poster || detail.src !== product.video) failures.push({ path, issue: "product video missing, unposted, or wrong", ...detail });
  if (detail.cues.length !== product.cues) failures.push({ path, issue: `expected ${product.cues} video cues`, found: detail.cues.length });
  if (detail.metrics !== 6 || detail.constraints !== 6) failures.push({ path, issue: "expected 6 metrics and 6 constraints", metrics: detail.metrics, constraints: detail.constraints });
  if (detail.captures !== product.captures) failures.push({ path, issue: `expected ${product.captures} app captures`, found: detail.captures });
  if (detail.misSized.length) failures.push({ path, issue: "capture width/height do not match the image", images: detail.misSized });
  if (detail.annotated !== 0) failures.push({ path, issue: "product page must not carry annotation markers", found: detail.annotated });
  if (!detail.links.includes(product.repo)) failures.push({ path, issue: "product page does not link its source", links: detail.links });
  if (product.catalog && !detail.links.includes(product.catalog)) failures.push({ path, issue: "plugin page does not link its Hermes Marketplace entry", links: detail.links });
  if (detail.otherCases !== ALL_CASES.length - 1) failures.push({ path, issue: `expected links to the other ${ALL_CASES.length - 1} cases`, found: detail.otherCases });

  // Media metadata is measured from the file itself, independent of the page:
  // every cue has to land inside the video.
  const media = await page.evaluate(async () => {
    const video = document.querySelector("[data-demoscene-video]");
    if (!video) return { ran: false, reason: "no video" };
    video.muted = true;
    if (video.readyState < 1) {
      const ready = await Promise.race([
        new Promise((resolve) => video.addEventListener("loadedmetadata", () => resolve(true), { once: true })),
        new Promise((resolve) => setTimeout(() => resolve(false), 8000)),
      ]);
      if (!ready) return { ran: false, reason: "metadata never loaded", diagnostics: { readyState: video.readyState, networkState: video.networkState, error: video.error?.code ?? null, h264: video.canPlayType('video/mp4; codecs="avc1.640020"'), src: video.currentSrc } };
    }
    return { ran: true, duration: video.duration };
  });
  if (!media.ran) {
    failures.push({ path, issue: "product video metadata did not load", reason: media.reason, diagnostics: media.diagnostics });
  } else if (!(detail.cues.length && detail.cues[0] === 0 && detail.cues.every((at, i) => i === 0 || at > detail.cues[i - 1]) && detail.cues.at(-1) < media.duration)) {
    failures.push({ path, issue: "cues must start at 0, increase, and land inside the video", cues: detail.cues, duration: media.duration });
  }

  // Clicking a cue seeks the video to its scene and marks that cue current.
  const index = Math.min(4, detail.cues.length - 1);
  await page.locator("[data-demoscene-cue]").nth(index).click();
  await page.waitForTimeout(300);
  const seek = await page.evaluate(() => {
    const video = document.querySelector("[data-demoscene-video]");
    video.pause();
    return {
      time: video.currentTime,
      current: [...document.querySelectorAll("[data-demoscene-cue]")].findIndex((cue) => cue.getAttribute("aria-current") === "true"),
    };
  });
  const target = detail.cues[index];
  if (!(seek.time >= target - 0.05 && seek.time < target + 2)) failures.push({ path, issue: "cue did not seek the video to its scene", target, time: seek.time });
  if (seek.current !== index) failures.push({ path, issue: "the clicked cue is not marked as the scene on screen", expected: index, current: seek.current });

  // The plain captures open in the same viewer as the annotated ones.
  const trigger = page.locator(".use-case-demoscene__capture [data-use-case-lightbox]").first();
  const expectedCaption = await trigger.getAttribute("data-use-case-lightbox-caption");
  await trigger.click();
  const opened = await page.evaluate(() => {
    const lightbox = document.querySelector("[data-use-case-lightbox-root]");
    return {
      hidden: lightbox.hidden,
      src: lightbox.querySelector(".use-case-lightbox__image")?.getAttribute("src") || "",
      caption: lightbox.querySelector(".use-case-lightbox__caption")?.textContent || "",
    };
  });
  if (opened.hidden || !opened.src.includes("/images/use-cases/") || opened.caption !== expectedCaption) {
    failures.push({ path, issue: "capture viewer did not open with the capture metadata", ...opened });
  }
  await page.keyboard.press("Escape");
  return failures;
}

// Each case also has its own page, generated from the same data file. It has to
// carry that case's proof and its own viewer, and the home page has to reach it.
async function checkUseCasePages(origin) {
  const browser = await chromium.launch({
    ...chromiumOptions(),
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
  });
  const page = await context.newPage();
  const failures = [];

  try {
    for (const caseId of ALL_CASES) {
      const response = await page.goto(`${origin}/use-cases/${caseId}/`, { waitUntil: "load" });
      const status = response?.status() ?? 0;
      if (status >= 400) {
        failures.push({ path: `/use-cases/${caseId}/`, issue: "case page not served", status });
        continue;
      }
      if (PRODUCT_CASES[caseId]) {
        failures.push(...(await checkProductPage(page, caseId)));
        continue;
      }

      const detail = await page.evaluate(() => {
        const root = document.querySelector(".use-case-detail");
        if (!root) return null;
        const callouts = [...root.querySelectorAll(".use-case-showcase__marker")];
        return {
          metrics: root.querySelectorAll(".use-case-proof__metric").length,
          constraints: root.querySelectorAll(".use-case-proof__constraint").length,
          screenshots: root.querySelectorAll(".use-case-showcase__item").length,
          annotated: callouts.length,
          offFrame: callouts.filter((marker) => {
            const frame = marker.closest(".use-case-showcase__trigger").getBoundingClientRect();
            const box = marker.getBoundingClientRect();
            return box.left < frame.left - 2 || box.right > frame.right + 2
              || box.top < frame.top - 2 || box.bottom > frame.bottom + 2;
          }).length,
          markerOverlaps: (() => {
            let overlaps = 0;
            for (const item of root.querySelectorAll(".use-case-showcase__item")) {
              const boxes = [...item.querySelectorAll(".use-case-showcase__marker")].map((m) => m.getBoundingClientRect());
              for (let a = 0; a < boxes.length; a += 1) {
                for (let b = a + 1; b < boxes.length; b += 1) {
                  const x = Math.min(boxes[a].right, boxes[b].right) - Math.max(boxes[a].left, boxes[b].left);
                  const y = Math.min(boxes[a].bottom, boxes[b].bottom) - Math.max(boxes[a].top, boxes[b].top);
                  if (x > 1 && y > 1) overlaps += 1;
                }
              }
            }
            return overlaps;
          })(),
          legendMismatch: [...root.querySelectorAll(".use-case-showcase__item")].filter((item) => {
            const markers = [...item.querySelectorAll(".use-case-showcase__marker")].map((m) => m.textContent.trim());
            const legend = [...item.querySelectorAll(".use-case-showcase__legend-number")].map((n) => n.textContent.trim());
            return JSON.stringify(markers) !== JSON.stringify(legend);
          }).length,
          videos: root.querySelectorAll("video").length,
          poster: Boolean(root.querySelector("video")?.getAttribute("poster")),
          viewer: Boolean(document.querySelector("[data-use-case-lightbox-root]")),
          otherCases: [...root.querySelectorAll(".use-case-detail__nav a")].length,
          stylesheets: [...document.querySelectorAll('link[rel="stylesheet"]')].length,
          heading: root.querySelector("h1")?.textContent?.trim() || "",
        };
      });

      if (!detail) {
        failures.push({ path: `/use-cases/${caseId}/`, issue: "case page has no detail shell" });
        continue;
      }

      // The zoomed viewer must explain itself the same way the page does. A
      // bare image here would strand the numbered markers with no legend.
      const lightboxState = await page.evaluate(() => {
        const trigger = document.querySelector(".use-case-showcase__trigger");
        if (!trigger) return null;
        trigger.click();
        const root = document.querySelector("[data-use-case-lightbox-root]");
        if (!root || root.hidden) return { opened: false };
        const frame = root.querySelector(".use-case-lightbox__frame")?.getBoundingClientRect();
        const markers = [...root.querySelectorAll("[data-use-case-lightbox-markers] .use-case-showcase__marker")].map((marker) => {
          const box = marker.getBoundingClientRect();
          return {
            number: marker.textContent.trim(),
            x: frame ? ((box.left + box.width / 2 - frame.left) / frame.width) * 100 : -1,
            y: frame ? ((box.top + box.height / 2 - frame.top) / frame.height) * 100 : -1,
          };
        });
        const legend = [...root.querySelectorAll("[data-use-case-lightbox-legend] li .use-case-showcase__legend-number")].map((n) => n.textContent.trim());
        // Markers must sit on the capture, not off its edges.
        const strayed = markers.filter((marker) => marker.x < 0 || marker.x > 100 || marker.y < 0 || marker.y > 100).length;
        return { opened: true, markers, legend, strayed };
      });

      if (lightboxState && lightboxState.opened) {
        const numbers = lightboxState.markers.map((marker) => marker.number);
        if (JSON.stringify(numbers) !== JSON.stringify(lightboxState.legend)) {
          failures.push({ path: `/use-cases/${caseId}/`, issue: "zoomed view markers do not match its legend", markers: numbers, legend: lightboxState.legend });
        }
        if (lightboxState.strayed !== 0) {
          failures.push({ path: `/use-cases/${caseId}/`, issue: "zoomed view markers sit outside the capture", found: lightboxState.strayed });
        }
        if (lightboxState.markers.length === 0) {
          failures.push({ path: `/use-cases/${caseId}/`, issue: "zoomed view lost the capture annotations" });
        }
      } else if (lightboxState && !lightboxState.opened) {
        failures.push({ path: `/use-cases/${caseId}/`, issue: "screenshot viewer did not open" });
      }
      // A page rendered without the site layout carries no stylesheet at all.
      if (detail.stylesheets === 0) failures.push({ path: `/use-cases/${caseId}/`, issue: "case page loaded without the site stylesheet" });
      if (detail.metrics !== 6) failures.push({ path: `/use-cases/${caseId}/`, issue: "expected 6 metrics", found: detail.metrics });
      if (detail.constraints !== 6) failures.push({ path: `/use-cases/${caseId}/`, issue: "expected 6 constraints", found: detail.constraints });
      if (detail.screenshots < 6) failures.push({ path: `/use-cases/${caseId}/`, issue: "expected at least 6 screenshots", found: detail.screenshots });
      if (detail.annotated !== detail.screenshots * 2) {
        failures.push({ path: `/use-cases/${caseId}/`, issue: "expected two annotations per capture", found: detail.annotated, screenshots: detail.screenshots });
      }
      if (detail.offFrame !== 0) failures.push({ path: `/use-cases/${caseId}/`, issue: "annotations extend past their capture", found: detail.offFrame });
      if (detail.markerOverlaps !== 0) failures.push({ path: `/use-cases/${caseId}/`, issue: "markers overlap, so a number cannot be matched to its region", found: detail.markerOverlaps });
      if (detail.legendMismatch !== 0) failures.push({ path: `/use-cases/${caseId}/`, issue: "marker numbers do not match their legend lines", found: detail.legendMismatch });
      if (detail.videos !== 1 || !detail.poster) failures.push({ path: `/use-cases/${caseId}/`, issue: "runtime walkthrough missing", videos: detail.videos, poster: detail.poster });
      if (!detail.viewer) failures.push({ path: `/use-cases/${caseId}/`, issue: "case page has no screenshot viewer" });
      if (detail.otherCases !== ALL_CASES.length - 1) failures.push({ path: `/use-cases/${caseId}/`, issue: `expected links to the other ${ALL_CASES.length - 1} cases`, found: detail.otherCases });
      if (detail.heading.length === 0) failures.push({ path: `/use-cases/${caseId}/`, issue: "case page has no heading" });
    }

    // The viewer must work on a case page, not only in the carousel.
    await page.goto(`${origin}/use-cases/furnace/`, { waitUntil: "load" });
    const trigger = page.locator("[data-use-case-lightbox]").first();
    const expectedCaption = await trigger.getAttribute("data-use-case-lightbox-caption");
    await trigger.click();
    const opened = await page.evaluate(() => {
      const lightbox = document.querySelector("[data-use-case-lightbox-root]");
      return {
        hidden: lightbox.hidden,
        src: lightbox.querySelector(".use-case-lightbox__image")?.getAttribute("src") || "",
        caption: lightbox.querySelector(".use-case-lightbox__caption")?.textContent || "",
      };
    });
    if (opened.hidden || !opened.src.includes("/images/use-cases/") || opened.caption !== expectedCaption) {
      failures.push({ path: "/use-cases/furnace/", issue: "case page viewer did not open with the capture metadata", ...opened });
    }
    await page.keyboard.press("Escape");
    const closed = await page.evaluate(() => document.querySelector("[data-use-case-lightbox-root]").hidden);
    if (!closed) failures.push({ path: "/use-cases/furnace/", issue: "case page viewer did not close on Escape" });

    // The home page has to reach the case pages, not only the carousel.
    await page.goto(`${origin}/`, { waitUntil: "load" });
    // The apps are cards; each product is featured in its own band.
    const home = await page.evaluate(() => {
      const caseLink = (href) => /^\/use-cases\/[a-z0-9-]+\/$/.test(href || "");
      return {
        cards: [...document.querySelectorAll(".home-section .ui-card a")].map((link) => link.getAttribute("href")).filter(caseLink),
        bands: [...document.querySelectorAll("[data-home-demoscene]")].map((band) => ({
          id: band.dataset.homeProduct,
          links: [...band.querySelectorAll("a")].map((link) => link.getAttribute("href")),
          poster: Boolean(band.querySelector("img")?.getAttribute("src")),
        })),
      };
    });
    const apps = ALL_CASES.filter((id) => !PRODUCT_CASES[id]).map((id) => `/use-cases/${id}/`);
    if (JSON.stringify([...home.cards].sort()) !== JSON.stringify([...apps].sort())) {
      failures.push({ path: "/", issue: "home page cards do not link exactly the app case pages", found: home.cards });
    }
    if (JSON.stringify(home.bands.map((band) => band.id)) !== JSON.stringify(Object.keys(PRODUCT_CASES))) {
      failures.push({ path: "/", issue: "home page bands do not feature exactly the products, in order", found: home.bands.map((band) => band.id) });
    }
    for (const band of home.bands) {
      if (!band.links.length || !band.links.every((href) => href === `/use-cases/${band.id}/`) || !band.poster) {
        failures.push({ path: "/", issue: `home page does not feature ${band.id} with its poster`, band });
      }
    }

    // The hero opens the task chooser. Its first action must be reachable
    // without scrolling; the evaluation list states four facts with sources.
    const hero = await page.evaluate(() => {
      const cta = document.querySelector(".home-hero [data-home-primary-cta]");
      const box = cta?.getBoundingClientRect();
      const items = [...document.querySelectorAll("[data-home-evaluate] li")];
      return {
        href: cta?.getAttribute("href") || "",
        aboveFold: Boolean(box && box.width > 0 && box.bottom <= window.innerHeight),
        evaluateItems: items.length,
        unsourcedItems: items.filter((item) => !item.querySelector("a[href]")).length,
      };
    });
    if (hero.href !== "/docs/getting-started/") failures.push({ path: "/", issue: "hero primary action does not open the task chooser", href: hero.href });
    if (!hero.aboveFold) failures.push({ path: "/", issue: "hero primary action is below the first viewport" });
    if (hero.evaluateItems !== 4 || hero.unsourcedItems !== 0) failures.push({ path: "/", issue: "evaluation list must hold four linked facts", ...hero });
  } catch (error) {
    failures.push({ path: "/use-cases/<id>/", issue: "case page check threw", error: String(error) });
  }

  await context.close();
  await browser.close();
  return failures;
}

// Large-scale problems rank by score, hard violations first, then soft cost.
// Every expectation is recomputed from the raw evidence score strings, never
// from the summary the page renders. A solver that returned no plan has no
// score: it ranks last and its rows are empty slots, not bars.
function checkScaleProblem(problem, section) {
  const failures = [];
  const fail = (issue, extra = {}) => failures.push({ path: "/benchmarks/", issue: `${problem.benchmark_name} ${issue}`, ...extra });
  const evidence = JSON.parse(readFileSync("src/benchmarks/results.json", "utf8"));
  const outcomes = (evidence.scale_outcomes || []).filter((row) => row.benchmark_name === problem.benchmark_name);
  const excluded = (row) => {
    const result = evidence.results.find((item) => item.run_id === row.run_id && item.solver === row.solver &&
      item.instance === row.instance && item.time_limit_seconds === row.time_limit_seconds);
    return result.watchdog_killed || result.actual_time_seconds == null || result.actual_time_seconds > result.time_limit_seconds * 1.1;
  };
  const parse = (score) => (score ? score.split("/").map((part) => 0 - parseInt(part, 10)) : [Infinity, Infinity]);
  const number = (value) => value.toLocaleString("en-US");
  const instances = [...new Set(outcomes.map((row) => row.instance))].sort();
  if (instances.length === 0) fail("has no large-scale evidence rows");
  if (section.scale.length !== instances.length) {
    fail("does not render one score block per instance", { found: section.scale.length, expected: instances.length });
  }
  if (!/no published reference/i.test(section.referencesText)) fail("does not say it has no published reference values");
  const totals = new Map();
  for (const row of outcomes) {
    const [hard, soft] = parse(excluded(row) ? null : row.score);
    const total = totals.get(row.solver) || [0, 0];
    totals.set(row.solver, [total[0] + hard, total[1] + soft]);
  }
  const rank = [...totals]
    .sort((a, b) => a[1][0] - b[1][0] || a[1][1] - b[1][1] || a[0].localeCompare(b[0]))
    .map(([solver]) => solver);
  if (problem.solvers.join("|") !== rank.join("|")) fail("does not rank solvers by score", { found: problem.solvers, expected: rank });
  for (const instance of instances) {
    const block = section.scale.find((candidate) => candidate.instance === instance);
    if (!block) {
      fail(`is missing instance ${instance}`);
      continue;
    }
    const rows = outcomes.filter((row) => row.instance === instance).map((row) => {
      const [hard, soft] = parse(row.score);
      const values = row.score ? { hard_violations: hard, soft_cost: soft } : {};
      if (row.native.termination_status === "solution_returned" && "shifts" in row.native) values.assigned = row.native.shifts;
      else if ("unassigned_shifts" in row.native) values.assigned = row.native.shifts - row.native.unassigned_shifts;
      return { solver: row.solver, hard, soft, values, excluded: excluded(row) };
    }).sort((a, b) => {
      const hard = (r) => r.excluded ? Infinity : r.hard;
      const soft = (r) => r.excluded ? Infinity : r.soft;
      return hard(a) - hard(b) || soft(a) - soft(b) || a.solver.localeCompare(b.solver);
    });
    const order = rows.map((row) => row.solver).join("|");
    if (block.metrics.length === 0) fail(`${instance} draws no metric chart`);
    for (const metric of block.metrics) {
      if (metric.rows.map((row) => row.solver).join("|") !== order) {
        fail(`${instance} chart "${metric.id}" is not in score order`, { found: metric.rows.map((row) => row.solver) });
      }
      for (const rendered of metric.rows) {
        const value = rows.find((row) => row.solver === rendered.solver)?.values[metric.id];
        if (value === undefined) {
          if (rendered.value !== "—" || Number.isFinite(rendered.fill)) {
            fail(`${instance} chart "${metric.id}" draws a value for ${rendered.solver}, which returned no plan`, rendered);
          }
          if (!rendered.context) fail(`${instance} chart "${metric.id}" has no context for ${rendered.solver}`);
          continue;
        }
        const expected = number(value);
        if (rendered.value.replace(/ s$/, "") !== expected) {
          fail(`${instance} chart "${metric.id}" shows the wrong number for ${rendered.solver}`, { found: rendered.value, expected });
        }
        if (rendered.clipped) fail(`${instance} chart "${metric.id}" clips the number for ${rendered.solver}`);
        if (!Number.isFinite(rendered.fill) || rendered.painted <= 0.5) {
          fail(`${instance} chart "${metric.id}" has an invisible bar for ${rendered.solver}`, rendered);
        }
        if ((value === 0) !== rendered.zero) fail(`${instance} chart "${metric.id}" does not mark a measured zero for ${rendered.solver}`);
        if (!rendered.context) fail(`${instance} chart "${metric.id}" has no context for ${rendered.solver}`);
      }
    }
    if (block.table.map((row) => row.solver).join("|") !== order) {
      fail(`${instance} score table is not in score order`, { found: block.table.map((row) => row.solver) });
    }
    block.table.forEach((tr, index) => {
      const row = rows.find((candidate) => candidate.solver === tr.solver);
      const hardCell = Number.isFinite(row?.hard) ? number(row.hard) : "—";
      const expectedRank = row && !row.excluded && Number.isFinite(row.hard) ? String(index + 1) : "—";
      if (!row || tr.cells[0] !== expectedRank || tr.cells[2] !== hardCell) {
        fail(`${instance} score table shows the wrong rank or hard violations for ${tr.solver}`, { found: tr.cells });
      }
    });
  }
  return failures;
}

async function checkBenchmarksPage(origin) {
  const data = JSON.parse(readFileSync(benchmarksDataPath, "utf8"));
  const browser = await chromium.launch({
    ...chromiumOptions(),
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
  });
  const page = await context.newPage();
  const failures = [];

  try {
    await page.goto(`${origin}/benchmarks/`, { waitUntil: "load" });
    const raw = JSON.parse(readFileSync("src/benchmarks/results.json", "utf8"));
    if (data.ranking_policy !== "wall-110-v1" || !(await page.locator("main").innerText()).includes(data.ranking_policy)) {
      failures.push({ path: "/benchmarks/", issue: "Missing official wall-time policy" });
    }
    await checkComparison(page, data, raw);
    for (const problem of data.problems) {
      await page.locator(`.benchmark-picker [aria-controls="${problem.benchmark_name}"]`).click();
      const attempts = page.locator(`#${problem.benchmark_name} .benchmark-attempts`);
      await attempts.locator("summary").click();
      await attempts.locator('[name="budget"]').selectOption("");
      const results = raw.results.filter((row) => row.benchmark_name === problem.benchmark_name);
      await attempts.locator('[name="outcome"]').selectOption("flag");
      if (await attempts.locator("tbody tr:not([hidden])").count() !== results.filter(row => row.wall_time_over_limit).length) {
        failures.push({ path: "/benchmarks/", issue: `${problem.benchmark_name} diagnostic filter differs from evidence` });
      }
      await attempts.locator('[name="outcome"]').selectOption("");
      const late = results.filter((row) => row.watchdog_killed || row.actual_time_seconds == null ||
        row.actual_time_seconds > 1.1 * row.time_limit_seconds);
      const rows = attempts.locator("tbody tr:not([hidden])");
      const count = await rows.count();
      await attempts.locator('[name="timing"]').selectOption("excluded");
      const found = await rows.evaluateAll((items) => items.map((tr) => [...tr.cells].slice(0, 3).map((cell) => cell.textContent).join("|")));
      const expected = late.map((row) => `${row.instance}|${row.solver}|${row.time_limit_seconds} s`);
      if (count !== results.length || JSON.stringify(found.sort()) !== JSON.stringify(expected.sort())) {
        failures.push({ path: "/benchmarks/", issue: `${problem.benchmark_name} missing recorded or excluded attempts` });
      }
      await attempts.locator('[name="timing"]').selectOption("");
      await attempts.locator("summary").click();
    }
    // With scripts disabled every problem and budget must still be readable.
    await page.route("**/*", route => route.request().resourceType() === "script" ? route.abort() : route.continue());
    await page.reload({ waitUntil: "load" });
    for (const problem of data.problems) {
      await page.locator(`#${problem.benchmark_name} .benchmark-breakdown > summary`).click();
    }
    // Every budget readout must remain readable without ellipsis or clipping.
    for (const width of [1440, 1024, 390]) {
      await page.setViewportSize({ width, height: 1100 });
      const readouts = await page.evaluate(() => {
        const rows = [...document.querySelectorAll(".benchmark-chart__row")];
        return {
          rows: rows.length,
          invalid: rows.filter((row) => {
            const tracks = row.querySelectorAll(".benchmark-chart__track");
            const values = [...row.querySelectorAll(".benchmark-chart__value > span")];
            return values.length !== tracks.length || values.some((value) =>
              value.scrollWidth > value.clientWidth + 1 ||
              !/^\d+s\s/.test(value.textContent.trim())
            );
          }).length,
        };
      });
      if (!readouts.rows || readouts.invalid) {
        failures.push({ path: "/benchmarks/", width, issue: "chart budget values are clipped or unlabelled", ...readouts });
      }
    }
    await page.setViewportSize({ width: 1440, height: 1100 });
    // Measuring bar widths requires the browser to finish laying out the page.
    await page.waitForFunction(
      () => {
        const panels = document.querySelectorAll("figure.benchmark-chart");
        if (panels.length === 0) return false;
        return [...document.querySelectorAll(".benchmark-chart__bar:not(.benchmark-chart__bar--missing)")]
          .some((bar) => bar.getBoundingClientRect().width > 0.5);
      },
      null,
      { timeout: 10000 },
    );

    const rendered = await page.evaluate(() => ({
      stylesheets: [...document.querySelectorAll('link[rel="stylesheet"]')].length,
      bodyClasses: document.body.className,
      sections: [...document.querySelectorAll("section.benchmark-problem")].map((section) => ({
        id: section.id,
        heading: section.querySelector("h2")?.textContent.trim() || "",
        tables: [...section.querySelectorAll(".benchmark-table:not([data-scale-table]) table")].map((table) => ({
          budget: Number(table.closest(".benchmark-table").getAttribute("data-budget")),
          headers: [...table.querySelectorAll("thead th")].map((th) => th.textContent.trim()),
          solvers: [...table.querySelectorAll("tbody th[scope='row']")]
            .map((th) => th.childNodes[0]?.textContent.trim() || ""),
        })),
        rows: section.querySelectorAll(".benchmark-table:not([data-scale-table]) tbody tr").length,
        // Large-scale problems: one block per instance, metric bars plus a score table.
        scale: [...section.querySelectorAll("[data-benchmark-scale]")].map((block) => ({
          instance: block.dataset.benchmarkScale,
          metrics: [...block.querySelectorAll(".benchmark-scale__metric")].map((figure) => ({
            id: figure.dataset.metric,
            rows: [...figure.querySelectorAll(".benchmark-scale__row")].map((row) => {
              const bar = row.querySelector(".benchmark-scale__bar");
              const value = row.querySelector(".benchmark-scale__value");
              return {
                solver: row.dataset.solver,
                value: value?.textContent.trim() || "",
                clipped: value ? value.scrollWidth > value.clientWidth + 1 : true,
                context: row.querySelector(".benchmark-scale__context")?.textContent.trim() || "",
                fill: bar ? parseFloat(bar.style.getPropertyValue("--benchmark-bar-fill")) : NaN,
                painted: bar ? bar.getBoundingClientRect().width : 0,
                zero: bar ? bar.classList.contains("benchmark-scale__bar--zero") : false,
              };
            }),
          })),
          table: [...block.querySelectorAll("[data-scale-table] tbody tr")].map((tr) => ({
            solver: tr.querySelector("th[scope='row']")?.childNodes[0]?.textContent.trim() || "",
            cells: [...tr.querySelectorAll("td")].map((td) => td.textContent.trim()),
          })),
        })),
        provenance: Boolean(section.querySelector(".benchmark-provenance a[href*='commit']")),
        named: [...section.querySelectorAll(".benchmark-solvers a[data-solver]")].map((link) => ({
          solver: link.dataset.solver,
          name: link.textContent.trim(),
          href: link.getAttribute("href") || "",
        })),
        provenance: section.querySelector(".benchmark-provenance")?.textContent || "",
        completed: section.querySelector("time")?.getAttribute("datetime") || "",
        referencesText: section.querySelector(".benchmark-references")?.textContent || "",
        // Two charts per problem, each with a row per solver and one bar per
        // tested budget. A bar whose fill is unset renders as zero-length at
        // every width, which is indistinguishable from a measured zero.
        charts: [...section.querySelectorAll("figure.benchmark-chart")].map((figure) => ({
          caption: figure.querySelector("h3")?.textContent.trim() || "",
          solvers: [...figure.querySelectorAll(".benchmark-chart__row")]
            .map((row) => row.querySelector(".benchmark-chart__label")?.textContent.trim() || ""),
          // An empty panel must carry its reason in prose, or the reader is
          // left to guess why a comparison is missing.
          qualityContexts: figure.querySelector("h3")?.textContent.trim() === "Mean gap to reference"
            ? [...figure.querySelectorAll(".benchmark-chart__row")].map((row) => ({
              solver: row.querySelector(".benchmark-chart__label")?.textContent.trim(),
              budget: Number(row.closest(".benchmark-chart__budget").dataset.budget),
              text: row.querySelector(".benchmark-chart__context")?.textContent.replace(/\s+/g, " ").trim() || "",
              visible: Boolean(row.querySelector(".benchmark-chart__context")?.getBoundingClientRect().height),
            })) : [],
          captionReason: (figure.querySelector("figcaption p")?.textContent.trim() || "").length > 40,
          rows: figure.querySelectorAll(".benchmark-chart__row").length,
          bars: figure.querySelectorAll(".benchmark-chart__bar").length,
          missing: figure.querySelectorAll(".benchmark-chart__bar--missing").length,
          unfilled: [...figure.querySelectorAll(".benchmark-chart__bar:not(.benchmark-chart__bar--missing)")]
            .filter((bar) => {
              const declared = bar.style.getPropertyValue("--benchmark-bar-fill");
              return !declared || !Number.isFinite(parseFloat(declared));
            }).length,
          painted: [...figure.querySelectorAll(".benchmark-chart__bar:not(.benchmark-chart__bar--missing)")]
            .filter((bar) => bar.getBoundingClientRect().width > 0.5).length,
          // A measured zero must be marked so it is drawn at a visible width:
          // a solver that failed every instance and a solver that was never run
          // must not render identically.
          firstGates: [...figure.querySelectorAll("[data-benchmark-first-gate]")].map((bar) => ({
            solver: bar.closest(".benchmark-chart__row").querySelector(".benchmark-chart__label").textContent.trim(),
            budget: Number(bar.closest(".benchmark-chart__budget").dataset.budget),
            count: Number(bar.dataset.benchmarkFirstGate),
          })),
          measuredZero: [...figure.querySelectorAll(".benchmark-chart__bar")]
            .filter((bar) => parseFloat(bar.style.getPropertyValue("--benchmark-bar-fill")) === 0).length,
          markedZero: figure.querySelectorAll(".benchmark-chart__bar--zero").length,
          swatches: section.querySelectorAll(".benchmark-charts__legend-item").length,
        })),
      })),
      unavailableHeadings: [...document.querySelectorAll("section.benchmark-unavailable h2")]
        .map((heading) => heading.textContent.trim()),
    }));

    if (rendered.stylesheets === 0) {
      failures.push({ path: "/benchmarks/", issue: "page loaded without the site stylesheet" });
    }
    if (rendered.sections.length !== data.problems.length) {
      failures.push({
        path: "/benchmarks/",
        issue: `expected ${data.problems.length} problem sections`,
        found: rendered.sections.length,
      });
    }
    if (new Set(rendered.sections.map((section) => section.id)).size !== rendered.sections.length) {
      failures.push({ path: "/benchmarks/", issue: "a problem section id is duplicated" });
    }

    for (const problem of data.problems) {
      const section = rendered.sections.find((candidate) => candidate.id === problem.benchmark_name);
      if (!section) {
        failures.push({
          path: "/benchmarks/",
          issue: `publishable problem ${problem.benchmark_name} is not on the page`,
        });
        continue;
      }
      if (section.heading !== problem.title) {
        failures.push({
          path: "/benchmarks/",
          issue: `${problem.benchmark_name} shows the wrong heading`,
          found: section.heading,
          expected: problem.title,
        });
      }
      if (section.tables.length !== problem.time_limits_seconds.length) {
        failures.push({
          path: "/benchmarks/",
          issue: `${problem.benchmark_name} shows ${problem.time_limits_seconds.length} budgets`,
          found: section.tables.length,
        });
      }
      // Tables and charts share gate coverage and quality ranking.
      const expectedHeaders = [
        "Solver / tested version",
        "Feasible",
        "Mean gap",
        "Mean cost",
        "Runtime (feasible)",
        "Mean runtime",
        "Above 110%",
        "Errors",
        "Watchdog kills",
      ];
      for (const table of section.tables) {
        if (table.headers.join("|") !== expectedHeaders.join("|")) {
          failures.push({
            path: "/benchmarks/",
            issue: `${problem.benchmark_name} table columns do not follow feasibility then quality`,
            found: table.headers,
            expected: expectedHeaders,
          });
          break;
        }
      }
      // Every tested budget must contribute its own rows, derived from the run's
      // own summaries so adding a budget cannot pass by rendering an empty table.
      const expectedRows = problem.summaries.length;
      if (section.rows !== expectedRows) {
        failures.push({
          path: "/benchmarks/",
          issue: `${problem.benchmark_name} expected ${expectedRows} solver rows`,
          found: section.rows,
        });
      }
      if (!section.provenance) {
        failures.push({
          path: "/benchmarks/",
          issue: `${problem.benchmark_name} publishes results without run provenance`,
        });
      }
      // Every compared solver is named, with its project link.
      const named = section.named.map((entry) => entry.solver).sort().join("|");
      if (named !== [...problem.solvers].sort().join("|") || section.named.some((entry) => !entry.name || !entry.href.startsWith("https://"))) {
        failures.push({
          path: "/benchmarks/",
          issue: `${problem.benchmark_name} does not name every compared solver`,
          found: section.named,
          expected: problem.solvers,
        });
      }
      if (problem.additional_source && ![problem.additional_source.id, problem.additional_source.completed_at, problem.id, problem.completed_at].every((value) => section.provenance.includes(value))) {
        failures.push({ path: "/benchmarks/", issue: `${problem.benchmark_name} missing source run or timestamp` });
      }
      if (section.completed.slice(0, 10) !== (problem.comparison_date ?? problem.completed_at).slice(0, 10)) {
        failures.push({
          path: "/benchmarks/",
          issue: `${problem.benchmark_name} shows the wrong completion date`,
          found: section.completed,
          expected: problem.comparison_date ?? problem.completed_at,
        });
      }

      // Reference provenance must be stated, and the page must agree with the
      // imported catalogs: a gap whose reference is unstated is unauditable, and
      // a page claiming full coverage for a partly covered problem is wrong.
      const coverageText = (section.referencesText || "").replace(/\s+/g, " ");
      if (!coverageText) {
        failures.push({
          path: "/benchmarks/",
          issue: `${problem.benchmark_name} states no reference provenance`,
        });
      } else {
        if (problem.reference_present && problem.reference_covers_run) {
          if (!coverageText.includes(`all ${problem.instances} instances`)) {
            failures.push({
              path: "/benchmarks/",
              issue: `${problem.benchmark_name} reference coverage disagrees with the catalog`,
              found: coverageText.slice(0, 140),
              expected: `all ${problem.instances} instances`,
            });
          }
        } else if (problem.reference_present) {
          // State what the run could grade against, not the catalog's size: a
          // catalog holding values for tuples this run never selects covers
          // none of them, and quoting its size beside the instance count reads
          // as coverage the run does not have.
          const expected =
            `${problem.reference_covered_run_instances} of ${problem.instances}`;
          if (!coverageText.includes(expected)) {
            failures.push({
              path: "/benchmarks/",
              issue: `${problem.benchmark_name} reference coverage disagrees with what the run graded`,
              found: coverageText.slice(0, 140),
              expected,
            });
          }
          if (!/not in this set|not these|outside the published|does not select/i.test(coverageText)) {
            failures.push({
              path: "/benchmarks/",
              issue: `${problem.benchmark_name} does not say the run's instances are outside the published reference set`,
              found: coverageText.slice(0, 140),
            });
          }
        }
        if (problem.reference_present) {
          for (const source of problem.reference_sources) {
            if (!coverageText.includes(source.name)) {
              failures.push({
                path: "/benchmarks/",
                issue: `${problem.benchmark_name} does not name its reference source`,
                missing: source.name,
              });
            }
          }
          // A best-known bound must not be presented as a proven optimum.
          const onlyBounds =
            problem.reference_kinds.length === 1 &&
            problem.reference_kinds[0] === "best_known_upper_bound";
          if (onlyBounds && !/not proven optima/i.test(coverageText)) {
            failures.push({
              path: "/benchmarks/",
              issue: `${problem.benchmark_name} presents best known bounds without saying they are not optima`,
              found: coverageText.slice(0, 140),
            });
          }
        } else if (!/no published reference/i.test(coverageText)) {
          failures.push({
            path: "/benchmarks/",
            issue: `${problem.benchmark_name} has no references but does not say so`,
            found: coverageText.slice(0, 140),
          });
        }
      }

      if (problem.scale) {
        failures.push(...checkScaleProblem(problem, section));
        continue;
      }
      // Charts must cover the same solvers and budgets the tables do, in the
      // priority order: feasibility, earliest observed gate, then quality.
      // Both the count and the order are checked, so a
      // panel cannot be dropped or moved below a lower-priority one.
      const expectedBars = problem.solvers.length * problem.time_limits_seconds.length;
      const drawableGaps = problem.summaries.some((row) => Number(row.gap_percent) > 0);
      // Feasibility and first-gate counts always draw, including measured zero.
      // The quality panel is drawn only when the run holds a usable mean
      // gap, and states its absence in prose otherwise.
      const expectedCharts = 3;
      if (section.charts.length !== expectedCharts) {
        failures.push({
          path: "/benchmarks/",
          issue: `${problem.benchmark_name} should draw ${expectedCharts} chart panels`,
          found: section.charts.length,
        });
      }
      // The solvers themselves are ranked, not merely the columns: each chart
      // and table must read top to bottom in the page's stated priority order.
      // The expected order is recomputed here from the committed measurements,
      // not read from the file, so an importer bug cannot move both the page and
      // the expectation together. A rank that is present but wrong is worse than
      // no rank, because it reads as a considered ordering.
      const expectedRank = rankSolvers(problem);
      const pageRank = problem.solvers;
      if (pageRank.join("|") !== expectedRank.join("|")) {
        failures.push({
          path: "/benchmarks/",
          issue: `${problem.benchmark_name} ranked solvers ${JSON.stringify(pageRank)} but the measurements rank them ${JSON.stringify(expectedRank)}`,
        });
      }
      const chartRank = [...problem.time_limits_seconds].sort((a, b) => a - b)
        .flatMap((budget) => rankSolvers(problem, budget));
      for (const chart of section.charts) {
        if (chart.solvers.length > 0 && chart.solvers.join("|") !== chartRank.join("|")) {
          failures.push({
            path: "/benchmarks/",
            issue: `${problem.benchmark_name} chart "${chart.caption}" does not rank solvers by feasibility then quality`,
            found: chart.solvers,
            expected: chartRank,
          });
          break;
        }
      }
      for (const table of section.tables) {
        const tableRank = rankSolvers(problem, table.budget);
        if (table.solvers.length === 0 || table.solvers.join("|") !== tableRank.join("|")) {
          failures.push({
            path: "/benchmarks/",
            issue: `${problem.benchmark_name} ${table.budget}s table does not rank solvers by feasibility then quality`,
            found: table.solvers,
            expected: tableRank,
          });
          break;
        }
      }
      const qualityChart = section.charts.find((chart) => chart.caption === "Mean gap to reference");
      if (drawableGaps && qualityChart?.qualityContexts.length !== expectedBars) {
        failures.push({ path: "/benchmarks/", issue: `${problem.benchmark_name} missing quality coverage context` });
      }
      for (const context of qualityChart?.qualityContexts || []) {
        const row = problem.summaries.find((value) => value.solver === context.solver && value.budget === context.budget);
        const earlier = [...problem.time_limits_seconds].sort((a, b) => a - b).filter((budget) => budget < context.budget);
        const expected = `${row.feasible}/${row.total} feasible · ${row.quality_samples} gap samples` +
          (earlier.length ? ` Earlier feasibility: ${earlier.map((budget) => {
            const previous = problem.summaries.find((value) => value.solver === context.solver && value.budget === budget);
            return `${budget}s ${previous.feasible}/${previous.total}`;
          }).join(" · ")}` : "");
        if (!context.visible || context.text !== expected) {
          failures.push({ path: "/benchmarks/", issue: `${problem.benchmark_name} quality coverage context is missing or wrong`, context, expected });
        }
      }
      const gateChart = section.charts.find((chart) => chart.caption === "First feasible gate");
      const evidence = JSON.parse(readFileSync("src/benchmarks/results.json", "utf8"));
      const earliest = new Map();
      for (const row of evidence.results) {
        if (row.benchmark_name !== problem.benchmark_name || row.hard_feasible !== true || row.watchdog_killed ||
            row.actual_time_seconds == null || row.actual_time_seconds > 1.1 * row.time_limit_seconds) continue;
        const key = `${row.solver}|${row.instance}`;
        earliest.set(key, Math.min(earliest.get(key) ?? Infinity, row.time_limit_seconds));
      }
      if (!gateChart || gateChart.firstGates.length !== expectedBars) {
        failures.push({ path: "/benchmarks/", issue: `${problem.benchmark_name} missing first feasible gate counts` });
      } else {
        for (const value of gateChart.firstGates) {
          const count = [...earliest].filter(([key, gate]) => key.startsWith(`${value.solver}|`) && gate === value.budget).length;
          if (value.count !== count) failures.push({ path: "/benchmarks/", issue: `${problem.benchmark_name} wrong first feasible gate count`, value, expected: count });
        }
      }
      const expectedOrder = ["Feasible results", "First feasible gate", "Mean gap to reference"];
      const renderedOrder = section.charts.map((chart) => chart.caption);
      for (let i = 0; i < renderedOrder.length; i += 1) {
        if (renderedOrder[i] !== expectedOrder[i]) {
          failures.push({
            path: "/benchmarks/",
            issue: `${problem.benchmark_name} chart order does not follow feasibility then quality`,
            found: renderedOrder,
            expected: expectedOrder.slice(0, renderedOrder.length),
          });
          break;
        }
      }
      for (const chart of section.charts) {
        if (chart.rows === 0) {
          if (chart.bars !== 0 || chart.missing !== 0 || chart.painted !== 0) {
            failures.push({
              path: "/benchmarks/",
              issue: `${problem.benchmark_name} chart "${chart.caption}" is empty but still renders bars`,
              bars: chart.bars,
              missing: chart.missing,
              painted: chart.painted,
            });
          }
          continue;
        }
        if (chart.rows !== expectedBars) {
          failures.push({
            path: "/benchmarks/",
            issue: `${problem.benchmark_name} chart "${chart.caption}" expected ${expectedBars} budget-specific solver rows`,
            found: chart.rows,
          });
        }
        if (chart.bars !== expectedBars) {
          failures.push({
            path: "/benchmarks/",
            issue: `${problem.benchmark_name} chart "${chart.caption}" expected ${expectedBars} bars`,
            found: chart.bars,
          });
        }
        if (chart.unfilled !== 0) {
          failures.push({
            path: "/benchmarks/",
            issue: `${problem.benchmark_name} chart "${chart.caption}" has bars with no measurable fill`,
            found: chart.unfilled,
          });
        }
        if (chart.painted !== chart.bars - chart.missing) {
          failures.push({
            path: "/benchmarks/",
            issue: `${problem.benchmark_name} chart "${chart.caption}" has a measurement that renders at zero width`,
            painted: chart.painted,
            expected: chart.bars - chart.missing,
            missing: chart.missing,
          });
        }
        if (chart.markedZero !== chart.measuredZero) {
          failures.push({
            path: "/benchmarks/",
            issue: `${problem.benchmark_name} chart "${chart.caption}" has a measured zero that is drawn like a missing measurement`,
            measuredZero: chart.measuredZero,
            markedZero: chart.markedZero,
          });
        }
        if (chart.swatches !== problem.time_limits_seconds.length) {
          failures.push({
            path: "/benchmarks/",
            issue: `${problem.benchmark_name} legend does not name every tested budget`,
            found: chart.swatches,
          });
        }
      }
      // An empty quality panel is only honest if it says why it is empty.
      const emptyGapPanel = !drawableGaps && section.charts.some((chart) => chart.rows === 0);
      if (emptyGapPanel && !section.charts.some((chart) => chart.rows === 0 && chart.captionReason)) {
        failures.push({
          path: "/benchmarks/",
          issue: `${problem.benchmark_name} shows an empty quality panel without stating why`,
        });
      }
    }

    for (const problem of data.unavailable) {
      if (!rendered.unavailableHeadings.some((heading) => heading === problem.title)) {
        failures.push({
          path: "/benchmarks/",
          issue: `problem without a publishable run (${problem.id}) is not reported as unavailable`,
        });
      }
    }
    if (rendered.unavailableHeadings.length !== data.unavailable.length) {
      failures.push({
        path: "/benchmarks/",
        issue: "unavailable-problem headings do not match the imported data",
        found: rendered.unavailableHeadings,
      });
    }
  } catch (error) {
    failures.push({ path: "/benchmarks/", issue: "benchmarks page check threw", error: String(error) });
  }

  await context.close();
  await browser.close();
  return failures;
}

async function checkBenchmarksDocs(origin) {
  // The docs page is where a reader learns what a published gap was measured
  // against. It must carry the reference mechanism and the per-problem coverage,
  // and it must name the gate that keeps a hand-edited value from shipping.
  const browser = await chromium.launch({
    ...chromiumOptions(),
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
  });
  const page = await context.newPage();
  const failures = [];
  const path = "/docs/solverforge-bench/fair-comparison/";

  try {
    const response = await page.goto(`${origin}${path}`, { waitUntil: "load" });
    if (!response || response.status() !== 200) {
      failures.push({ path, issue: "docs page not served", status: response?.status() });
    }
    const rendered = await page.evaluate(() => ({
      stylesheets: [...document.querySelectorAll('link[rel="stylesheet"]')].length,
      text: document.body.innerText.replace(/\s+/g, " "),
    }));

    if (rendered.stylesheets === 0) {
      failures.push({ path, issue: "docs page loaded without the site stylesheet" });
    }
    for (const required of [
      "Official References",
      "make verify-reference-catalogs",
      "make load-reference-catalogs",
      "benchmark_reference_resolved",
      "proven optimum",
      "best known upper bound",
    ]) {
      if (!rendered.text.includes(required)) {
        failures.push({ path, issue: `docs page does not state the reference mechanism`, missing: required });
      }
    }
    // Coverage per problem must appear, and must state what the run could
    // actually grade against. The catalog's size is not that number: a catalog
    // holding values for tuples the selection never runs covers none of them,
    // and quoting its size beside the run's instance count reads as coverage.
    const data = JSON.parse(readFileSync(benchmarksDataPath, "utf8"));
    for (const problem of data.problems) {
      const expected = `${problem.reference_covered_run_instances} of ${problem.instances}`;
      if (!rendered.text.includes(expected)) {
        failures.push({
          path,
          issue: `docs page does not state ${problem.benchmark_name} reference coverage`,
          expected,
        });
      }
    }
  } catch (error) {
    failures.push({ path, issue: "benchmarks docs check threw", error: String(error) });
  }

  await context.close();
  await browser.close();
  return failures;
}

// Current versions come from the single pin file the Ruby gates compare with
// crates.io, so a rendered page and the source gates cannot disagree.
function releasePins() {
  const source = readFileSync(resolve("scripts/release_pins.rb"), "utf8");
  const pin = (crate) => {
    const match = source.match(new RegExp(`"${crate}" => "([0-9.]+)"`));
    if (!match) throw new Error(`scripts/release_pins.rb has no pin for ${crate}`);
    return match[1];
  };
  const cliRuntime = source.match(/CLI_SCAFFOLD_RUNTIME = "([0-9.]+)"/);
  if (!cliRuntime) throw new Error("scripts/release_pins.rb has no CLI_SCAFFOLD_RUNTIME");
  return { core: pin("solverforge"), cli: pin("solverforge-cli"), cliRuntime: cliRuntime[1], ui: pin("solverforge-ui"), maps: pin("solverforge-maps") };
}

async function checkReleaseDocs(origin) {
  const pins = releasePins();
  const browser = await chromium.launch(chromiumOptions());
  const page = await browser.newPage();
  const failures = [];
  const checks = [
    { path: "/docs/solverforge/", required: [`cargo add solverforge@=${pins.core}`, `These pages track solverforge ${pins.core}`, `solverforge-cli ${pins.cli} scaffolds solverforge ${pins.cliRuntime}; an app`] },
    { path: "/docs/solverforge/solver/configuration/", required: ["Bounded Clarke-Wright Savings", "savings_neighbors = 40", "savings_neighbors_fn", "\"auto\" (default)", "min(4, rayon::current_num_threads())", "min(N, rayon::current_num_threads(), 32)", "REPRODUCIBLE_RANDOM_SEED", "SnapshotAnalysisDisabled"] },
    { path: "/docs/solverforge/solver/local-search/", required: ["DiscardedSpeculative", "trajectory can depend on the evaluator count"] },
    { path: "/docs/solverforge/solver/construction/", required: ["Bounded Clarke-Wright savings", "savings_neighbors = 40", "EuclideanMetric"] },
    { path: "/docs/solverforge/modeling/list-variables/", required: ["type Metric = EuclideanMetric;", "DenseMatrix::new(distances, travel_times)", "savings_neighbors = 2", "vehicle 0: [4, 6, 5]", "savings_neighbors_fn"] },
    { path: "/docs/solverforge/solver/phases/", required: ["SolverTelemetry::phases", "every started phase in execution order"] },
    { path: "/docs/solverforge-cli/", required: [`solverforge-cli ${pins.cli} interface`, `Fresh scaffolds target solverforge ${pins.cliRuntime}`, "evaluates local search on up to four evaluators when its measurements say"] },
    { path: "/docs/solverforge-cli/getting-started/", required: [`CLI version: ${pins.cli}`, `SolverForge crate target ${pins.cliRuntime}`, "src/constraints/assemble.rs", "\"lifecycleState\":\"FAILED\"", "it does not compile the project"] },
    { path: "/docs/solverforge-python/", required: ["solverforge 0.8.2", "solverforge-py v0.8.2", "solverforge 0.32.2", "solverforge-ui 0.9.1", "parallel move evaluation"] },
    { path: "/docs/solverforge-python/modeling/", required: ["Entity Pinning", "planning_pin()", "planning_variable(pinning=True) is not supported", "mandatory planning work incomplete"] },
    { path: "/docs/solverforge-python/solving-and-runtime/", required: ["moves_speculative", "discarded_speculative", "phases", "GIL", "Callback Errors And Interrupts", "KeyboardInterrupt", "AttributeError", "SolverPanicPayload", "FAILED", "resolved_phase_plan", "problem_changes_applied", "No time limit is added for you", "score_director.constraint_provider"] },
    { path: "/blog/releases/2026/11/20/solverforge-python-0-8-x/", required: ["SolverForge Python 0.8.x follows solverforge 0.7.2", "solverforge 0.8.2", "never published", "macos-15", "resolved_phase_plan", "problem_changes_applied", "unknown constraint provider", "6776c18c76134b40ecc8a459c6d74fe771c49210", "10c1cdd58e43d24c6cff53edb719bb976fa18667"] },
    { path: "/blog/releases/2026/10/27/solverforge-python-0-7-x/", required: ["The current binding is solverforge 0.8.2 on core 0.32.2", "SolverForge Python 0.7.x follows solverforge 0.6.15", "32 evaluators", "releases the GIL", "phases", "discarded_speculative", "solverforge 0.7.2", "0.7.1", "KeyboardInterrupt", "previous hook"] },
    { path: "/docs/status-and-roadmap/", required: [`documentation tracks the solverforge ${pins.core} release`, "v0.32.2 points to e34828933d40a913afe2949fb914de24bab78e79", `cargo add solverforge installs ${pins.core}`, `The independently published CLI line is solverforge-cli ${pins.cli}`, "solverforge-furnace@4.0.5", "solverforge-orders@0.3.7", "solverforge-flightcrew@0.3.8", "solverforge-fleet@0.2.7", "solverforge-hospital@3.0.8", "solverforge-lessons@3.0.8", "solverforge-deliveries@3.0.9", "solverforge-fsr@3.0.9", "nine apps on solverforge 0.32.2", "solverforge-ev@0.1.2"] },
    { path: "/blog/releases/2026/11/09/solverforge-0-25-x/", required: ["solverforge 0.25.x follows solverforge 0.24.0", "termination_composition", "REPRODUCIBLE_RANDOM_SEED", "SearchBuilder::partitioner", "SnapshotAnalysisDisabled", "3115b4dd6b40bc72a472b042f5e6b665cb9720c7", "6069763dffdf57786b703f113e5d290f3695ed02", `The current core release is solverforge ${pins.core}`] },
    { path: "/blog/releases/2026/12/02/solverforge-0-32-x/", required: ["solverforge 0.32.x follows solverforge 0.31.5", "LoadBalance::loads()", "balance.load(&key)", "GroupEqualPlan", "all 22 zero-regression cases", "Cheaper list and route moves (0.32.1)", "Required construction finishes again (0.32.2)", "ad67d2e007b1823c3bb53cd6a526f5623720f8da", "savings_feasible_shared_by_metric_class", "PlanningSolution::is_entity_pinned"] },
    { path: "/blog/releases/2026/11/17/solverforge-0-31-x/", required: ["solverforge 0.31.x follows solverforge 0.30.1", "cargo add solverforge installed 0.31.5", "element_group_fn", "cascading_peers", "list_elements_remain_unassigned", "78889c3ff9fda158c70e6a1f67f8c7f0fdae922e", "a702c08aac207bd5e22763d7f70b1021efdccbb0149c8b82cd1c018ddf940b11", "bca2cb678098af308a3f3d8694bb101c179e5c1f", "eccea0c8e16f643ee2988ecc1ccfb0cdba1640e45091c6a4e781bac48d4b3c42", "17df8afcb440f3e52918ca4e2a9c62d26fd43cb4", "567755902b86d47c36a2025bbe80941ba1b25b83d94dcd7e984ae30c7f205440", "Required assignments placed one move at a time (0.31.5)", "source_strategy = \"contiguous\"", "SolverScope::remaining_time()", `solverforge-cli ${pins.cli} scaffolds ${pins.cliRuntime}`] },
    { path: "/blog/releases/2026/11/15/solverforge-0-30-x/", required: ["solverforge 0.30.x follows solverforge 0.29.0", "At publication cargo add solverforge installed 0.30.1", `The current core release is solverforge ${pins.core}`, "cascading_dependencies", "ebab46ba9595f52703b178b372b0281cecafaa22"] },
    { path: "/blog/releases/2026/11/14/solverforge-0-29-x/", required: ["solverforge 0.29.x follows solverforge 0.28.0", `The current core release is solverforge ${pins.core}`, "planning_id: Option<String>", "59672a2b579f4ee0bbb58054af42d085f7c71ace"] },
    { path: "/blog/releases/2026/11/14/solverforge-0-28-x/", required: ["solverforge 0.28.x follows solverforge 0.27.0", `The current core release is solverforge ${pins.core}`, "EntityRef::as_entity and EntityRef::with_display are removed", "d8acec768522a068f22556bd8c5288612d1b8bb0"] },
    { path: "/blog/releases/2026/12/21/solverforge-cli-4-4-x/", required: [`solverforge-cli ${pins.cli} was published on December 21, 2026`, `solverforge-cli ${pins.cli} targets solverforge ${pins.cliRuntime}`, "8f0542d0b4c875a2dbb013d8d3baec7734f1ea25", "generate semantics", "Float fields are refused"] },
    { path: "/blog/releases/2026/12/09/solverforge-cli-4-3-x/", required: ["solverforge-cli 4.3.1 was published on December 17, 2026", "Historical release note", "solverforge-cli 4.3.1 targets solverforge 0.32.2", "7d6acd5b00feb29a5b5b8ca2cb6283abe373db06", "BendableScore<1, 2>"] },
    { path: "/blog/releases/2026/11/18/solverforge-cli-4-1-4-2-x/", required: ["solverforge-cli 4.2.2 was published on November 21, 2026", "Historical release note", "bd0b5427cc985067a905d4a9361a9fc160429551", "9428468cd009bdea80fd24f0eaba9c79dcfd36cc", "8a5c3e206fcbcffb5c44f68b5b23f29d263c185d", "solverforge-cli 4.2.2 targets solverforge 0.31.2", "resolvedPhasePlan", "b0d2bf99006c581a144ccdcb9e71e672878dc5ae"] },
    { path: "/blog/releases/2026/11/13/solverforge-0-27-x/", required: ["solverforge 0.27.x follows solverforge 0.26.1", "At publication cargo add solverforge installed 0.27.0", `The current core release is solverforge ${pins.core}`, "type Metric = DenseMatrix;", "EuclideanMetric", "savings_neighbors = 40", "6ffcacabf117f9a5adf9abd4f4f96c01b9235859", "c8e84a99102b10b9237712d8742595e5634864c0ad088b7c28279581e253febe", "solverforge-cli 4.0.4 scaffolded 0.26.1 at the time"] },
    { path: "/blog/releases/2026/11/10/solverforge-0-26-x/", required: ["solverforge 0.26.x follows solverforge 0.25.1", "At publication cargo add solverforge installed 0.26.1", `The current core release is solverforge ${pins.core}`, "ScoreDirector::with_replicas", "share()", "720fdaded42f16a131cdb8820b624b407b275d5f", "Late acceptance keeps its score history (0.26.1)", "f3b41788e7519f3b707f8a9aa450fc545e0d5c08", "slapers", "solverforge-cli 4.0.4 scaffolds 0.26.1, and all eight worked use cases pinned it at publication"] },
    { path: "/blog/releases/2026/11/10/solverforge-cli-4-0-x/", required: ["solverforge-cli 4.0.4 was published on November 11, 2026", "solverforge-cli 4.0.4 targets solverforge 0.26.1; 4.0.0 and 4.0.1 target solverforge 0.25.1", "Historical release note", "src/constraints/assemble.rs", "super::<id>::constraint()", "5d879665ec375b154d72f00dfcadf8613216b159", "5f2cafaa09a1d27ca4a6aa37e829a42138a2ee07", "9a780eaf9d6a77bfb6f311ba943558faced14935", "21d405519c41bc773b3bc27ba1280ae0d29081f8", "bd43abb00a4079450b5b8275d0538b47a2da686e"] },
    { path: "/blog/releases/2026/11/09/solverforge-cli-3-9-x/", required: ["solverforge-cli 3.9.0 was published on November 9, 2026", "409 Conflict", "f33d836f", "Historical release note"] },
    { path: "/docs/solverforge/solver/termination/", required: ["No Hidden Time Limit", "termination_composition"] },
    { path: "/docs/solverforge/solver/local-search/", required: ["Default Policy", "Diversified Late Acceptance, history 400", "draw weight 1 against 4"] },
    { path: "/docs/solverforge/solver/construction/", required: ["Default Construction", "element_groups_declared", "list_elements_remain_unassigned", "time_budget_ms"] },
    { path: "/docs/solverforge/solver/phases/", required: ["Resolved Phase Plan", "telemetry.resolved_phase_plan"] },
    { path: "/docs/solverforge/constraints/score-analysis/", required: ["Constraint Matches", "Unavailable employee: -1hard/0soft [Shift 7]", "planning_id"] },
    { path: "/docs/solverforge/modeling/list-variables/", required: ["Element Groups", "Cascading Shadows Across Lists", "Joint Groups", "vehicle 0: [0, 6, 4, 5, 2, 1, 3]"] },
    { path: "/blog/releases/2026/11/01/solverforge-0-24-x/", required: ["solverforge 0.24.x follows solverforge 0.23.0", "weight_multiplier", "solver_toml"] },
    { path: "/blog/releases/2026/11/03/solverforge-cli-3-8-x/", required: ["solverforge-cli 3.8.3 was published on November 7, 2026", "Windows failed", "BendableScore", "rmcp 3.9.0"] },
    { path: "/blog/releases/2026/11/06/solverforge-maps-2-2-2-3-x/", required: ["Historical release note", "solverforge-maps 2.3.4 was published on November 18, 2026", "compute_matrix_with_access", "StreetRun", "motorway_link"] },
    { path: "/blog/releases/2026/11/21/solverforge-maps-2-5-x/", required: [`solverforge-maps ${pins.maps} was published on November 21, 2026`, "RoadNetwork::load_or_fetch_for()", "TravelMode::ALL", "oneway:bicycle=no"] },
    { path: "/blog/releases/2026/11/21/solverforge-maps-2-4-x/", required: ["Historical release note", "solverforge-maps 2.4.0 was published on November 21, 2026", "RoadNetwork::slowed()", "SlowdownError", "RoadClass::Other"] },
    { path: "/blog/releases/2026/11/07/solverforge-ui-0-9-x/", required: [`solverforge-ui ${pins.ui} was published on November 7, 2026`, "dashArray"] },
    { path: "/docs/solverforge-maps/routing/", required: ["Read the Streets Along a Route", "Snap by Itinerary Role", "SnapAccess::Both", "Measure Travel at Busy Times"] },
    { path: "/blog/releases/2026/11/03/solverforge-usecases-3-0/", required: ["solverforge-hospital@3.0.0", "solverforge-hospital@3.0.1", "solverforge-hospital@3.0.2", "solverforge-furnace@4.0.0", "solverforge-hospital@3.0.3", "solverforge-furnace@4.0.1", "November 10 releases: solverforge 0.26.0", "November 11 releases: solverforge 0.26.1", "November 18 releases: solverforge 0.31.2", "December 9 releases: solverforge 0.32.1", "December 10 releases: solverforge 0.32.2", "solverforge-orders@0.3.7", "solverforge-ev@0.1.0", "the bundle gained a ninth app", "solverforge-flightcrew@0.3.5", "changeover_gap instead of changeoverGap", "weightMultiplier", "make install-e2e"] },
    { path: "/docs/solverforge-cli/configuration/", required: ["move_thread_count.count 4", "RAYON_NUM_THREADS", "32", "auto", "none"] },
    { path: "/docs/solverforge-cli/project-anatomy/", required: ["phases", "movesSpeculative", "discarded_speculative", "resolvedPhasePlan", "src/constraints/assemble.rs", "Module Roots Hold Declarations Only"] },
    { path: "/blog/releases/2026/10/27/solverforge-cli-3-7-x/", required: ["solverforge-cli 3.7.1", "solverforge 0.23.0", "phases", "movesSpeculative", "Windows failed", "test_new_creates_neutral_project_files"] },
    { path: "/blog/releases/2026/09/27/solverforge-usecases-repository-apps/", required: ["October 27 (core 0.23.0)", "solverforge-furnace@2.0.7", "solverforge-orders@0.2.0", "solverforge-flightcrew@0.2.0", "movesSpeculative", "discarded_speculative", "does not make that pull interruptible"] },
    ...[
      ["hospital", "3.0.8", "0.32.2"], ["lessons", "3.0.8", "0.32.2"],
      ["deliveries", "3.0.9", "0.32.2"], ["fsr", "3.0.9", "0.32.2"],
    ].map(([app, version, runtime]) => ({
      path: `/docs/getting-started/solverforge-${app}-use-case/`,
      required: [`solverforge-${app}@${version}`, `solverforge ${runtime}`],
    })),
    { path: "/blog/releases/2026/10/27/solverforge-0-23-x/", required: ["solverforge 0.23.x follows solverforge 0.22.0", "32 evaluators", "macOS failed", "integration tests were skipped"] },
  ];
  try {
    const lookups = [
      ["PORT", "/docs/solverforge-cli/operations-commands/#solverforge-connect"],
      ["best_score_limit", "/docs/solverforge/solver/termination/#omitted-phases-require-an-effective-limit"],
      ["element_owner_fn", "/docs/solverforge/modeling/precedence/"],
      ["unsafeHtml", "/docs/solverforge-ui/components/#unsafe-html-apis"],
      ["uc-ev", "/docs/getting-started/solverforge-ev-use-case/"],
      ["Van loading sample", "/use-cases/solverforge-studio/manual/check-and-repair/"],
      ["0.19.9", "/blog/releases/2026/07/17/solverforge-0-19-x/"],
    ];
    for (const [query, expected] of lookups) {
      await page.goto(`${origin}/search/?q=${encodeURIComponent(query)}`);
      const links = page.locator("[data-search-mode=page] [data-search-result]");
      await links.first().waitFor();
      const hits = await links.evaluateAll(nodes => nodes.slice(0, 3).map(a => a.getAttribute("href")));
      if (!hits.some(href => href.startsWith(expected))) failures.push({ query, expected, hits });
    }
    const sections = JSON.parse(readFileSync(new URL("./fixtures/reading-sections.json", import.meta.url)));
    for (const { path, required } of checks) {
      const response = await page.goto(`${origin}${path}`, { waitUntil: "load" });
      if (response?.status() !== 200) {
        failures.push({ path, issue: "release documentation not served", status: response?.status() });
      }
      const status = path === "/docs/status-and-roadmap/";
      if (status) await page.locator("#release-records + details summary").click();
      let text = await page.locator("main").innerText();
      const parts = status ? [] : sections[`src${path.slice(0, -1)}.md`] || [];
      for (const part of parts) {
        const route = part.slice(3).replace(/\.md$/, "/");
        if (!(await page.locator(`main a[href^="${route}"]`).count())) failures.push({ path, issue: `missing link to ${route}` });
        const section = await browser.newPage();
        const result = await section.goto(`${origin}${route}`);
        if (result?.status() !== 200) failures.push({ path: route, issue: "missing chapter" });
        text += ` ${await section.locator("main").innerText()}`;
        await section.close();
      }
      text = text.replace(/\s+/g, " ");
      for (const sentence of required) {
        if (!text.includes(sentence)) failures.push({ path, issue: "release contract missing", expected: sentence });
      }
    }
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      const path = "/docs/solverforge-python/solving-and-runtime/#callback-errors-and-interrupts";
      await page.goto(`${origin}${path}`, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      const bounds = await page.evaluate(() => ({
        headingTop: document.getElementById("callback-errors-and-interrupts").getBoundingClientRect().top,
        headerBottom: document.querySelector(".site-header").getBoundingClientRect().bottom,
      }));
      if (bounds.headingTop < bounds.headerBottom) {
        failures.push({ path, width, issue: "callback-error heading hidden behind sticky header", ...bounds });
      }
    }
  } finally {
    await browser.close();
  }
  return failures;
}

async function checkDocsSidebarActive(origin) {
  const browser = await chromium.launch({
    ...chromiumOptions(),
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
  });
  const page = await context.newPage();
  const failures = [];
  const checks = [
    {
      path: "/docs/getting-started/solverforge-deliveries-use-case/#solver-policy",
      expected: [
        ["Getting Started", "/docs/getting-started/"],
        ["SolverForge Deliveries Use Case", "/docs/getting-started/solverforge-deliveries-use-case/"],
        ["Solver Policy", "/docs/getting-started/solverforge-deliveries-use-case/#solver-policy"],
      ],
    },
    {
      path: "/docs/getting-started/solverforge-deliveries-use-case/#runtime-and-browser-behavior",
      expected: [
        ["Getting Started", "/docs/getting-started/"],
        ["SolverForge Deliveries Use Case", "/docs/getting-started/solverforge-deliveries-use-case/"],
        ["Runtime", "/docs/getting-started/solverforge-deliveries-use-case/#runtime-and-browser-behavior"],
      ],
    },
  ];

  for (const check of checks) {
    await page.goto(`${origin}${check.path}`, { waitUntil: "load" });
    const active = await page.evaluate(() => [...document.querySelectorAll("nav.docs-sidebar li.docs-sidebar__item.is-active > a.docs-sidebar__link")]
      .map((link) => [link.textContent.trim(), link.getAttribute("href")]));

    for (const expected of check.expected) {
      if (!active.some(([title, href]) => title === expected[0] && href === expected[1])) {
        failures.push({ path: check.path, expected, active });
      }
    }
  }

  await context.close();
  await browser.close();
  return failures;
}

if (!existsSync(outputDir)) {
  throw new Error("Missing output/. Run `make build` first.");
}

const paths = pagePaths();
const staleCopy = checkStaleCopy();
// The About page carries the brand film beside the story of the name. Its
// source and poster are pinned, and its duration is measured from the file so
// a missing or truncated encode fails instead of rendering an empty frame.
async function checkBrandFilm(origin) {
  const browser = await chromium.launch(chromiumOptions());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const path = "/about/";
  const failures = [];
  try {
    await page.goto(`${origin}${path}`, { waitUntil: "load" });
    const film = await page.evaluate(async () => {
      const figures = document.querySelectorAll("[data-brand-film]");
      const video = figures[0]?.querySelector("video");
      if (!video) return { figures: figures.length, ran: false, reason: "no video" };
      const heading = [...document.querySelectorAll(".prose h2")].find((h) => h.textContent.trim() === "Where the Name Comes From");
      video.muted = true;
      if (video.readyState < 1) {
        const ready = await Promise.race([
          new Promise((resolve) => video.addEventListener("loadedmetadata", () => resolve(true), { once: true })),
          new Promise((resolve) => setTimeout(() => resolve(false), 8000)),
        ]);
        if (!ready) return { figures: figures.length, ran: false, reason: "metadata never loaded", networkState: video.networkState, error: video.error?.code ?? null };
      }
      return {
        figures: figures.length,
        ran: true,
        src: video.querySelector("source")?.getAttribute("src") || "",
        poster: video.getAttribute("poster") || "",
        duration: video.duration,
        underHeading: Boolean(heading && heading.compareDocumentPosition(figures[0]) & Node.DOCUMENT_POSITION_FOLLOWING),
      };
    });
    if (film.figures !== 1) failures.push({ path, issue: "expected exactly one brand film", found: film.figures });
    if (!film.ran) {
      failures.push({ path, issue: "brand film did not load", ...film });
    } else {
      if (film.src !== "/videos/brand/the-serio-and-the-forge.mp4") failures.push({ path, issue: "unexpected brand film source", src: film.src });
      if (film.poster !== "/images/brand/the-serio-and-the-forge-poster.png") failures.push({ path, issue: "brand film poster missing or wrong", poster: film.poster });
      if (!(Math.abs(film.duration - 107.5) < 1)) failures.push({ path, issue: "brand film duration is not the full 1:47 cut", duration: film.duration });
      if (!film.underHeading) failures.push({ path, issue: "brand film is not under the story of the name" });
    }
  } catch (error) {
    failures.push({ path, issue: "brand film check threw", error: String(error) });
  }
  await browser.close();
  return failures;
}

// The SolverForge Studio docs, used as a reader would: each model's
// constraints page folds every constraint the engine scores into a card that a
// click opens to its explanation, a link to one opens it in a fresh page, its
// search narrows the model's rules, its data page documents every table, and
// the section's search lists nothing until typed, then finds "Rest between
// shifts" from "rst btwn" and opens its explanation.
async function checkStudioDocs(origin) {
  const data = JSON.parse(readFileSync("src/_data/studio.json", "utf8"));
  const browser = await chromium.launch(chromiumOptions());
  const failures = [];
  const ready = (page) => page.waitForSelector("[data-studio-ready]", { timeout: 8000 }).then(() => true, () => false);
  try {
    for (const model of data.models) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
      const base = `/docs/solverforge-studio/${model.id}/`;
      const path = `${base}constraints/`;
      await page.goto(`${origin}${path}`, { waitUntil: "load" });
      if (!(await ready(page))) {
        failures.push({ path, issue: "constraints page never initialised" });
        await page.close();
        continue;
      }
      const cards = await page.evaluate(() => [...document.querySelectorAll("details.studio-card")].map((c) => ({
        id: c.id,
        name: c.querySelector(".studio-card__name").textContent,
        open: c.open,
      })));
      const names = cards.map((c) => c.name).sort();
      const expected = model.constraints.map((c) => c.name).sort();
      if (JSON.stringify(names) !== JSON.stringify(expected)) failures.push({ path, issue: "cards are not the engine's constraints", shown: names.length, expected: expected.length });
      if (cards.some((c) => c.open)) failures.push({ path, issue: "a card is open before it is clicked" });
      const empty = [];
      for (let i = 0; i < cards.length; i += 1) {
        const card = page.locator("details.studio-card").nth(i);
        await card.locator("summary").click();
        const text = await card.evaluate((c) => (c.open ? c.querySelector(".studio-card__body").innerText : ""));
        if (!/Reads:/.test(text) || !/Cost:/.test(text) || !/Example:/.test(text) || text.length < 150) empty.push(cards[i].name);
      }
      if (empty.length) failures.push({ path, issue: "clicking these cards shows no full explanation", rules: empty.slice(0, 5), count: empty.length });
      const first = model.constraints[0].name;
      await page.fill("[data-studio-query]", first);
      const found = await page.evaluate(() => [...document.querySelectorAll("details.studio-card")].filter((c) => !c.hidden).map((c) => c.querySelector(".studio-card__name").textContent));
      if (found[0] !== first || found.length >= cards.length) failures.push({ path, issue: "search does not put the named rule first and narrow the list", query: first, top: found.slice(0, 3) });
      await page.close();
      const target = cards[Math.floor(cards.length / 2)];
      const deep = await browser.newPage({ viewport: { width: 390, height: 1000 } });
      await deep.goto(`${origin}${path}#${target.id}`, { waitUntil: "load" });
      await ready(deep);
      await deep.waitForTimeout(200);
      const landed = await deep.evaluate((id) => {
        const card = document.getElementById(id);
        if (!card) return null;
        const r = card.getBoundingClientRect();
        return { open: card.open, top: r.top, inView: r.top >= 0 && r.top < window.innerHeight, overflow: document.documentElement.scrollWidth > window.innerWidth };
      }, target.id);
      if (!landed || !landed.open || !landed.inView) failures.push({ path: `${path}#${target.id}`, issue: "a link to a constraint does not open it in view", landed });
      if (landed?.overflow) failures.push({ path, issue: "constraints page overflows a phone screen" });
      await deep.close();
      const dataPage = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
      await dataPage.goto(`${origin}${base}data/`, { waitUntil: "load" });
      const tables = await dataPage.locator(".studio-table--fields").count();
      if (tables !== model.tables.length) failures.push({ path: `${base}data/`, issue: "data page does not document every table", tables, expected: model.tables.length });
      await dataPage.close();
    }
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
    const path = "/docs/solverforge-studio/";
    await page.goto(`${origin}${path}`, { waitUntil: "load" });
    if (!(await ready(page))) {
      failures.push({ path, issue: "constraint search never initialised" });
    } else {
      if ((await page.locator(".studio-search .studio-hit").count()) !== 0) failures.push({ path, issue: "search lists constraints before anything is typed" });
      await page.fill("[data-studio-search] [data-studio-query]", "rst btwn");
      const top = await page.locator(".studio-search .studio-hit a").first();
      const name = await top.textContent();
      if (!name.startsWith("Rest between shifts")) failures.push({ path, issue: "fuzzy search does not rank Rest between shifts first for 'rst btwn'", top: name });
      await top.click();
      await page.waitForLoadState("load");
      await ready(page);
      await page.waitForTimeout(200);
      const opened = await page.evaluate(() => {
        const card = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        return card ? { open: card.open, name: card.querySelector(".studio-card__name")?.textContent } : null;
      });
      if (!opened?.open || !opened.name?.startsWith("Rest between shifts")) failures.push({ path, issue: "a search result does not open its explanation", opened });
    }
    const article = "/blog/technical/2026/12/17/the-101st-crate/";
    await page.goto(`${origin}${article}`);
    for (const view of ["chat", "code", "models", "loads", "preview", "roster", "compare", "milan", "timeline"]) {
      const image = page.locator(`article figure img[src="/images/use-cases/studio-${view}.webp"]`);
      if (await image.count() !== 1 || !(await image.evaluate(async (img) => {
        await img.decode().catch(() => {});
        return img.naturalWidth > 0 && img.alt.trim() && img.closest("a")?.href === img.src &&
          !!img.closest("figure").querySelector("figcaption")?.textContent.trim();
      }))) failures.push({ path: article, issue: "missing or broken Studio screenshot", view });
    }
    for (const file of ["pool.lp", "without-15.lp", "fleet25.lp"]) {
      if (await page.locator(`a[href="/experiments/studio/${file}"]`).count() !== 1) {
        failures.push({ path: article, issue: "missing route experiment", file });
      }
    }
    await page.goto(`${origin}${path}`);
    const example = page.locator("[data-crate-case]");
    if (!(await example.isVisible())) {
      failures.push({ path, issue: "dispatch example did not initialize" });
    } else {
      const vans = example.locator("select");
      for (const [a, b, verdict] of [["2", "2", "15 min"], ["2", "3", "9 min"], ["3", "2", "6 min"], ["3", "3", "Infeasible"]]) {
        await vans.first().selectOption(a);
        await vans.last().selectOption(b);
        const output = await example.locator("output").textContent();
        const cells = await page.locator(".crate-selected td").allTextContents();
        if (cells[0] !== a || cells[1] !== b || cells[4] !== verdict || !output.includes(`Original: ${verdict}.`)) {
          failures.push({ path, issue: "dispatch result mismatch", a, b, output, cells });
        }
      }
    }
    await page.close();
  } catch (error) {
    failures.push({ path: "/docs/solverforge-studio/", issue: "studio docs check threw", error: String(error) });
  }
  await browser.close();
  return failures;
}

// The describe, solve, repair session video: the full player with its scene
// list on the Agent Skill page, and the plain player under the home hero. The
// source, poster, and cue count are pinned here, the duration is measured from
// the file, and clicking a scene has to move the video there.
const SESSION_VIDEO = {
  video: "/videos/demos/solverforge-describe-solve-repair.mp4",
  poster: "/images/demos/solverforge-describe-solve-repair-poster.png",
  duration: 212,
  cues: 9,
  docs: "/docs/solverforge-cli/agent-skill/",
};

async function checkSessionVideo(origin) {
  const browser = await chromium.launch(chromiumOptions());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const failures = [];
  const solverTiming = "Once the app is built and running, its solver finds the first feasible plan in 153 ms.";
  const checkTiming = async (selector, path) => {
    const surface = page.locator(selector);
    const caption = (await surface.innerText()).replace(/\s+/g, " ");
    const label = (await surface.locator("video").getAttribute("aria-label") || "").replace(/\s+/g, " ");
    if (!caption.includes(solverTiming) || !label.includes(solverTiming)) {
      failures.push({ path, issue: "153 ms must describe the solver after the app is built and running", caption, label });
    }
  };
  let path = SESSION_VIDEO.docs;
  try {
    await page.goto(`${origin}${path}`, { waitUntil: "load" });
    const stage = await page.evaluate(async () => {
      const stages = document.querySelectorAll("[data-demoscene]");
      const video = stages[0]?.querySelector("[data-demoscene-video]");
      if (!video) return { stages: stages.length, ran: false, reason: "no video" };
      const heading = document.querySelector("h2#watch-one-session");
      const quickStart = document.querySelector("h2#quick-start");
      video.muted = true;
      if (video.readyState < 1) {
        const ready = await Promise.race([
          new Promise((resolve) => video.addEventListener("loadedmetadata", () => resolve(true), { once: true })),
          new Promise((resolve) => setTimeout(() => resolve(false), 8000)),
        ]);
        if (!ready) return { stages: stages.length, ran: false, reason: "metadata never loaded", readyState: video.readyState, networkState: video.networkState, error: video.error?.code ?? null, h264: video.canPlayType('video/mp4; codecs="avc1.640028"') };
      }
      return {
        stages: stages.length,
        ran: true,
        src: video.querySelector("source")?.getAttribute("src") || "",
        poster: video.getAttribute("poster") || "",
        duration: video.duration,
        cues: [...stages[0].querySelectorAll("[data-demoscene-cue]")].map((cue) => Number(cue.dataset.demosceneCue)),
        beforeQuickStart: Boolean(heading && quickStart && (heading.compareDocumentPosition(stages[0]) & Node.DOCUMENT_POSITION_FOLLOWING) && (stages[0].compareDocumentPosition(quickStart) & Node.DOCUMENT_POSITION_FOLLOWING)),
      };
    });
    if (stage.stages !== 1) failures.push({ path, issue: "expected exactly one session video player", found: stage.stages });
    if (stage.stages === 1) await checkTiming("[data-demoscene]", path);
    if (!stage.ran) {
      failures.push({ path, issue: "session video did not load", ...stage });
    } else {
      if (stage.src !== SESSION_VIDEO.video) failures.push({ path, issue: "unexpected session video source", src: stage.src });
      if (stage.poster !== SESSION_VIDEO.poster) failures.push({ path, issue: "session video poster missing or wrong", poster: stage.poster });
      if (!(Math.abs(stage.duration - SESSION_VIDEO.duration) < 1)) failures.push({ path, issue: "session video is not the full 3:32 cut", duration: stage.duration });
      if (stage.cues.length !== SESSION_VIDEO.cues) failures.push({ path, issue: `expected ${SESSION_VIDEO.cues} scenes`, found: stage.cues.length });
      if (!(stage.cues[0] === 0 && stage.cues.every((at, i) => i === 0 || at > stage.cues[i - 1]) && stage.cues.at(-1) < stage.duration)) {
        failures.push({ path, issue: "scenes must start at 0, increase, and land inside the video", cues: stage.cues, duration: stage.duration });
      }
      if (!stage.beforeQuickStart) failures.push({ path, issue: "session video is not under Watch One Session, before Quick Start" });

      const index = Math.min(6, stage.cues.length - 1);
      await page.locator("[data-demoscene] [data-demoscene-cue]").nth(index).click();
      await page.waitForTimeout(300);
      const seek = await page.evaluate(() => {
        const video = document.querySelector("[data-demoscene-video]");
        video.pause();
        return {
          time: video.currentTime,
          current: [...document.querySelectorAll("[data-demoscene-cue]")].findIndex((cue) => cue.getAttribute("aria-current") === "true"),
        };
      });
      const target = stage.cues[index];
      if (!(seek.time >= target - 0.05 && seek.time < target + 2)) failures.push({ path, issue: "scene did not seek the session video", target, time: seek.time });
      if (seek.current !== index) failures.push({ path, issue: "the clicked scene is not marked as the one on screen", expected: index, current: seek.current });
    }

    path = "/";
    await page.goto(`${origin}${path}`, { waitUntil: "load" });
    const home = await page.evaluate(() => {
      const band = document.querySelector("[data-home-session-video]");
      const hero = document.querySelector(".home-hero");
      const video = band?.querySelector("video");
      return {
        present: Boolean(band && video),
        afterHero: Boolean(band && hero && hero.nextElementSibling === band),
        src: video?.querySelector("source")?.getAttribute("src") || "",
        poster: video?.getAttribute("poster") || "",
        links: [...(band?.querySelectorAll("a") || [])].map((link) => link.getAttribute("href")),
      };
    });
    if (!home.present) failures.push({ path, issue: "home page has no session video" });
    else {
      await checkTiming("[data-home-session-video]", path);
      if (!home.afterHero) failures.push({ path, issue: "session video does not follow the hero" });
      if (home.src !== SESSION_VIDEO.video || home.poster !== SESSION_VIDEO.poster) failures.push({ path, issue: "home session video source or poster is wrong", ...home });
      if (!home.links.includes(`${SESSION_VIDEO.docs}#watch-one-session`)) failures.push({ path, issue: "home session video does not link to its scene list", links: home.links });
    }
  } catch (error) {
    failures.push({ path, issue: "session video check threw", error: String(error) });
  }
  await browser.close();
  return failures;
}

const missingLinks = checkInternalLinks();
const docsIndexTargets = checkDocsIndexTargets();
const { server, origin } = await startServer();
let layoutFailures = [];
let docsSidebarActive = [];
let useCaseShowcase = [];
let useCasePages = [];
let benchmarksPage = [];
let benchmarksDocs = [];
let releaseDocs = [];
let brandFilm = [];
let sessionVideo = [];
let studioDocs = [];

try {
  layoutFailures = await checkLayout(origin, paths);
  docsSidebarActive = await checkDocsSidebarActive(origin);
  useCaseShowcase = await checkUseCaseShowcase(origin);
  useCasePages = await checkUseCasePages(origin);
  benchmarksPage = await checkBenchmarksPage(origin);
  benchmarksDocs = await checkBenchmarksDocs(origin);
  releaseDocs = await checkReleaseDocs(origin);
  brandFilm = await checkBrandFilm(origin);
  sessionVideo = await checkSessionVideo(origin);
  studioDocs = await checkStudioDocs(origin);
} finally {
  server.close();
}

const summary = {
  pages: paths.length,
  renderedChecks: paths.length * 2,
  staleCopy,
  missingLinks,
  docsIndexTargets,
  docsSidebarActive,
  useCaseShowcase,
  useCasePages,
  benchmarksPage,
  benchmarksDocs,
  releaseDocs,
  brandFilm,
  sessionVideo,
  studioDocs,
  layoutFailures,
};

console.log(JSON.stringify(summary, null, 2));

if (
  staleCopy.length ||
  missingLinks.length ||
  docsIndexTargets.length ||
  docsSidebarActive.length ||
  useCaseShowcase.length ||
  useCasePages.length ||
  benchmarksPage.length ||
  benchmarksDocs.length ||
  releaseDocs.length ||
  brandFilm.length ||
  sessionVideo.length ||
  studioDocs.length ||
  layoutFailures.length
) {
  process.exit(1);
}
