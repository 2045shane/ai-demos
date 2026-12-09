(function () {
  const CATS = ["基础概念", "安全与风险", "系统与应用", "可见与引用"];
  const LEADS = {
    "基础概念": "模型怎么挑下一个词、一次能看多少、聊长了又怎么把对话交下去。",
    "安全与风险": "别人写进网页、邮件或文件里的话，怎样被 AI 当成命令。",
    "系统与应用": "智能体、检索、配音，以及文字怎样变成视频。",
    "可见与引用": "网页怎样被 AI 搜索读懂并引用，生成的内容又怎样标明自己的身份。"
  };

  const $ = (id) => document.getElementById(id);

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function experimentCard(work, featured, newestDate, cta) {
    const link = document.createElement("a");
    link.className = featured ? "tile tile-feature" : "tile";
    link.href = work.url;
    const meta = el("div", "meta");
    meta.append(el("span", "pill", work.category));
    meta.append(el("span", null, work.date));
    if (featured && work.date === newestDate) meta.append(el("span", "pill pill-new", "最新"));
    link.append(meta);
    link.append(el("h3", null, work.title));
    link.append(el("p", null, work.description));
    link.append(el("span", "go", cta));
    return link;
  }

  function renderLearn(works) {
    const learn = LabIA.learnWorks(works);
    const featured = LabIA.pickFeatured(works);
    const featuredRoot = $("learn-featured");
    featuredRoot.replaceChildren();
    if (featured) featuredRoot.append(experimentCard(featured, true, featured.date, "打开实验 →"));

    const root = $("learn-root");
    root.replaceChildren();
    CATS.forEach((cat) => {
      const items = learn
        .filter((work) => work.category === cat)
        .slice()
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      if (!items.length) return;
      const block = el("section", "cat");
      block.append(el("h3", null, cat));
      block.append(el("p", "cat-lead", LEADS[cat] || ""));
      const grid = el("div", "grid");
      items.forEach((work) => grid.append(experimentCard(work, false, "", "打开实验 →")));
      block.append(grid);
      root.append(block);
    });
  }

  function renderPlay(works) {
    const root = $("play-root");
    root.replaceChildren();
    LabIA.playWorks(works)
      .slice()
      .sort(LabIA.compareNewest)
      .forEach((work) => root.append(experimentCard(work, false, "", "打开 →")));
  }

  function renderNews(data) {
    const root = $("news-root");
    if (!root) return;
    root.replaceChildren();
    LabIA.newsItems(data).forEach((item) => {
      const link = document.createElement("a");
      link.className = "tile news-card";
      link.setAttribute("href", item.url);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.append(el("h3", null, item.title));
      link.append(el("p", null, item.description));
      link.append(el("span", "go", "打开 ↗"));
      root.append(link);
    });
  }

  function renderPlugins(projects) {
    const root = $("plugins-root");
    root.replaceChildren();
    projects.forEach((item) => {
      const card = el("article", "project");
      if (item.label) card.append(el("p", "pill", item.label));
      card.append(el("h3", null, item.title));
      card.append(el("p", null, item.description));
      if (LabIA.pluginOffersDownload(item)) {
        const a = document.createElement("a");
        a.className = "ext";
        a.href = item.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.append(document.createTextNode("打开独立仓库 ↗"));
        const host = el("span", null, item.url.replace(/^https:\/\//, ""));
        a.append(host);
        card.append(a);
      }
      if (item.contact) card.append(el("p", "contact-line", item.contact));
      root.append(card);
    });
  }

  function showLoadError() {
    ["plugins-root", "learn-featured", "learn-root", "play-root"].forEach((id) => {
      const node = $(id);
      if (node) node.append(el("p", "status", "作品表没有载入。请用网站方式打开本页。"));
    });
  }

  function showNewsError() {
    const node = $("news-root");
    if (node) node.append(el("p", "status", "新闻列表没有载入。请用网站方式打开本页。"));
  }

  const toggle = $("nav-toggle");
  const links = $("site-nav");
  if (toggle && links) {
    toggle.addEventListener("click", () => {
      const open = links.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    links.addEventListener("click", (event) => {
      if (event.target.closest("a")) {
        links.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  fetch("data/catalog.json")
    .then((res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    })
    .then((data) => {
      const works = (data.works || []).filter((item) => item.type === "experiment");
      renderPlugins(data.projects || []);
      renderLearn(works);
      renderPlay(works);
    })
    .catch(showLoadError);

  fetch("data/news.json")
    .then((res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    })
    .then(renderNews)
    .catch(showNewsError);
})();
