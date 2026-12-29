import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];
let checks = 0;

function check(ok, message) {
  checks += 1;
  if (!ok) errors.push(message);
}

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function loadLabIA() {
  const context = { globalThis: null };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(read("assets/ia.js"), context, { filename: "assets/ia.js" });
  return context.LabIA;
}

function sectionIds(html) {
  return [...html.matchAll(/<section\b[^>]*\bid="([^"]+)"/g)].map((match) => match[1]);
}

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith("/")) rel += "index.html";
      const file = path.join(root, rel);
      if (!file.startsWith(root)) {
        res.writeHead(403);
        res.end("no");
        return;
      }
      fs.readFile(file, (err, data) => {
        if (err) {
          res.writeHead(404);
          res.end("missing");
          return;
        }
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(data);
      });
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

function fetchStatus(port, urlPath) {
  return new Promise((resolve, reject) => {
    const req = http.get(
      { hostname: "127.0.0.1", port, path: urlPath },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      }
    );
    req.on("error", reject);
  });
}

const html = read("index.html");
const css = read("assets/lab.css");
const lab = read("assets/lab.js");
const catalog = JSON.parse(read("data/catalog.json"));
const LabIA = loadLabIA();

const navLabels = ["插件", "教学", "好玩", "新闻", "关于", "联系我"];
const navHrefs = ["#plugins", "#learn", "#play", "#news", "#about", "#contact"];
const navBlock = html.slice(html.indexOf('id="site-nav"'), html.indexOf("</ul>"));
const nav = [...navBlock.matchAll(/<a href="(#[^"]+)">([^<]+)<\/a>/g)];
check(nav.map((item) => item[2]).join("|") === navLabels.join("|"), "nav labels must be 插件 · 教学 · 好玩 · 新闻 · 关于 · 联系我");
check(nav.map((item) => item[1]).join("|") === navHrefs.join("|"), "nav hrefs must match section ids in order");
check(nav.length === 6, "nav has exactly six links");
check(nav.findIndex((item) => item[2] === "好玩") + 1 === nav.findIndex((item) => item[2] === "新闻"), "新闻 sits after 好玩");
check(nav.findIndex((item) => item[2] === "新闻") + 1 === nav.findIndex((item) => item[2] === "关于"), "新闻 sits before 关于");
check(html.includes("<span>SHANE</span><span class=\"slash\">/</span><span>AI LAB</span>"), "brand stays SHANE / AI LAB");
check(html.includes('href="#plugins">跳到插件'), "skip link targets plugins");

const ids = sectionIds(html);
check(ids.join("|") === "plugins|learn|play|news|about|contact", "section order is plugins, learn, play, news, about, contact");
check(html.indexOf('class="hero') !== -1 && html.indexOf('class="hero') < html.indexOf('id="plugins"'), "hero stays before plugins");
check(!/id="(latest|explore|projects)"/.test(html), "no standalone Latest, Explore, or Projects section");
const headings = [...html.matchAll(/<h2\b[^>]*>([^<]+)<\/h2>/g)].map((match) => match[1]);
check(headings.join("|") === navLabels.join("|"), "section headings match the nav");

const hero = [
  "<h1>Shane的AI奇怪研究</h1>",
  '<p class="subtitle">Independent AI Lab</p>',
  "<p class=\"hero-line\">把复杂的 AI 概念，变成可以亲手体验的小实验。</p>",
  "<p class=\"by\">作者：Shane</p>"
];
hero.forEach((line) => check(html.includes(line), "hero copy locked: " + line));

check(html.indexOf('src="assets/ia.js"') !== -1 && html.indexOf('src="assets/ia.js"') < html.indexOf('src="assets/lab.js"'), "ia.js loads before lab.js");
["learnWorks", "playWorks", "pickFeatured", "pluginOffersDownload", "compareNewest", "newsItems"].forEach((name) => {
  check(lab.includes("LabIA." + name), "lab.js uses LabIA." + name);
});
check(!/latest-root|explore-root|projects-root|#latest|#explore/.test(lab + html), "renderer has no legacy latest/explore/projects roots");

check(css.includes("--bg: #07080d"), "dark background token stays");
check(!/data-theme|theme-toggle|prefers-color-scheme/.test(html + css + lab), "no theme toggle");
const news = JSON.parse(read("data/news.json"));
const bundled = html + lab + JSON.stringify(catalog) + JSON.stringify(news);
check(!/mailto:|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(bundled), "no email address");
check(!/api[_-]?key|secret|password|BEGIN PRIVATE/i.test(JSON.stringify(news)), "news file has no secrets");
const contactHtml = html.slice(html.indexOf('id="contact"'), html.indexOf("</section>", html.indexOf('id="contact"')));
check(!contactHtml.includes("邮箱"), "contact copy has no email label");
check(html.includes("小红书私信「珊哥爱读书」"), "contact keeps Xiaohongshu");
check(html.includes("https://github.com/2045shane"), "contact keeps GitHub");
check(ids.at(-1) === "contact" && ids.at(-2) === "about", "contact sits after about");

const pluginUrls = {
  "GEO 检查器": "https://github.com/2045shane/geo-checker",
  "YouTube 公开评论导出": "https://github.com/2045shane/social-comments-export",
  "网页表格导出": "https://github.com/2045shane/web-table-export",
  "长页存档": "https://github.com/2045shane/longpage-archive",
  "假职位检测": "https://github.com/2045shane/ghost-job-detect",
  "Gmail 附件打包": "https://github.com/2045shane/gmail-attach-zip",
  "日历批量改日程": "https://github.com/2045shane/gcal-bulk-move",
  "酒店降价追踪": "https://github.com/2045shane/hotel-price-watch",
  "价格换算成工作小时数": "https://github.com/2045shane/work-hours-price",
  "面料成分检查": "https://github.com/2045shane/fabric-score-check",
  "招聘页查询签证担保": "https://github.com/2045shane/employer-ratings-job",
  "Vinted 卖家工作台": "https://github.com/2045shane/vinted-seller-workbench",
  "房产工具": "https://github.com/2045shane/property-listing-tools",
  "能否投递": "https://github.com/2045shane/remote-from",
  "PHI Mask 本地脱敏": "https://github.com/2045shane/phi-mask",
  "AI 聊天导出": "https://github.com/2045shane/ai-chat-export",
  "本地 PDF 涂黑和去密码": "https://github.com/2045shane/pdf-local-redact",
  "图片转矢量图": "https://2045shane.github.io/image-vectorize/",
  "出游记账": "https://2045shane.github.io/travel-ledger/"
};
const titles = catalog.projects.map((item) => item.title);
const githubLinks = catalog.projects.filter((item) => /^https:\/\/github\.com\/2045shane\//.test(item.url || ""));
check(titles.length === 21, "plugins list twenty-one cards");
check(Object.keys(pluginUrls).length === 19, "plugins list nineteen public links");
check(githubLinks.length === 17, "catalog projects contain seventeen GitHub links");
check(titles.at(-1) === "AI研究", "AI研究 stays last");
let last = -1;
Object.keys(pluginUrls).concat("AI研究").forEach((title) => {
  const index = titles.indexOf(title);
  check(index > last, "plugin missing or out of order: " + title);
  last = index;
});
Object.entries(pluginUrls).forEach(([title, url]) => {
  const item = catalog.projects.find((entry) => entry.title === title);
  check(item && item.url === url && item.external === true, title + " keeps GitHub url " + url);
  check(LabIA.pluginOffersDownload(item) === true, title + " is a public link");
});
const research = catalog.projects.find((item) => item.title === "AI研究");
check(research && research.url === "" && !LabIA.pluginOffersDownload(research), "AI研究 has no download");
check(research && String(research.contact).includes("珊哥爱读书"), "AI研究 keeps the contact line");
const languageStudy = catalog.projects.find((item) => item.title === "语言学习");
check(languageStudy && languageStudy.url === "" && !LabIA.pluginOffersDownload(languageStudy), "语言学习 has no download");
check(languageStudy && String(languageStudy.contact).includes("珊哥爱读书"), "语言学习 keeps the contact line");
check(titles.indexOf("语言学习") !== -1 && titles.indexOf("语言学习") < titles.indexOf("AI研究"), "语言学习 sits before AI研究");


const countdown = catalog.works.find((item) => item.url === "job-countdown/");
check(countdown && countdown.section === "play", "job-countdown section is play");
check(countdown && countdown.url === "job-countdown/", "job-countdown url unchanged");
check(!LabIA.learnWorks(catalog.works).some((item) => item.url === "job-countdown/"), "job-countdown stays out of learn");
check(LabIA.playWorks(catalog.works).some((item) => item.url === "job-countdown/"), "job-countdown is in play");
const featured = LabIA.pickFeatured(catalog.works);
check(featured && featured.url === "2026-12-09-multimodal-ai.html", "featured card is the newest learn work");
check(featured && featured.url !== "job-countdown/", "featured card is not the play work");

const fixture = [
  { type: "experiment", title: "old", date: "2026-01-01", url: "a.html", section: "learn" },
  { type: "experiment", title: "newer-play", date: "2026-12-01", url: "z/", section: "play" },
  { type: "experiment", title: "mid-b", date: "2026-06-01", url: "b.html" },
  { type: "experiment", title: "mid-c", date: "2026-06-01", url: "c.html" }
];
check(LabIA.pickFeatured(fixture).title === "mid-c", "same-day featured uses url desc and skips play");
check(LabIA.learnWorks(fixture).length === 3, "missing section defaults to learn");
check(LabIA.playWorks(fixture).length === 1, "only section play goes to play");
check(LabIA.pickFeatured([]) === null, "no learn works means no featured card");

const expectedNews = [
  ["Reddit", "https://www.reddit.com", "社区讨论与趋势信号。"],
  ["Hacker News", "https://news.ycombinator.com", "极客与创业技术头条。"],
  ["Product Hunt", "https://www.producthunt.com", "新产品发布与发现。"],
  ["GitHub Trending", "https://github.com/trending", "开源仓库热度榜。"],
  ["Indie Hackers", "https://www.indiehackers.com", "独立开发者故事与变现。"],
  ["Substack", "https://substack.com", "长文 newsletter 信息源。"],
  ["LinkedIn", "https://www.linkedin.com", "职业圈动态与行业讨论。"],
  ["Threads", "https://www.threads.com", "轻量公开短帖流。"],
  ["Telegram", "https://telegram.org", "频道/群组信息聚合入口。"],
  ["arXiv", "https://arxiv.org", "预印本论文。"],
  ["Google Scholar", "https://scholar.google.com", "学术检索。"],
  ["Lobsters", "https://lobste.rs", "技术社区精选链接。"],
  ["DEV Community", "https://dev.to", "开发者文章与教程。"],
  ["Stack Overflow", "https://stackoverflow.com", "编程问答。"],
  ["Medium", "https://medium.com", "泛主题长文。"],
  ["Hugging Face", "https://huggingface.co/", "模型、数据集与论文的 AI 枢纽。"]
];
const sites = LabIA.newsItems(news);
check(Array.isArray(news.sites) && news.sites.length === 16, "news.json lists exactly 16 sites");
check(sites.length === 16, "LabIA.newsItems keeps all 16 sites");
expectedNews.forEach((row, index) => {
  const item = sites[index];
  check(item && item.title === row[0], "news title " + (index + 1) + " is " + row[0]);
  check(item && item.url === row[1], "news url " + (index + 1) + " is " + row[1]);
  check(item && item.description === row[2], "news blurb " + (index + 1) + " stays the Chinese line");
  check(item && /[\u4e00-\u9fff]/.test(item.description), "news blurb " + (index + 1) + " contains Chinese");
});
const huggingFace = sites.find((item) => item.title === "Hugging Face");
check(huggingFace && huggingFace.url === "https://huggingface.co/", "Hugging Face uses the official site url");
check(huggingFace && /[\u4e00-\u9fff]/.test(huggingFace.description), "Hugging Face card has a Chinese blurb");
check(LabIA.newsItems({ sites: [{ title: "跳过", url: "", description: "无地址" }, expectedNews[0] && { title: expectedNews[0][0], url: expectedNews[0][1], description: expectedNews[0][2] }] }).length === 1, "newsItems drops entries missing a url");
check(html.includes('id="news"') && html.includes('id="news-root"'), "homepage has a #news section and list root");
const newsFn = lab.slice(lab.indexOf("function renderNews"), lab.indexOf("function renderPlugins"));
check(newsFn.includes('link.target = "_blank"'), "news cards open in a new tab");
check(newsFn.includes('link.rel = "noopener noreferrer"'), "news cards set noopener");
check(newsFn.includes('link.setAttribute("href", item.url)'), "news cards keep the exact listed url");
check(lab.includes('fetch("data/news.json")'), "lab.js loads data/news.json");

catalog.works.concat(catalog.projects).forEach((item) => {
  if (!/小红书/.test(item.title || "") || !/课/.test(item.title || "")) return;
  const real = typeof item.url === "string" && (item.url.startsWith("https://") || item.url.startsWith("http://") || fs.existsSync(path.join(root, item.url)));
  check(real, "小红书课 needs a real in-site page or external url");
});
check(!catalog.works.some((item) => item.title === "小红书互动课"), "do not invent a 小红书互动课 card");

const spot = [
  "/2026-10-19-llm-temperature.html",
  "/2026-10-20-prompt-injection.html",
  "/2026-10-22-context-window.html",
  "/2026-10-24-generative-engine-optimization.html",
  "/2026-10-28-text-to-video.html",
  "/job-countdown/",
  "/temperature.html",
  "/agent.html",
  "/Prompt%20Injection%20Mini-Experiment.html",
  "/data/news.json"
];
LabIA.learnWorks(catalog.works).forEach((item) => {
  const urlPath = item.url.endsWith("/") ? "/" + item.url : "/" + item.url;
  if (!spot.includes(urlPath)) spot.push(urlPath);
});

const redirects = {
  "temperature.html": "2026-10-19-llm-temperature.html",
  "agent.html": "2026-10-21-ai-agent.html",
  "Prompt Injection Mini-Experiment.html": "2026-10-20-prompt-injection.html"
};
Object.entries(redirects).forEach(([file, target]) => {
  check(read(file).includes(target), file + " still redirects to " + target);
});

const server = await startServer();
try {
  const port = server.address().port;
  for (const urlPath of spot) {
    const status = await fetchStatus(port, urlPath);
    check(status === 200, urlPath + " must be 200, got " + status);
  }
} finally {
  await new Promise((resolve) => server.close(resolve));
}

if (errors.length) {
  console.error(errors.map((message) => "FAIL " + message).join("\n"));
  process.exit(1);
}
console.log("PASS ia-check " + checks + " checks");
