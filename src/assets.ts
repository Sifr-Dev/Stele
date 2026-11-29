export const STYLE_CSS = `:root {
  color-scheme: light dark;
  --bg: #fbfbfa;
  --bg-raised: #ffffff;
  --bg-muted: #f1f2f0;
  --fg: #1d2322;
  --fg-muted: #5b6663;
  --border: #dfe3e0;
  --accent: #0f766e;
  --accent-soft: #e3f2ef;
  --code-bg: #f6f7f5;
  --shadow: 0 10px 30px rgba(20, 35, 32, 0.08);
  --radius: 8px;
  --sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #121615;
    --bg-raised: #171d1b;
    --bg-muted: #1d2523;
    --fg: #e6ecea;
    --fg-muted: #9aa8a4;
    --border: #2a3431;
    --accent: #5eead4;
    --accent-soft: #17332f;
    --code-bg: #151b19;
    --shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
  }
}

* { box-sizing: border-box; }

html { scroll-behavior: smooth; scroll-padding-top: 5rem; }

body {
  margin: 0;
  background: var(--bg);
  color: var(--fg);
  font-family: var(--sans);
  font-size: 16px;
  line-height: 1.65;
  -webkit-font-smoothing: antialiased;
}

a { color: var(--accent); text-decoration-thickness: 1px; text-underline-offset: 2px; }
a:hover { text-decoration-thickness: 2px; }

.skip-link {
  position: absolute;
  left: 1rem;
  top: -4rem;
  background: var(--bg-raised);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 0.5rem 0.75rem;
  z-index: 20;
}
.skip-link:focus { top: 1rem; }

.visually-hidden {
  position: absolute !important;
  width: 1px; height: 1px;
  padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0 0 0 0);
  white-space: nowrap; border: 0;
}

.site-header {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 1.5rem;
  padding: 0.7rem 1.5rem;
  background: color-mix(in srgb, var(--bg) 88%, transparent);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--border);
}

.brand {
  font-weight: 650;
  letter-spacing: -0.01em;
  color: var(--fg);
  text-decoration: none;
  white-space: nowrap;
}

.search { position: relative; margin-left: auto; width: min(26rem, 50vw); }
.search input {
  width: 100%;
  padding: 0.45rem 0.7rem;
  font: inherit;
  font-size: 0.9rem;
  color: var(--fg);
  background: var(--bg-muted);
  border: 1px solid var(--border);
  border-radius: var(--radius);
}
.search input:focus { outline: 2px solid var(--accent); outline-offset: 1px; }

.search-results {
  position: absolute;
  right: 0;
  top: calc(100% + 0.4rem);
  width: min(32rem, 90vw);
  max-height: 24rem;
  overflow-y: auto;
  background: var(--bg-raised);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 0.3rem;
}
.search-results a {
  display: block;
  padding: 0.5rem 0.6rem;
  border-radius: 6px;
  color: var(--fg);
  text-decoration: none;
}
.search-results a:hover, .search-results a:focus { background: var(--accent-soft); }
.search-results .result-title { display: block; font-weight: 600; font-size: 0.92rem; }
.search-results .result-context { display: block; color: var(--fg-muted); font-size: 0.8rem; }
.search-results .empty { padding: 0.6rem; color: var(--fg-muted); font-size: 0.85rem; }

.layout {
  display: grid;
  grid-template-columns: 15rem minmax(0, 1fr) 14rem;
  gap: 2.5rem;
  width: min(100rem, 100%);
  margin: 0 auto;
  padding: 2rem 1.5rem 4rem;
}

.sidebar { font-size: 0.9rem; }
.sidebar .nav { position: sticky; top: 5rem; }
.nav-section { margin-top: 1.4rem; }
.nav-section-title {
  margin: 0 0 0.35rem;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--fg-muted);
}
.sidebar ul { list-style: none; margin: 0; padding: 0; }
.sidebar li { margin: 0.1rem 0; }
.nav-link {
  display: block;
  padding: 0.22rem 0.5rem;
  border-radius: 6px;
  color: var(--fg-muted);
  text-decoration: none;
  line-height: 1.4;
}
.nav-link:hover { color: var(--fg); background: var(--bg-muted); }
.nav-link.active { color: var(--accent); background: var(--accent-soft); font-weight: 600; }

.content { min-width: 0; max-width: 48rem; }
.page-header { margin-bottom: 2rem; }
.page-header h1 { margin: 0 0 0.5rem; font-size: 2.1rem; line-height: 1.2; letter-spacing: -0.02em; }
.lead { margin: 0; color: var(--fg-muted); font-size: 1.05rem; }

h2, h3, h4, h5, h6 { line-height: 1.3; letter-spacing: -0.01em; margin: 2.2rem 0 0.7rem; }
h2 { font-size: 1.5rem; padding-bottom: 0.3rem; border-bottom: 1px solid var(--border); }
h3 { font-size: 1.2rem; }
h4 { font-size: 1.02rem; }

.anchor {
  margin-left: 0.35rem;
  color: var(--fg-muted);
  text-decoration: none;
  opacity: 0;
  font-weight: 400;
}
h2:hover .anchor, h3:hover .anchor, h4:hover .anchor, .anchor:focus { opacity: 1; }

p { margin: 0 0 1rem; }
ul, ol { margin: 0 0 1rem; padding-left: 1.4rem; }
li > ul, li > ol { margin: 0.25rem 0 0.25rem; }
li { margin: 0.2rem 0; }

code {
  font-family: var(--mono);
  font-size: 0.86em;
  background: var(--bg-muted);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 0.08em 0.3em;
}

pre.code {
  position: relative;
  margin: 0 0 1.2rem;
  padding: 1rem 1.1rem;
  overflow-x: auto;
  background: var(--code-bg);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  line-height: 1.55;
}
pre.code code {
  font-size: 0.84rem;
  background: none;
  border: 0;
  padding: 0;
  white-space: pre;
}

/* Code is read left-to-right even when the page is right-to-left. */
pre.code,
pre.code code {
  direction: ltr;
  text-align: left;
  unicode-bidi: isolate;
}

.code-block { margin: 0 0 1.2rem; }
.code-block figcaption {
  font-family: var(--mono);
  font-size: 0.75rem;
  color: var(--fg-muted);
  padding: 0.35rem 0.75rem;
  background: var(--bg-muted);
  border: 1px solid var(--border);
  border-bottom: 0;
  border-radius: var(--radius) var(--radius) 0 0;
}
.code-block pre.code { margin: 0; border-radius: 0 0 var(--radius) var(--radius); }

.copy {
  position: absolute;
  top: 0.4rem;
  right: 0.4rem;
  font: 600 0.7rem/1 var(--sans);
  color: var(--fg-muted);
  background: var(--bg-raised);
  border: 1px solid var(--border);
  border-radius: 5px;
  padding: 0.28rem 0.45rem;
  opacity: 0;
  cursor: pointer;
}
pre.code:hover .copy, .copy:focus { opacity: 1; }

blockquote {
  margin: 0 0 1.2rem;
  padding: 0.2rem 1rem;
  color: var(--fg-muted);
  border-left: 3px solid var(--accent);
  background: var(--bg-muted);
  border-radius: 0 var(--radius) var(--radius) 0;
}

hr { border: 0; border-top: 1px solid var(--border); margin: 2rem 0; }

.table-wrap { overflow-x: auto; margin: 0 0 1.2rem; }
table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
th, td { text-align: left; padding: 0.5rem 0.7rem; border-bottom: 1px solid var(--border); vertical-align: top; }
th { font-weight: 650; background: var(--bg-muted); }
.align-center { text-align: center; }
.align-right { text-align: right; }

.toc { font-size: 0.85rem; }
.toc-title {
  position: sticky;
  top: 5rem;
  margin: 0 0 0.4rem;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--fg-muted);
}
.toc-list, .toc-list ul { list-style: none; margin: 0; padding: 0; }
.toc-list { position: sticky; top: 7.2rem; max-height: calc(100vh - 9rem); overflow-y: auto; }
.toc-list a {
  display: block;
  padding: 0.16rem 0;
  color: var(--fg-muted);
  text-decoration: none;
  line-height: 1.4;
}
.toc-list a:hover, .toc-list a.active { color: var(--accent); }
.toc-list ul { padding-left: 0.85rem; }

.page-footer {
  margin-top: 3.5rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
  color: var(--fg-muted);
  font-size: 0.82rem;
}
.page-footer p { margin: 0.2rem 0; }

.tok-com { color: #6b7f79; font-style: italic; }
.tok-str { color: #0a6c4a; }
.tok-num { color: #9a5b00; }
.tok-kw { color: #8a2ea8; font-weight: 600; }
.tok-key { color: #0a5d8a; }
.tok-fn { color: #1d5fa8; }
.tok-attr { color: #8a4b00; }
.tok-met { color: #b3266b; }
.tok-var { color: #0a6c8a; }
.tok-punc { color: var(--fg-muted); }
.tok-add { color: #0a6c4a; background: rgba(16, 185, 129, 0.12); }
.tok-del { color: #a3261c; background: rgba(239, 68, 68, 0.12); }

@media (prefers-color-scheme: dark) {
  .tok-com { color: #8fa39d; }
  .tok-str { color: #7ee2b8; }
  .tok-num { color: #f0b86e; }
  .tok-kw { color: #d8a4f0; }
  .tok-key { color: #86d1f5; }
  .tok-fn { color: #9ec5ff; }
  .tok-attr { color: #f5c07a; }
  .tok-met { color: #ff9ec6; }
  .tok-var { color: #8fe3f5; }
  .tok-add { color: #7ee2b8; }
  .tok-del { color: #ff9d94; }
}

@media (max-width: 1100px) {
  .layout { grid-template-columns: 14rem minmax(0, 1fr); }
  .toc { display: none; }
}

@media (max-width: 760px) {
  .layout { grid-template-columns: minmax(0, 1fr); padding-top: 1rem; }
  .sidebar { border-bottom: 1px solid var(--border); padding-bottom: 1rem; }
  .sidebar .nav { position: static; }
  .page-header h1 { font-size: 1.7rem; }
  .search { width: 45vw; }
}
`;

export const SEARCH_JS = `(() => {
  const input = document.getElementById("stele-search");
  const panel = document.querySelector("[data-search-results]");
  const script = document.currentScript;
  if (!input || !panel || !script) return;

  const base = new URL("../", script.src);
  let indexPromise = null;
  const load = () => {
    if (!indexPromise) {
      indexPromise = fetch(new URL("_stele/search-index.json", base))
        .then((response) => (response.ok ? response.json() : { pages: [] }))
        .catch(() => ({ pages: [] }));
    }
    return indexPromise;
  };

  const terms = (value) => value.toLowerCase().split(/\\s+/).filter((term) => term.length > 0);
  let current = [];

  const score = (page, words) => {
    const title = page.title.toLowerCase();
    const description = (page.description || "").toLowerCase();
    const headings = (page.headings || []).join(" ").toLowerCase();
    const text = (page.text || "").toLowerCase();
    let total = 0;
    for (const word of words) {
      let hit = 0;
      if (title.includes(word)) hit += 6;
      if (headings.includes(word)) hit += 3;
      if (description.includes(word)) hit += 2;
      if (text.includes(word)) hit += 1;
      if (hit === 0) return 0;
      total += hit;
    }
    return total;
  };

  const close = () => {
    panel.hidden = true;
    panel.replaceChildren();
    current = [];
  };

  const render = (pages) => {
    panel.replaceChildren();
    if (pages.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "No matches";
      panel.append(empty);
      panel.hidden = false;
      return;
    }
    for (const page of pages.slice(0, 8)) {
      const link = document.createElement("a");
      link.href = new URL(page.path, base).href;
      const title = document.createElement("span");
      title.className = "result-title";
      title.textContent = page.title;
      const context = document.createElement("span");
      context.className = "result-context";
      context.textContent = page.description || page.path;
      link.append(title, context);
      panel.append(link);
    }
    panel.hidden = false;
  };

  const run = async () => {
    const words = terms(input.value.trim());
    if (words.length === 0) return close();
    const data = await load();
    current = (data.pages || [])
      .map((page) => ({ page, score: score(page, words) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || a.page.title.localeCompare(b.page.title))
      .map((entry) => entry.page);
    render(current);
  };

  let timer = null;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(run, 80);
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      input.value = "";
      close();
    } else if (event.key === "Enter" && current.length > 0) {
      window.location.href = new URL(current[0].path, base).href;
    } else if (event.key === "ArrowDown" && current.length > 0) {
      event.preventDefault();
      const first = panel.querySelector("a");
      if (first) first.focus();
    }
  });
  document.addEventListener("click", (event) => {
    if (!panel.hidden && !panel.contains(event.target) && event.target !== input) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && document.activeElement !== input) {
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      event.preventDefault();
      input.focus();
    }
  });

  for (const pre of document.querySelectorAll("pre.code")) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "copy";
    button.textContent = "Copy";
    button.addEventListener("click", async () => {
      const text = pre.querySelector("code")?.innerText ?? "";
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = "Copied";
        setTimeout(() => { button.textContent = "Copy"; }, 1200);
      } catch {
        button.textContent = "Failed";
      }
    });
    pre.append(button);
  }

  const tocLinks = new Map();
  for (const link of document.querySelectorAll(".toc-list a")) {
    const id = decodeURIComponent(link.getAttribute("href").slice(1));
    if (id) tocLinks.set(id, link);
  }
  if (tocLinks.size > 0 && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        for (const link of tocLinks.values()) link.classList.remove("active");
        const active = tocLinks.get(entry.target.id);
        if (active) active.classList.add("active");
      }
    }, { rootMargin: "0px 0px -70% 0px" });
    for (const id of tocLinks.keys()) {
      const heading = document.getElementById(id);
      if (heading) observer.observe(heading);
    }
  }
})();
`;
