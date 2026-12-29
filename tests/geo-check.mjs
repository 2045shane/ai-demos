import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "https://2045shane.github.io/ai-demos/";
const errors = [];
let checks = 0;

function check(ok, message) {
  checks += 1;
  if (!ok) errors.push(message);
}

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function exists(rel) {
  return fs.existsSync(path.join(root, rel));
}

function htmlFiles() {
  const out = [];
  function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
      if (name === ".git" || name === "node_modules") continue;
      const full = path.join(dir, name);
      const st = fs.statSync(full);
      if (st.isDirectory()) walk(full);
      else if (name.endsWith(".html")) out.push(path.relative(root, full).split(path.sep).join("/"));
    }
  }
  walk(root);
  return out.sort();
}

function attr(html, pattern) {
  const match = html.match(pattern);
  return match ? match[1] : null;
}

function decode(value) {
  return String(value || "")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function pageUrl(rel) {
  if (rel === "index.html") return BASE;
  if (rel.endsWith("/index.html")) return BASE + rel.slice(0, -10);
  return BASE + encodeURI(rel).replace(/%2F/g, "/");
}

function fileFromSiteUrl(url) {
  if (!url.startsWith(BASE) && url !== BASE.slice(0, -1)) return null;
  let rel = url.slice(BASE.length);
  if (!rel || rel === "/") return "index.html";
  if (rel.endsWith("/")) rel += "index.html";
  return decodeURIComponent(rel);
}

const redirects = new Set([
  "temperature.html",
  "agent.html",
  "Prompt Injection Mini-Experiment.html"
]);

const robots = read("robots.txt");
check(/User-agent:\s*\*/.test(robots) && /Allow:\s*\//.test(robots), "robots.txt allows general crawlers");
["GPTBot", "ChatGPT-User", "OAI-SearchBot", "Google-Extended", "ClaudeBot", "PerplexityBot", "Googlebot", "Bingbot"].forEach((bot) => {
  check(robots.includes("User-agent: " + bot), "robots.txt names " + bot);
});
check(robots.includes("Sitemap: " + BASE + "sitemap.xml"), "robots.txt points to sitemap.xml");
check(exists("llms.txt"), "llms.txt exists");
check(exists("sitemap.xml"), "sitemap.xml exists");

const sitemap = read("sitemap.xml");
const sitemapLocs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
check(sitemapLocs.length > 0, "sitemap.xml lists URLs");
check(sitemapLocs[0] === BASE, "sitemap starts with the homepage");
sitemapLocs.forEach((loc) => {
  check(loc.startsWith(BASE), "sitemap URL uses the Pages origin: " + loc);
  const rel = fileFromSiteUrl(loc);
  check(rel && exists(rel), "sitemap URL maps to a repo file: " + loc);
});

const catalog = JSON.parse(read("data/catalog.json"));
catalog.works.forEach((work) => {
  const loc = work.url.endsWith("/") ? BASE + work.url : BASE + work.url;
  check(sitemapLocs.includes(loc), "sitemap includes catalog work " + work.url);
});

const llms = read("llms.txt");
check(llms.startsWith("# Shane的AI奇怪研究"), "llms.txt uses the homepage title");
check(llms.includes(BASE), "llms.txt includes the site URL");
catalog.works.forEach((work) => {
  const loc = work.url.endsWith("/") ? BASE + work.url : BASE + work.url;
  check(llms.includes(loc), "llms.txt lists " + work.url);
  check(llms.includes(work.title), "llms.txt lists title " + work.title);
});
catalog.projects.forEach((project) => {
  check(llms.includes(project.title), "llms.txt lists plugin " + project.title);
  if (project.url) check(llms.includes(project.url), "llms.txt lists plugin URL " + project.url);
  else check(!/下载地址|download/i.test(project.title), "unpublished plugin stays unpublished: " + project.title);
});

const llmsUrls = [...llms.matchAll(/\((https:\/\/[^)]+)\)/g)].map((m) => m[1]);
llmsUrls.forEach((url) => {
  if (!url.startsWith(BASE)) return;
  if (url === BASE || url.endsWith("/robots.txt") || url.endsWith("/sitemap.xml") || url.endsWith("/llms.txt")) {
    const rel = url === BASE ? "index.html" : url.slice(BASE.length);
    check(exists(rel), "llms.txt site URL exists: " + url);
    return;
  }
  const rel = fileFromSiteUrl(url);
  check(rel && exists(rel), "llms.txt page URL maps to a repo file: " + url);
});

htmlFiles().forEach((rel) => {
  const html = read(rel);
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  blocks.forEach((block, index) => {
    try {
      JSON.parse(block[1]);
      check(true, rel + " JSON-LD " + index + " parses");
    } catch (err) {
      check(false, rel + " JSON-LD " + index + " is invalid: " + err.message);
    }
  });

  const canonical = attr(html, /<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)
    || attr(html, /<link[^>]*href=["']([^"']+)["'][^>]*rel=["']canonical["']/i);
  if (canonical) {
    check(canonical.startsWith(BASE), rel + " canonical uses the Pages origin");
  }

  if (redirects.has(rel) || redirects.has(path.basename(rel))) {
    check(Boolean(canonical), rel + " redirect keeps a canonical URL");
    check(/noindex/.test(html), rel + " redirect stays noindex");
    return;
  }

  const lang = attr(html, /<html[^>]*\blang=["']([^"']+)["']/i);
  const title = attr(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
  const description = attr(html, /<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/i)
    || attr(html, /<meta[^>]*content=["']([^"']*)["'][^>]*name=["']description["']/i);
  const ogTitle = attr(html, /<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']*)["']/i);
  const ogDescription = attr(html, /<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']*)["']/i);
  const ogType = attr(html, /<meta[^>]*property=["']og:type["'][^>]*content=["']([^"']*)["']/i);
  const ogUrl = attr(html, /<meta[^>]*property=["']og:url["'][^>]*content=["']([^"']*)["']/i);
  const expected = pageUrl(rel);

  const isEnglishLanding = rel === "en.html";
  check(lang === (isEnglishLanding ? "en" : "zh-CN"), rel + " html lang is " + (isEnglishLanding ? "en" : "zh-CN"));
  check(Boolean(title && title.trim()), rel + " has a title");
  check(Boolean(description && decode(description).trim()), rel + " has a meta description");
  check(canonical === expected, rel + " canonical is " + expected + " (got " + canonical + ")");
  check(Boolean(ogTitle), rel + " has og:title");
  check(Boolean(ogDescription), rel + " has og:description");
  check(ogType === (rel === "index.html" || isEnglishLanding ? "website" : "article"), rel + " og:type is set");
  check(ogUrl === expected, rel + " og:url matches canonical");
  if (isEnglishLanding) {
    const ogLocale = attr(html, /<meta[^>]*property=["']og:locale["'][^>]*content=["']([^"']*)["']/i);
    check(ogLocale === "en_US", "en.html has og:locale en_US");
  }
  check(/<main\b/i.test(html), rel + " has a main landmark");
  check((html.match(/<h1\b/gi) || []).length === 1, rel + " has exactly one h1");
  check(blocks.length >= 1, rel + " has JSON-LD");

  if (blocks.length) {
    const data = JSON.parse(blocks[0][1]);
    if (rel === "index.html") {
      const graph = data["@graph"] || [data];
      const types = graph.map((node) => node["@type"]).flat();
      check(types.includes("WebSite"), "homepage JSON-LD includes WebSite");
      check(types.includes("CollectionPage"), "homepage JSON-LD includes CollectionPage");
    } else if (isEnglishLanding) {
      const graph = data["@graph"] || [data];
      const types = graph.map((node) => node["@type"]).flat();
      check(types.includes("WebPage") || types.includes("CollectionPage"), "en.html JSON-LD includes WebPage or CollectionPage");
      const page = graph.find((node) => [].concat(node["@type"] || []).some((type) => type === "WebPage" || type === "CollectionPage"));
      check(page && page.url === expected, "en.html JSON-LD url matches canonical");
      check(Boolean(page && page.description), "en.html JSON-LD has a description");
    } else {
      const types = [].concat(data["@type"] || []);
      check(types.includes("LearningResource") || types.includes("Article"), rel + " JSON-LD is Article or LearningResource");
      check(data.url === expected, rel + " JSON-LD url matches canonical");
      check(Boolean(data.description), rel + " JSON-LD has a description");
    }
  }

  if (canonical && sitemapLocs.includes(canonical) === false && rel !== "index.html") {
    check(sitemapLocs.includes(expected), rel + " canonical URL is listed in sitemap");
  }
});

check(sitemapLocs.includes(BASE), "sitemap includes homepage canonical");
check(sitemapLocs.includes(BASE + "en.html"), "sitemap includes English landing page");
check(llms.includes(BASE + "en.html"), "llms.txt includes English landing page");

if (errors.length) {
  console.error(errors.map((message) => "FAIL " + message).join("\n"));
  process.exit(1);
}
console.log("PASS geo-check " + checks + " checks");
