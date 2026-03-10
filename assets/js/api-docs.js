/**
 * api-docs.js
 * Unified API docs behavior:
 * - Text + code are one section block per method.
 * - Whole page scrolls as a single document.
 * - Sidebar uses IntersectionObserver scroll-spy with smooth open/close.
 */

const CSS = {
  OPEN: "is-open",
  COPIED: "is-copied",
};

const getHeaderHeight = () => {
  const header = document.querySelector(".site-header");
  if (header) {
    const h = Math.ceil(header.getBoundingClientRect().height);
    if (h > 0) return h;
  }

  return parseInt(
    getComputedStyle(document.documentElement)
      .getPropertyValue("--header-offset-desktop")
      .trim() || "156",
    10,
  );
};

const debounce = (fn, ms = 60) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
};

const markActiveState = (nodes, activeNode) => {
  nodes.forEach((node) => {
    if (node === activeNode) node.dataset.active = "true";
    else delete node.dataset.active;
  });
};

const HIGHLIGHT_KEYWORDS = new Set([
  "const",
  "let",
  "var",
  "await",
  "async",
  "function",
  "return",
  "import",
  "from",
  "try",
  "catch",
  "new",
  "class",
  "if",
  "else",
  "for",
  "while",
  "in",
  "of",
  "def",
  "lambda",
  "raise",
  "with",
  "print",
  "requests",
  "fetch",
  "json",
  "curl",
  "GET",
  "POST",
  "PATCH",
  "PUT",
  "DELETE",
]);

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const tokenType = (token) => {
  if (/^(#.*|\/\/.*)$/.test(token)) return "t-cmt";
  if (/^['"`]/.test(token)) return "t-str";
  if (/^(true|false|null|True|False|None)$/.test(token)) return "t-bool";
  if (/^\d+(\.\d+)?$/.test(token)) return "t-num";
  if (/^--[a-z0-9-]+$/i.test(token) || /^-[A-Za-z]$/.test(token)) return "t-op";
  if (HIGHLIGHT_KEYWORDS.has(token)) return "t-kw";
  if (/^[A-Za-z_][\w-]*(?=\s*:)$/.test(token)) return "t-prop";
  return "t-prop";
};

const highlightCode = (source) => {
  const pattern =
    /(#.*$|\/\/.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:true|false|null|True|False|None)\b|\b\d+(?:\.\d+)?\b|--[a-z0-9-]+\b|-[A-Za-z]\b|\b[A-Za-z_][\w-]*(?=\s*:)\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/gm;

  let result = "";
  let cursor = 0;
  let match = null;

  while ((match = pattern.exec(source)) !== null) {
    const [token] = match;
    result += escapeHtml(source.slice(cursor, match.index));
    result += `<span class="${tokenType(token)}">${escapeHtml(token)}</span>`;
    cursor = match.index + token.length;
  }

  result += escapeHtml(source.slice(cursor));
  return result;
};

const SyntaxHighlight = {
  init() {
    document.querySelectorAll(".apipanel__pre, .apidoc-intro__code").forEach((pre) => {
      // Keep existing hand-marked blocks intact.
      if (pre.querySelector('[class^="t-"]')) return;

      const source = pre.textContent ?? "";
      if (!source.trim()) return;

      pre.innerHTML = highlightCode(source);
    });
  },
};

const copyToClipboard = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      Object.assign(ta.style, {
        position: "fixed",
        opacity: "0",
        top: "0",
        left: "0",
      });
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      return true;
    } catch {
      return false;
    }
  }
};

const UnifiedSections = {
  init() {
    const page = document.querySelector(".apidocs-page");
    const panelDock = document.getElementById("apidocs-panel");
    if (!page || !panelDock) return;

    const panels = [...panelDock.querySelectorAll(".apipanel[data-panel-id]")];
    if (!panels.length) return;

    const panelMap = new Map(
      panels.map((panel) => [panel.dataset.panelId, panel]),
    );

    const blocks = [
      ...document.querySelectorAll(
        ".apidoc-section[data-sticky-panel], .apidoc-method[data-sticky-panel]",
      ),
    ].filter((block) => {
      if (!(block instanceof HTMLElement)) return false;

      // Skip group sections that contain nested methods;
      // code panel should be attached to concrete methods.
      if (
        block.classList.contains("apidoc-section") &&
        block.querySelector(".apidoc-method[data-sticky-panel]")
      ) {
        return false;
      }

      return true;
    });

    blocks.forEach((block) => {
      if (block.querySelector(":scope > .apidoc-method-layout")) return;

      const panelId = block.dataset.stickyPanel;
      if (!panelId) return;

      const panel = panelMap.get(panelId);
      if (!panel) return;

      const layout = document.createElement("div");
      layout.className = "apidoc-method-layout";

      const main = document.createElement("div");
      main.className = "apidoc-method-main";

      const code = document.createElement("aside");
      code.className = "apidoc-method-code";

      while (block.firstChild) {
        main.appendChild(block.firstChild);
      }

      code.appendChild(panel);
      layout.append(main, code);
      block.appendChild(layout);
    });

    if (!panelDock.querySelector(".apipanel")) {
      panelDock.setAttribute("hidden", "true");
    }
  },
};

const LangTabs = {
  init() {
    this.syncAll();

    document.addEventListener("click", (e) => {
      const tab = e.target.closest(".apipanel__lang-tab");
      if (!tab) return;
      this.activate(tab);
    });
  },

  syncAll() {
    document
      .querySelectorAll(".apipanel")
      .forEach((panel) => this.syncPanel(panel));
  },

  syncPanel(panel) {
    const tabs = [...panel.querySelectorAll(".apipanel__lang-tab")];
    if (!tabs.length) return;

    const activeTab =
      tabs.find((tab) => tab.dataset.active === "true") ||
      tabs.find((tab) => tab.getAttribute("aria-selected") === "true") ||
      tabs[0];

    this.activate(activeTab, { normalizeOnly: true });
  },

  activate(tab, { normalizeOnly = false } = {}) {
    const panel = tab.closest(".apipanel");
    if (!panel) return;

    const tabs = [...panel.querySelectorAll(".apipanel__lang-tab")];
    tabs.forEach((item) => {
      item.setAttribute("aria-selected", item === tab ? "true" : "false");
    });
    markActiveState(tabs, tab);

    const { lang = "", target = "" } = tab.dataset;
    const snippets = [...panel.querySelectorAll(".apipanel__code-snippet")];

    let snippet = null;
    if (target && lang) {
      snippet = panel.querySelector(`#${target}-${lang}`);
    }

    if (!snippet) {
      snippet =
        snippets.find((item) => item.dataset.active === "true") ||
        snippets[0] ||
        null;
    }

    markActiveState(snippets, snippet);

    const copyBtn = tab
      .closest(".apipanel__section")
      ?.querySelector(".apipanel__copy");
    if (copyBtn && snippet?.id) {
      copyBtn.dataset.copyTarget = snippet.id;
    }

    if (!normalizeOnly && snippet && snippet.id && !target) {
      const [prefix, maybeLang] = snippet.id.split(/-(?=[^-]+$)/);
      if (prefix && maybeLang) {
        tab.dataset.target = prefix;
        tab.dataset.lang = maybeLang;
      }
    }
  },
};

const RespTabs = {
  init() {
    this.syncAll();

    document.addEventListener("click", (e) => {
      const tab = e.target.closest(".apipanel__resp-tab");
      if (!tab) return;
      this.activate(tab);
    });
  },

  syncAll() {
    document
      .querySelectorAll(".apipanel")
      .forEach((panel) => this.syncPanel(panel));
  },

  syncPanel(panel) {
    const tabs = [...panel.querySelectorAll(".apipanel__resp-tab")];
    if (!tabs.length) return;

    const activeTab =
      tabs.find((tab) => tab.dataset.active === "true") ||
      tabs.find((tab) => tab.getAttribute("aria-selected") === "true") ||
      tabs[0];

    this.activate(activeTab);
  },

  activate(tab) {
    const panel = tab.closest(".apipanel");
    if (!panel) return;

    const tabs = [...panel.querySelectorAll(".apipanel__resp-tab")];
    tabs.forEach((item) => {
      item.setAttribute("aria-selected", item === tab ? "true" : "false");
    });
    markActiveState(tabs, tab);

    const respPanels = [...panel.querySelectorAll(".apipanel__resp-panel")];
    const respId = tab.dataset.resp;

    let activePanel = respId ? panel.querySelector(`#resp-${respId}`) : null;

    if (!activePanel) {
      const idx = tabs.indexOf(tab);
      activePanel =
        respPanels[idx] ||
        respPanels.find((item) => item.dataset.active === "true") ||
        respPanels[0] ||
        null;
    }

    const wrap = tab.closest(".apipanel__resp-wrap");
    if (wrap) wrap.dataset.expandedAll = "false";

    markActiveState(respPanels, activePanel);
  },
};

const ResponseAccordion = {
  init() {
    const setBodyHeight = (item) => {
      const body = item.querySelector(".apidoc-response__body");
      if (!body) return;
      body.style.setProperty("--resp-body-max-height", `${body.scrollHeight}px`);
    };

    document.querySelectorAll(".apidoc-response.is-open").forEach((item) => {
      setBodyHeight(item);
    });

    window.addEventListener(
      "resize",
      debounce(() => {
        document.querySelectorAll(".apidoc-response.is-open").forEach((item) => {
          setBodyHeight(item);
        });
      }, 120),
      { passive: true },
    );

    document.addEventListener("click", (e) => {
      const trigger = e.target.closest(".apidoc-response__trigger");
      if (!trigger) return;

      const item = trigger.closest(".apidoc-response");
      if (!item) return;

      setBodyHeight(item);
      const isOpen = item.classList.contains(CSS.OPEN);

      if (isOpen) {
        requestAnimationFrame(() => {
          item.classList.remove(CSS.OPEN);
          trigger.setAttribute("aria-expanded", "false");
        });
        return;
      }

      item.classList.add(CSS.OPEN);
      trigger.setAttribute("aria-expanded", "true");
      requestAnimationFrame(() => setBodyHeight(item));
    });
  },
};

const CopyButton = {
  init() {
    document.addEventListener("click", (e) => {
      const btn = e.target.closest(".apipanel__copy");
      if (!btn) return;
      this.copy(btn);
    });
  },

  async copy(btn) {
    const targetId = btn.dataset.copyTarget;
    const codeWrap = btn.closest(".apipanel__code-wrap");
    const source = targetId
      ? document.getElementById(targetId)
      : codeWrap?.querySelector('.apipanel__code-snippet[data-active="true"]');

    if (!source) return;

    const text = source.innerText ?? source.textContent ?? "";
    const initialText = btn.textContent;

    const ok = await copyToClipboard(text);
    if (!ok) return;

    btn.classList.add(CSS.COPIED);
    btn.textContent = "Скопировано!";
    setTimeout(() => {
      btn.classList.remove(CSS.COPIED);
      btn.textContent = initialText;
    }, 1800);
  },
};

const ResponseActions = {
  init() {
    this.normalizeActions();

    document.addEventListener("click", (e) => {
      const btn = e.target.closest(".apipanel__resp-actions button");
      if (!btn) return;

      const action = this.resolveAction(btn);
      if (!action) return;

      const panel = btn.closest(".apipanel");
      if (!panel) return;

      if (action === "copy") {
        this.copy(panel, btn);
        return;
      }

      if (action === "expand") {
        this.expandAll(panel);
        return;
      }

      if (action === "collapse") {
        this.collapseAll(panel);
      }
    });
  },

  normalizeActions() {
    document.querySelectorAll(".apipanel__resp-actions").forEach((actions) => {
      const buttons = [...actions.querySelectorAll("button")];
      if (!buttons.length) return;

      buttons.forEach((btn, index) => {
        if (btn.dataset.action) return;

        const text = (btn.textContent || "").trim().toLowerCase();
        if (text.includes("копир") || text.includes("copy")) {
          btn.dataset.action = "copy";
          return;
        }
        if (text.includes("развер") || text.includes("expand")) {
          btn.dataset.action = "expand";
          return;
        }
        if (text.includes("сверн") || text.includes("collapse")) {
          btn.dataset.action = "collapse";
          return;
        }

        // Fallback by position: copy / expand / collapse.
        if (index === 0) btn.dataset.action = "copy";
        if (index === 1) btn.dataset.action = "expand";
        if (index === 2) btn.dataset.action = "collapse";
      });
    });
  },

  resolveAction(btn) {
    if (btn.dataset.action) return btn.dataset.action;

    const text = (btn.textContent || "").trim().toLowerCase();
    if (text.includes("копир") || text.includes("copy")) return "copy";
    if (text.includes("развер") || text.includes("expand")) return "expand";
    if (text.includes("сверн") || text.includes("collapse")) return "collapse";

    return null;
  },

  getResponsePanels(panel) {
    return [...panel.querySelectorAll(".apipanel__resp-panel")];
  },

  getActiveResponsePanel(panel) {
    const active = panel.querySelector(
      '.apipanel__resp-panel[data-active="true"]',
    );
    if (active) return active;
    return this.getResponsePanels(panel)[0] || null;
  },

  preparePre(pre) {
    if (!pre.dataset.prettyText || !pre.dataset.compactText) {
      const raw = (pre.textContent || "").trim();
      let pretty = raw;
      let compact = raw.replace(/\s+/g, " ").trim();

      try {
        const parsed = JSON.parse(raw);
        pretty = JSON.stringify(parsed, null, 2);
        compact = JSON.stringify(parsed);
      } catch {
        // Keep graceful fallback for non-JSON examples.
      }

      pre.dataset.prettyText = pretty;
      pre.dataset.compactText = compact;
    }
  },

  renderPre(pre, mode) {
    this.preparePre(pre);
    const content =
      mode === "collapsed" ? pre.dataset.compactText : pre.dataset.prettyText;
    pre.dataset.viewMode = mode;
    pre.innerHTML = highlightCode(content);
  },

  expandAll(panel) {
    const wrap = panel.querySelector(".apipanel__resp-wrap");
    if (wrap) wrap.dataset.expandedAll = "true";

    this.getResponsePanels(panel).forEach((respPanel) => {
      respPanel.dataset.active = "true";
      const pre = respPanel.querySelector(".apipanel__pre");
      if (pre) this.renderPre(pre, "expanded");
    });
  },

  collapseAll(panel) {
    const wrap = panel.querySelector(".apipanel__resp-wrap");
    if (wrap) wrap.dataset.expandedAll = "false";

    const tabs = [...panel.querySelectorAll(".apipanel__resp-tab")];
    const respPanels = this.getResponsePanels(panel);

    let activePanel = this.getActiveResponsePanel(panel);
    const activeTab =
      tabs.find((tab) => tab.dataset.active === "true") || tabs[0] || null;

    if (activeTab && activeTab.dataset.resp) {
      activePanel =
        panel.querySelector(`#resp-${activeTab.dataset.resp}`) || activePanel;
    } else if (activeTab) {
      const idx = tabs.indexOf(activeTab);
      activePanel = respPanels[idx] || activePanel;
    }

    markActiveState(respPanels, activePanel);

    const pre = activePanel?.querySelector(".apipanel__pre");
    if (pre) this.renderPre(pre, "expanded");
  },

  async copy(panel, btn) {
    const wrap = panel.querySelector(".apipanel__resp-wrap");
    const expandedAll = wrap?.dataset.expandedAll === "true";

    const panels = expandedAll
      ? this.getResponsePanels(panel).filter(
          (item) => item.dataset.active === "true",
        )
      : [this.getActiveResponsePanel(panel)].filter(Boolean);

    const payload = panels
      .map(
        (item) =>
          item?.querySelector(".apipanel__pre")?.textContent?.trim() || "",
      )
      .filter(Boolean)
      .join("\n\n");

    if (!payload) return;
    const ok = await copyToClipboard(payload);
    if (!ok) return;

    const initialText = btn.textContent;
    btn.textContent = "Скопировано!";
    setTimeout(() => {
      btn.textContent = initialText;
    }, 1400);
  },
};

const SidebarSpy = {
  links: [],
  groups: [],
  targets: [],
  visibleIds: new Set(),
  observer: null,
  activeId: "",

  init() {
    this.links = [...document.querySelectorAll('.apinav-link[href^="#"]')];
    if (!this.links.length) return;

    this.groups = [...document.querySelectorAll(".apisec")]
      .map((sec) => {
        const trigger = sec.querySelector(".apisec__trigger");
        const items = sec.querySelector(".apisec__items");
        const links = [...sec.querySelectorAll('.apinav-link[href^="#"]')];
        if (!trigger || !items || !links.length) return null;
        return { sec, trigger, items, links };
      })
      .filter(Boolean);

    this.targets = this.links
      .map((link) => {
        const id = link.getAttribute("href")?.slice(1) || "";
        if (!id) return null;
        const el = document.getElementById(id);
        if (!el) return null;
        return { id, el, link };
      })
      .filter(Boolean);

    if (!this.targets.length) return;

    this.links.forEach((link) => link.setAttribute("aria-current", "false"));
    this.groups.forEach((group) => this.setGroupOpen(group, false));

    this.bindTriggers();
    this.buildObserver();
    this.update();

    window.addEventListener(
      "scroll",
      debounce(() => this.update(), 50),
      { passive: true },
    );
    window.addEventListener(
      "resize",
      debounce(() => {
        this.syncOpenHeights();
        this.rebuildObserver();
        this.update();
      }, 140),
      { passive: true },
    );
  },

  bindTriggers() {
    this.groups.forEach((group) => {
      group.trigger.addEventListener("click", () => {
        const willOpen = !group.items.classList.contains(CSS.OPEN);
        this.groups.forEach((item) => this.setGroupOpen(item, false));
        if (willOpen) this.setGroupOpen(group, true);
      });
    });
  },

  buildObserver() {
    const marginTop = getHeaderHeight() + 24;

    this.observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) this.visibleIds.add(entry.target.id);
          else this.visibleIds.delete(entry.target.id);
        });
        this.update();
      },
      {
        root: null,
        rootMargin: `-${marginTop}px 0px -55% 0px`,
        threshold: [0, 0.15, 0.4],
      },
    );

    this.targets.forEach((target) => this.observer.observe(target.el));
  },

  rebuildObserver() {
    if (this.observer) {
      this.observer.disconnect();
      this.visibleIds.clear();
    }
    this.buildObserver();
  },

  syncOpenHeights() {
    this.groups.forEach((group) => {
      if (!group.items.classList.contains(CSS.OPEN)) return;
      group.items.style.setProperty(
        "--section-max-height",
        `${group.items.scrollHeight}px`,
      );
    });
  },

  setGroupOpen(group, open) {
    const isOpen = group.items.classList.contains(CSS.OPEN);
    if (isOpen === open) {
      if (open) {
        group.items.style.setProperty(
          "--section-max-height",
          `${group.items.scrollHeight}px`,
        );
      }
      group.trigger.setAttribute("aria-expanded", open ? "true" : "false");
      return;
    }

    if (!open) {
      group.items.style.setProperty(
        "--section-max-height",
        `${group.items.scrollHeight}px`,
      );
      requestAnimationFrame(() => {
        group.trigger.setAttribute("aria-expanded", "false");
        group.trigger.classList.remove(CSS.OPEN);
        group.items.classList.remove(CSS.OPEN);
      });
      return;
    }

    group.trigger.setAttribute("aria-expanded", "true");
    group.trigger.classList.add(CSS.OPEN);
    group.items.classList.add(CSS.OPEN);

    const applyHeight = () => {
      group.items.style.setProperty(
        "--section-max-height",
        `${group.items.scrollHeight}px`,
      );
    };

    applyHeight();
    requestAnimationFrame(applyHeight);
  },

  pickActiveId() {
    const anchorTop = getHeaderHeight() + 40;

    const visibleTargets = this.targets.filter((target) =>
      this.visibleIds.has(target.id),
    );
    if (visibleTargets.length) {
      visibleTargets.sort(
        (a, b) =>
          Math.abs(a.el.getBoundingClientRect().top - anchorTop) -
          Math.abs(b.el.getBoundingClientRect().top - anchorTop),
      );
      return visibleTargets[0].id;
    }

    let fallback = "";
    this.targets.forEach((target) => {
      if (target.el.getBoundingClientRect().top <= anchorTop) {
        fallback = target.id;
      }
    });

    return fallback || this.targets[0].id;
  },

  update() {
    const nextId = this.pickActiveId();
    if (!nextId) return;

    this.activeId = nextId;

    let activeLink = null;
    this.links.forEach((link) => {
      const id = link.getAttribute("href")?.slice(1);
      const isCurrent = id === nextId;
      link.setAttribute("aria-current", isCurrent ? "true" : "false");
      if (isCurrent) activeLink = link;
    });

    this.groups.forEach((group) => {
      const isCurrentGroup = !!activeLink && group.links.includes(activeLink);
      this.setGroupOpen(group, isCurrentGroup);
      group.trigger.setAttribute(
        "aria-current",
        isCurrentGroup ? "true" : "false",
      );
    });
  },
};

const AnchorNav = {
  init() {
    document.addEventListener("click", (e) => {
      const link = e.target.closest('a[href^="#"]');
      if (!link) return;

      const href = link.getAttribute("href");
      if (!href || href === "#") return;

      const target = document.querySelector(href);
      if (!target || !target.closest(".apidocs-page")) return;

      e.preventDefault();

      const offset = getHeaderHeight() + 24;
      const top = target.getBoundingClientRect().top + window.scrollY - offset;
      window.scrollTo({ top, behavior: "smooth" });
    });
  },
};

document.addEventListener("DOMContentLoaded", () => {
  UnifiedSections.init();
  SyntaxHighlight.init();
  LangTabs.init();
  RespTabs.init();
  ResponseAccordion.init();
  CopyButton.init();
  ResponseActions.init();
  SidebarSpy.init();
  AnchorNav.init();
});
