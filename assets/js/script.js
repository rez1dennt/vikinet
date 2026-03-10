(() => {
  "use strict";

  /* ================= SHARED HELPERS ================= */
  const MOBILE_BREAKPOINT = 992;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const runSafe = (name, fn) => {
    try {
      fn();
    } catch (e) {
      console.error(`[main] ${name}`, e);
    }
  };
  const isMobile = () => window.innerWidth <= MOBILE_BREAKPOINT;

  const createScrollLocker = (() => {
    const html = document.documentElement;
    const body = document.body;
    let locks = 0;
    let saved = null;

    const applyLock = () => {
      const scrollbarW = Math.max(0, window.innerWidth - html.clientWidth);
      saved = {
        htmlOv: html.style.overflow,
        bodyOv: body.style.overflow,
        bodyPR: body.style.paddingRight,
      };
      html.style.overflow = "hidden";
    
      if (scrollbarW > 0) body.style.paddingRight = `${scrollbarW}px`;
    };

    const releaseLock = () => {
      if (!saved) return;
      html.style.overflow = saved.htmlOv;
      body.style.overflow = saved.bodyOv;
      body.style.paddingRight = saved.bodyPR;
      saved = null;
    };

    return () => {
      let active = false;

      return {
        lock() {
          if (active) return;
          if (locks === 0) applyLock();
          locks += 1;
          active = true;
        },
        unlock() {
          if (!active) return;
          active = false;
          locks = Math.max(0, locks - 1);
          if (locks === 0) releaseLock();
        },
      };
    };
  })();

  const ensurePageScrollUnlocked = () => {
    document.documentElement.style.overflow = "";
    document.body.style.overflow = "";
    document.body.style.paddingRight = "";
    document.body.classList.remove("page--menu-open");
    const burger = $("[data-burger]");
    if (burger) {
      burger.classList.remove("is-open");
      burger.setAttribute("aria-expanded", "false");
      burger.setAttribute("aria-label", "Открыть меню");
    }
    const header = $(".site-header");
    if (header) header.classList.remove("site-header--menu-open");
    const mobileMenu = $("[data-mobile-menu]");
    if (mobileMenu) mobileMenu.classList.remove("is-open");
  };

  const initDocsStickyOffset = () => {
    const docsRoot = $(".docs-page");
    if (!docsRoot) return;

    const html = document.documentElement;
    const headerEl = $(".site-header");
    const calcOffset = () => {
      const headerHeight = headerEl
        ? Math.ceil(headerEl.getBoundingClientRect().height)
        : 0;
      html.style.setProperty("--docs-sticky-top", `${headerHeight + 12}px`);
      html.style.setProperty("--docs-scroll-margin", `${headerHeight + 16}px`);
    };

    calcOffset();
    window.addEventListener("resize", calcOffset, { passive: true });
    window.addEventListener("orientationchange", calcOffset, { passive: true });
  };

  /* ================= HEADER LOGIC ================= */
  const initMegaMenu = () => {
    const items = $$("[data-nav-item]");
    if (!items.length) return;

    const header = $(".site-header");
    const locker = createScrollLocker();
    const shouldLockScroll = true;
    const updateMegaMenuTop = () => {
      if (isMobile()) return;
      const headerBottom = header ? header.getBoundingClientRect().bottom : 0;
      const top = Math.max(0, Math.round(headerBottom + 10));
      document.documentElement.style.setProperty("--mega-menu-top", `${top}px`);
    };

    const hasOpenDropdown = () =>
      items.some((item) => {
        const dropdown = $("[data-dropdown]", item);
        return dropdown && dropdown.classList.contains("is-open");
      });

    const syncScrollLock = () => {
      if (!shouldLockScroll) return;
      if (hasOpenDropdown()) locker.lock();
      else locker.unlock();
    };

    const closeItem = (item, skipSync = false) => {
      const trigger = $("[data-nav-trigger]", item);
      const dropdown = $("[data-dropdown]", item);
      if (!trigger || !dropdown) return;
      trigger.setAttribute("aria-expanded", "false");
      dropdown.classList.remove("is-open");
      if (!skipSync) syncScrollLock();
    };

    const openItem = (item) => {
      if (isMobile()) return;
      updateMegaMenuTop();
      const trigger = $("[data-nav-trigger]", item);
      const dropdown = $("[data-dropdown]", item);
      if (!trigger || !dropdown) return;
      items.forEach((other) => {
        if (other !== item) closeItem(other, true);
      });
      trigger.setAttribute("aria-expanded", "true");
      dropdown.classList.add("is-open");
      syncScrollLock();
    };

    const closeAll = () => {
      items.forEach((item) => closeItem(item, true));
      syncScrollLock();
    };

    updateMegaMenuTop();

    items.forEach((item) => {
      const trigger = $("[data-nav-trigger]", item);
      const dropdown = $("[data-dropdown]", item);
      if (!trigger || !dropdown) return;
      trigger.addEventListener("click", (e) => {
        if (isMobile()) return;
        e.stopPropagation();
        const isOpen = dropdown.classList.contains("is-open");
        if (isOpen) closeAll();
        else openItem(item);
      });
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest("[data-nav-item]")) closeAll();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAll();
    });

    window.addEventListener("resize", () => {
      updateMegaMenuTop();
      if (isMobile()) closeAll();
    });
    window.addEventListener("orientationchange", updateMegaMenuTop, {
      passive: true,
    });
  };

  /* ─── CHANGED: categories switch on CLICK only — no mouseenter ─── */
  const initMegaMenuCategories = () => {
    $$("[data-dropdown]").forEach((dropdown) => {
      const categories = $$("[data-category]", dropdown);
      const panels = $$("[data-panel]", dropdown);

      if (!categories.length || !panels.length) return;

      const switchCategory = (key) => {
        categories.forEach((cat) => {
          cat.classList.toggle(
            "is-active",
            cat.getAttribute("data-category") === key,
          );
        });
        panels.forEach((panel) => {
          panel.classList.toggle(
            "is-active",
            panel.getAttribute("data-panel") === key,
          );
        });
      };

      categories.forEach((cat) => {
        const key = cat.getAttribute("data-category");
        if (!key) return;
        /* Click only — mouseenter intentionally removed */
        cat.addEventListener("click", () => switchCategory(key));
      });
    });
  };

  const initBurgerMenu = () => {
    const header = $(".site-header");
    const burger = $("[data-burger]");
    const menu = $("[data-mobile-menu]");
    const overlay = $("[data-mobile-overlay]");

    if (!header || !burger || !menu) return;

    const locker = createScrollLocker();

    const setBurgerState = (open) => {
      burger.setAttribute("aria-expanded", String(open));
      burger.setAttribute("aria-label", "Открыть меню");
      header.classList.toggle("site-header--menu-open", open);
    };

    const setMenuState = (open) => {
      menu.classList.toggle("is-open", open);
      setBurgerState(open);
      if (open) {
        locker.lock();
      } else {
        if (typeof menu.__resetMobileSubmenu === "function") {
          menu.__resetMobileSubmenu();
        }
        locker.unlock();
      }
    };

    const close = () => setMenuState(false);
    const open = () => setMenuState(true);

    burger.addEventListener("click", () => {
      menu.classList.contains("is-open") ? close() : open();
    });

    if (overlay) overlay.addEventListener("click", close);
    menu.addEventListener("click", (e) => {
      if (e.target.closest("[data-mobile-close]")) {
        e.preventDefault();
        close();
        return;
      }
      if (e.target.closest("a")) close();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && menu.classList.contains("is-open")) close();
    });

    window.addEventListener("resize", () => {
      if (!isMobile()) close();
    });

    window.addEventListener("orientationchange", () => {
      requestAnimationFrame(() => {
        if (menu.classList.contains("is-open")) {
        }
      });
    });

    setBurgerState(menu.classList.contains("is-open"));
  };

  const initMobileNav = () => {
    const menu = $("[data-mobile-menu]");
    if (!menu) return;

    const navItems = $$("[data-nav-item]", menu);
    if (!navItems.length) return;

    const mobileFooter = $(".main-nav__mob-footer", menu);
    const mobileActions = $(".main-nav__mobile-actions", menu);
    const detailView = document.createElement("section");
    detailView.className = "mobile-submenu-view";
    detailView.setAttribute("aria-hidden", "true");
    detailView.innerHTML = `
      <div class="mobile-submenu-view__topbar">
        <button class="mobile-submenu-view__back" type="button" data-mobile-submenu-back>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M12 5l-5 5 5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span data-mobile-submenu-title>Раздел</span>
        </button>
      </div>
      <div class="mobile-submenu-view__chooser" data-mobile-submenu-chooser>
        <button class="mobile-submenu-view__chooser-btn" type="button" aria-expanded="false" data-mobile-submenu-chooser-btn>
          <span data-mobile-submenu-current>Категория</span>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M5 7l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
        <div class="mobile-submenu-view__chooser-list" data-mobile-submenu-chooser-list></div>
      </div>
      <div class="mobile-submenu-view__cards" data-mobile-submenu-cards></div>
    `;

    menu.insertBefore(detailView, mobileFooter || mobileActions || null);

    const backBtn = $("[data-mobile-submenu-back]", detailView);
    const titleNode = $("[data-mobile-submenu-title]", detailView);
    const chooser = $("[data-mobile-submenu-chooser]", detailView);
    const chooserBtn = $("[data-mobile-submenu-chooser-btn]", detailView);
    const chooserCurrent = $("[data-mobile-submenu-current]", detailView);
    const chooserList = $("[data-mobile-submenu-chooser-list]", detailView);
    const cardsMount = $("[data-mobile-submenu-cards]", detailView);

    const cleanText = (value) => String(value || "").replace(/\s+/g, " ").trim();
    const getTriggerTitle = (trigger) => {
      const clone = trigger.cloneNode(true);
      $$("svg", clone).forEach((icon) => icon.remove());
      return cleanText(clone.textContent);
    };
    const getCategoryLabel = (node) => cleanText(node.textContent.replace(/→.*/, ""));
    const getCards = (scope) =>
      $$(".mega-menu__card", scope).map((card) => ({
        href: card.getAttribute("href") || "#",
        target: card.getAttribute("target") || "",
        rel: card.getAttribute("rel") || "",
        html: card.innerHTML,
      }));

    const modelByItem = new WeakMap();
    const buildModel = (item) => {
      if (modelByItem.has(item)) return modelByItem.get(item);

      const trigger = $("[data-nav-trigger]", item);
      const dropdown = $("[data-dropdown]", item);
      if (!trigger || !dropdown) return null;

      const panels = $$("[data-panel]", dropdown);
      const categoryNodes = $$("[data-category]", dropdown).filter((cat) =>
        cat.getAttribute("data-category"),
      );

      const categories = categoryNodes
        .map((cat) => {
          const key = cat.getAttribute("data-category");
          const panel = panels.find((p) => p.getAttribute("data-panel") === key);
          return panel
            ? {
                key,
                label: getCategoryLabel(cat),
                cards: getCards(panel),
              }
            : null;
        })
        .filter(Boolean)
        .filter((entry) => entry.cards.length);

      const activeCategoryNode = categoryNodes.find((cat) =>
        cat.classList.contains("is-active"),
      );
      const fallbackCategory = categories[0] || null;
      const activeCategoryKey =
        (activeCategoryNode && activeCategoryNode.getAttribute("data-category")) ||
        (fallbackCategory && fallbackCategory.key) ||
        "";

      const model = {
        title: getTriggerTitle(trigger),
        categories,
        activeCategoryKey,
        cards: categories.length ? [] : getCards(dropdown),
      };
      modelByItem.set(item, model);
      return model;
    };

    let activeModel = null;
    let activeCategoryKey = "";

    const closeChooser = () => {
      chooser.classList.remove("is-open");
      chooserBtn.setAttribute("aria-expanded", "false");
    };

    const renderCards = (cards) => {
      cardsMount.innerHTML = "";
      if (!cards.length) {
        const empty = document.createElement("p");
        empty.className = "mobile-submenu-view__empty";
        empty.textContent = "Раздел пока пуст.";
        cardsMount.appendChild(empty);
        return;
      }

      const panel = document.createElement("div");
      panel.className = "mobile-submenu-view__cards-panel";

      cards.forEach((card) => {
        const link = document.createElement("a");
        link.className = "mobile-submenu__card";
        link.href = card.href;
        if (card.target) link.target = card.target;
        if (card.rel) link.rel = card.rel;
        link.innerHTML = card.html;
        panel.appendChild(link);
      });

      cardsMount.appendChild(panel);
    };

    const renderChooser = () => {
      if (!activeModel) return;

      const hasCategories = activeModel.categories.length > 1;
      chooser.classList.toggle("is-hidden", !hasCategories);
      chooserList.innerHTML = "";
      closeChooser();

      if (!hasCategories) return;

      activeModel.categories.forEach((category) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mobile-submenu-view__chooser-item";
        if (category.key === activeCategoryKey) btn.classList.add("is-active");
        btn.textContent = category.label;
        btn.setAttribute("data-category-key", category.key);
        chooserList.appendChild(btn);
      });

      const current =
        activeModel.categories.find((cat) => cat.key === activeCategoryKey) ||
        activeModel.categories[0];
      if (current) chooserCurrent.textContent = current.label;
    };

    const renderActive = () => {
      if (!activeModel) return;
      renderChooser();
      if (activeModel.categories.length) {
        const current =
          activeModel.categories.find((cat) => cat.key === activeCategoryKey) ||
          activeModel.categories[0];
        if (!current) return;
        activeCategoryKey = current.key;
        chooserCurrent.textContent = current.label;
        renderCards(current.cards);
        return;
      }
      renderCards(activeModel.cards);
    };

    const closeSubmenu = () => {
      activeModel = null;
      activeCategoryKey = "";
      detailView.classList.remove("is-open");
      detailView.setAttribute("aria-hidden", "true");
      menu.classList.remove("main-nav--submenu-open");
      closeChooser();
      navItems.forEach((item) => {
        const trigger = $("[data-nav-trigger]", item);
        if (trigger) trigger.setAttribute("aria-expanded", "false");
      });
    };

    menu.__resetMobileSubmenu = closeSubmenu;

    const openSubmenu = (item) => {
      const trigger = $("[data-nav-trigger]", item);
      const model = buildModel(item);
      if (!trigger || !model) return;

      activeModel = model;
      activeCategoryKey =
        model.activeCategoryKey ||
        (model.categories[0] && model.categories[0].key) ||
        "";

      if (titleNode) titleNode.textContent = model.title || "Раздел";
      navItems.forEach((entry) => {
        const btn = $("[data-nav-trigger]", entry);
        if (btn) btn.setAttribute("aria-expanded", String(entry === item));
      });

      detailView.classList.add("is-open");
      detailView.setAttribute("aria-hidden", "false");
      menu.classList.add("main-nav--submenu-open");
      renderActive();
    };

    navItems.forEach((item) => {
      const trigger = $("[data-nav-trigger]", item);
      if (!trigger) return;

      trigger.addEventListener("click", (e) => {
        if (!isMobile()) return;
        e.preventDefault();
        e.stopPropagation();
        openSubmenu(item);
      });
    });

    if (backBtn) {
      backBtn.addEventListener("click", () => {
        if (!isMobile()) return;
        closeSubmenu();
      });
    }

    if (chooserBtn) {
      chooserBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!activeModel || activeModel.categories.length <= 1) return;
        const willOpen = !chooser.classList.contains("is-open");
        chooser.classList.toggle("is-open", willOpen);
        chooserBtn.setAttribute("aria-expanded", String(willOpen));
      });
    }

    if (chooserList) {
      chooserList.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-category-key]");
        if (!btn || !activeModel) return;
        const key = btn.getAttribute("data-category-key");
        if (!key || key === activeCategoryKey) {
          closeChooser();
          return;
        }
        activeCategoryKey = key;
        renderActive();
      });
    }

    document.addEventListener("click", (e) => {
      if (!menu.classList.contains("main-nav--submenu-open")) return;
      if (!e.target.closest("[data-mobile-submenu-chooser]")) closeChooser();
    });

    window.addEventListener("resize", () => {
      if (!isMobile()) closeSubmenu();
    });
  };

  /* ================= NAVIGATION ================= */
  const initSimpleTabs = () => {
    const root = $("[data-tabs]");
    if (!root) return;

    const tabs = $$("[data-tab]", root);
    const panels = $$("[data-panel]", root);

    const switchTab = (key) => {
      tabs.forEach((tab) => {
        const active = tab.getAttribute("data-tab") === key;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", String(active));
      });
      panels.forEach((panel) => {
        panel.classList.toggle(
          "is-active",
          panel.getAttribute("data-panel") === key,
        );
      });
    };

    tabs.forEach((tab) =>
      tab.addEventListener("click", () =>
        switchTab(tab.getAttribute("data-tab")),
      ),
    );
  };

  const SNIPPETS = {
    api: {
      lang: "JavaScript",
      docsUrl: "docs.html",
      code: "fetch('https://api.timeweb.cloud/api/v1/servers', {\n  method: 'POST',\n  headers: {\n    'Content-Type': 'application/json',\n    'Authorization': 'Bearer ${TIMEWEB_CLOUD_TOKEN}'\n  },\n  body: JSON.stringify({\n    is_ddos_guard: false,\n    os_id: 65,\n    bandwidth: 200,\n    comment: 'comment',\n    name: 'name',\n    preset_id: 122,\n    is_local_network: false\n  })\n});",
    },
    terraform: {
      lang: "HCL",
      docsUrl: "docs.html",
      code: 'terraform {\n  required_providers {\n    twc = {\n      source = "timeweb-cloud/timeweb-cloud"\n      version = ">= 1.4.4"\n    }\n  }\n}\n\nprovider "twc" {\n  token = "YOUR_TIMEWEB_CLOUD_TOKEN"\n}\n\ndata "twc_configurator" "configurator" {\n  location = "ru-1"\n  disk_type = "nvme"\n}',
    },
    cli: {
      lang: "Bash",
      docsUrl: "docs.html",
      code: "twc server list-presets -f location:ru-1,disk_type:nvme\ntwc server list-os-images\ntwc server create --name my-nextcloud --preset-id 2451\ntwc server list",
    },
    cloudinit: {
      lang: "cloud-config",
      docsUrl: "docs.html",
      code: "#cloud-config\npackage_update: true\npackages:\n  - apache2\n  - php-mysql\n  - mysql-server\nruncmd:\n  - [ find, /var/www, -type, d, -exec, chmod, 2775, {}, \\; ]\nwrite_files:\n  - path: /var/www/html/phpinfo.php\n    owner: www-data:www-data\n    content: |\n      <?php phpinfo(); ?>",
    },
  };

  const KEYWORDS = {
    fetch: 1,
    method: 1,
    headers: 1,
    body: 1,
    JSON: 1,
    stringify: 1,
    terraform: 1,
    required_providers: 1,
    provider: 1,
    data: 1,
    packages: 1,
    runcmd: 1,
    write_files: 1,
    package_update: 1,
    true: 1,
    false: 1,
    null: 1,
  };
  const esc = (v) =>
    String(v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  const tokenClass = (t) => {
    if (/^(#.*|\/\/.*)$/.test(t)) return "comment";
    if (/^['"`]/.test(t)) return "string";
    if (/^(true|false|null)$/.test(t)) return "boolean";
    if (/^\d+(\.\d+)?$/.test(t)) return "number";
    if (/^--[a-z0-9-]+$/i.test(t)) return "operator";
    if (KEYWORDS[t]) return "keyword";
    return "property";
  };
  const highlight = (src) => {
    const pat =
      /(#.*$|\/\/.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:true|false|null)\b|\b\d+(?:\.\d+)?\b|--[a-z0-9-]+\b|\b[A-Za-z_][\w-]*(?=\s*:)\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/gm;
    let out = "",
      cur = 0,
      m;
    while ((m = pat.exec(src)) !== null) {
      out += esc(src.slice(cur, m.index));
      out += `<span class="automation-code__token automation-code__token--${tokenClass(m[0])}">${esc(m[0])}</span>`;
      cur = m.index + m[0].length;
    }
    return out + esc(src.slice(cur));
  };

  const copyText = (text) => {
    if (!text) return Promise.resolve(false);
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard
        .writeText(text)
        .then(() => true)
        .catch(() => false);
    }
    try {
      const ta = Object.assign(document.createElement("textarea"), {
        value: text,
        readOnly: true,
      });
      ta.style.cssText = "position:fixed;left:-9999px";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return Promise.resolve(ok);
    } catch {
      return Promise.resolve(false);
    }
  };

  const initAutomationTabs = () => {
    const root = $("[data-automation]");
    if (!root) return;

    const tabs = $$("[data-automation-tab]", root);
    const langEl = $("[data-automation-lang]", root);
    const docsEl = $("[data-automation-docs]", root);
    const codeEl = $("[data-automation-code]", root);
    const pre = $(".automation-code__body", root);
    const copyBtn = $("[data-automation-copy]", root);

    if (!tabs.length || !langEl || !codeEl) return;

    let curCode = "";

    const setTab = (key) => {
      const s = SNIPPETS[key] || SNIPPETS.api;
      tabs.forEach((t) => {
        const a = t.getAttribute("data-automation-tab") === key;
        t.classList.toggle("is-active", a);
        t.setAttribute("aria-selected", String(a));
      });
      langEl.textContent = s.lang;
      curCode = s.code;
      codeEl.innerHTML = highlight(curCode);
      if (docsEl) {
        docsEl.href = s.docsUrl || "#";
      }
      if (pre) {
        pre.scrollTop = 0;
        pre.scrollLeft = 0;
      }
    };

    tabs.forEach((t) => {
      t.addEventListener("click", () =>
        setTab(t.getAttribute("data-automation-tab") || "api"),
      );
      t.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setTab(t.getAttribute("data-automation-tab") || "api");
        }
      });
    });

    if (copyBtn) {
      let timer = null;
      copyBtn.addEventListener("click", () => {
        copyText(curCode).then((ok) => {
          copyBtn.classList.remove("is-copied");
          copyBtn.setAttribute("aria-label", ok ? "Скопировано" : "Не удалось");
          if (ok) copyBtn.classList.add("is-copied");
          clearTimeout(timer);
          timer = setTimeout(() => {
            copyBtn.classList.remove("is-copied");
            copyBtn.setAttribute("aria-label", "Скопировать код");
          }, 1200);
        });
      });
    }

    const def =
      root.querySelector("[data-automation-tab].is-active") || tabs[0];
    setTab(def ? def.getAttribute("data-automation-tab") : "api");
  };

  const createInfiniteSlider = (slider) => {
    const viewport = $("[data-slider-viewport]", slider);
    const track = $(".slider__track", slider);
    const prevBtn = $("[data-slider-prev]", slider);
    const nextBtn = $("[data-slider-next]", slider);
    if (!viewport || !track || !prevBtn || !nextBtn) return;

    let base = $$(".slider__slide:not(.slider__slide--clone)", track);
    if (base.length < 2) return;

    const visDesk = parseInt(
      slider.getAttribute("data-slider-visible-desktop") || "2",
      10,
    );
    const visMob = parseInt(
      slider.getAttribute("data-slider-visible-mobile") || "1",
      10,
    );
    const maxW = parseInt(
      slider.getAttribute("data-slider-max-width") || "0",
      10,
    );

    let gap = 0,
      slideW = 0,
      clones = 1,
      idx = 0,
      animating = false,
      inited = false;
    let resizeT = null,
      transT = null;

    const vis = () => (window.innerWidth <= 767 ? visMob : visDesk);
    const readGap = () => {
      const s = window.getComputedStyle(track);
      gap = parseFloat(s.gap || s.columnGap || "0") || 0;
    };
    const logIdx = () => {
      const r = idx - clones;
      return ((r % base.length) + base.length) % base.length;
    };
    const setW = (s) => {
      const w = `${slideW}px`;
      Object.assign(s.style, {
        flex: `0 0 ${w}`,
        width: w,
        minWidth: w,
        maxWidth: w,
      });
    };
    const setTr = (on) => {
      track.style.transition = on ? "transform .45s ease" : "none";
    };
    const render = () => {
      track.style.transform = `translate3d(${-(idx * (slideW + gap))}px, 0, 0)`;
    };
    const jump = (i) => {
      setTr(false);
      idx = i;
      render();
      track.offsetHeight;
      setTr(true);
    };

    const rebuild = () => {
      const logical = inited ? logIdx() : 0;
      $$(".slider__slide--clone", track).forEach((c) => c.remove());
      base = $$(".slider__slide:not(.slider__slide--clone)", track);
      if (base.length < 2) return;
      readGap();
      const cnt = Math.max(1, vis());
      const vpW = viewport.clientWidth;
      const wByVP = (vpW - gap * (cnt - 1)) / cnt;
      slideW = maxW > 0 ? Math.min(maxW, wByVP) : wByVP;
      clones = Math.min(cnt, base.length);
      base.forEach(setW);
      const starts = base.slice(-clones).map((s) => {
        const c = s.cloneNode(true);
        c.classList.add("slider__slide--clone");
        c.setAttribute("aria-hidden", "true");
        return c;
      });
      const ends = base.slice(0, clones).map((s) => {
        const c = s.cloneNode(true);
        c.classList.add("slider__slide--clone");
        c.setAttribute("aria-hidden", "true");
        return c;
      });
      starts.reverse().forEach((c) => track.insertBefore(c, track.firstChild));
      ends.forEach((c) => track.appendChild(c));
      $$(".slider__slide", track).forEach(setW);
      jump(clones + logical);
      animating = false;
      inited = true;
    };

    const finish = () => {
      if (idx >= base.length + clones) jump(idx - base.length);
      else if (idx < clones) jump(idx + base.length);
      animating = false;
      clearTimeout(transT);
      transT = null;
    };

    const move = (d) => {
      if (animating) return;
      animating = true;
      idx += d;
      render();
      clearTimeout(transT);
      transT = setTimeout(finish, 520);
    };

    prevBtn.addEventListener("click", () => move(-1));
    nextBtn.addEventListener("click", () => move(1));
    track.addEventListener("transitionend", (e) => {
      if (e.propertyName === "transform") finish();
    });
    window.addEventListener("resize", () => {
      clearTimeout(resizeT);
      resizeT = setTimeout(rebuild, 120);
    });
    rebuild();
  };

  const initSliders = () => $$("[data-slider]").forEach(createInfiniteSlider);

  /* ================= COMMON ACTIONS ================= */
  const initDismiss = () => {
    $$("[data-dismiss]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const block = btn.closest("[data-dismissible]");
        if (block) block.remove();
      });
    });
  };

  /* ================= DOCS MENU ================= */
  const DOCS_SNIPPET_META = [
    { key: "js", label: "JavaScript" },
    { key: "python", label: "Python" },
    { key: "curl", label: "cURL" },
  ];

  const DOCS_METHOD_CLASS = {
    get: "method--get",
    post: "method--post",
    delete: "method--delete",
    patch: "method--patch",
    put: "method--put",
  };

  const DOCS_DYNAMIC_EXAMPLES = [
    {
      id: "servers-filtered-list",
      title: "Список активных серверов",
      text: "Выводит только включенные серверы и ограничивает ответ по количеству записей.",
      method: "GET",
      path: "/api/v1/servers?status=on&limit=10",
      endpointDesc:
        "Фильтр по статусу и размеру выборки для дашборда мониторинга.",
      snippets: {
        js: `const res = await fetch('https://api.timeweb.cloud/api/v1/servers?status=on&limit=10', {
  headers: { Authorization: \`Bearer \${TOKEN}\` }
});
const { servers } = await res.json();
console.log(servers.map((server) => ({ id: server.id, name: server.name })));`,
        python: `response = requests.get(
    "https://api.timeweb.cloud/api/v1/servers?status=on&limit=10",
    headers=headers
)
servers = response.json()["servers"]
print([{"id": srv["id"], "name": srv["name"]} for srv in servers])`,
        curl: `curl "https://api.timeweb.cloud/api/v1/servers?status=on&limit=10" \\
  -H "Authorization: Bearer $TOKEN"`,
      },
    },
    {
      id: "server-reboot-action",
      title: "Перезагрузка сервера",
      text: "Запускает действие reboot по ID сервера. Удобно для автоматизации инцидентов.",
      method: "POST",
      path: "/api/v1/servers/{server_id}/action",
      endpointDesc: "Передайте action=reboot в JSON-теле запроса.",
      snippets: {
        js: `const serverId = 1253467;
await fetch(\`https://api.timeweb.cloud/api/v1/servers/\${serverId}/action\`, {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${TOKEN}\`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ action: 'reboot' })
});`,
        curl: `curl -X POST "https://api.timeweb.cloud/api/v1/servers/1253467/action" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"action":"reboot"}'`,
      },
    },
    {
      id: "token-expiring-create",
      title: "Создание временного API-токена",
      text: "Создает токен с датой истечения, чтобы ограничить доступ для CI/CD задач.",
      method: "POST",
      path: "/api/v1/auth/api-keys",
      endpointDesc:
        "Токен возвращается только при создании, сохраните его сразу.",
      snippets: {
        js: `const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const response = await fetch('https://api.timeweb.cloud/api/v1/auth/api-keys', {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${TOKEN}\`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ name: 'ci-temporary-key', expire: expiresAt })
});
const { api_key: apiKey } = await response.json();
console.log(apiKey.id);`,
        python: `expire = (datetime.utcnow() + timedelta(days=7)).isoformat() + "Z"
response = requests.post(
    "https://api.timeweb.cloud/api/v1/auth/api-keys",
    headers=headers,
    json={"name": "ci-temporary-key", "expire": expire}
)
api_key = response.json()["api_key"]
print(api_key["id"])`,
      },
    },
    {
      id: "ssh-key-add",
      title: "Добавление SSH-ключа",
      text: "Добавляет новый публичный ключ для подключения к серверам без пароля.",
      method: "POST",
      path: "/api/v1/ssh-keys",
      endpointDesc: "Публичный ключ передается в поле body_key.",
      snippets: {
        js: `await fetch('https://api.timeweb.cloud/api/v1/ssh-keys', {
  method: 'POST',
  headers: {
    Authorization: \`Bearer \${TOKEN}\`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    name: 'deploy-key',
    body_key: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI... user@workstation'
  })
});`,
        curl: `curl -X POST "https://api.timeweb.cloud/api/v1/ssh-keys" \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "deploy-key",
    "body_key": "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI... user@workstation"
  }'`,
      },
    },
  ];

  const DOCS_TOKEN_BY_TYPE = {
    comment: "t-cmt",
    string: "t-str",
    number: "t-num",
    boolean: "t-bool",
    keyword: "t-kw",
    property: "t-prop",
    operator: "t-op",
  };

  const highlightDocsCode = (src) => {
    const pat =
      /(#.*$|\/\/.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:true|false|null)\b|\b\d+(?:\.\d+)?\b|--[a-z0-9-]+\b|\b[A-Za-z_][\w-]*(?=\s*:)\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/gm;
    let out = "";
    let cur = 0;
    let match = null;
    while ((match = pat.exec(src)) !== null) {
      out += esc(src.slice(cur, match.index));
      const type = tokenClass(match[0]);
      const tokenClassName = DOCS_TOKEN_BY_TYPE[type] || "t-prop";
      out += `<span class="${tokenClassName}">${esc(match[0])}</span>`;
      cur = match.index + match[0].length;
    }
    return out + esc(src.slice(cur));
  };

  const slugify = (value) =>
    String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

  const renderDocsExampleCodeBlock = (example, index) => {
    const snippets = example.snippets || {};
    const langs = DOCS_SNIPPET_META.filter(
      (meta) =>
        typeof snippets[meta.key] === "string" && snippets[meta.key].trim(),
    );
    if (!langs.length) return "";

    const blockId = `cb-ex-${index + 1}-${slugify(example.id || example.title || "example") || "example"}`;
    const defaultLang = langs[0];
    const tabsMarkup = langs
      .map(
        (meta, langIndex) =>
          `<button class="code-block__tab${langIndex === 0 ? " is-active" : ""}" data-lang="${meta.key}" data-target="${blockId}" type="button">${meta.label}</button>`,
      )
      .join("");
    const snippetsMarkup = langs
      .map(
        (meta, langIndex) =>
          `<div class="code-snippet${langIndex === 0 ? " is-active" : ""}" id="${blockId}-${meta.key}"><pre class="code-block__pre">${highlightDocsCode(snippets[meta.key])}</pre></div>`,
      )
      .join("");

    return `<div class="code-block">
      <div class="code-block__header">
        <div class="code-block__tabs">${tabsMarkup}</div>
        <div class="code-block__actions">
          <span class="code-block__lang" id="${blockId}-lang">${defaultLang.label.toUpperCase().slice(0, 8)}</span>
          <button class="code-block__copy" data-copy="${blockId}" type="button">
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><rect x="5" y="5" width="9" height="9" rx="2" stroke="currentColor" stroke-width="1.4"/><path d="M3 11V3a2 2 0 0 1 2-2h8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
            <span class="code-block__copy-label">Копировать</span>
          </button>
        </div>
      </div>
      <div class="code-block__body">${snippetsMarkup}</div>
    </div>`;
  };

  const initDocsGeneratedExamples = () => {
    const root = $(".docs-page");
    if (!root) return;

    const mount = $("[data-docs-examples]", root);
    if (!mount) return;

    const items = DOCS_DYNAMIC_EXAMPLES.filter(
      (item) => item && item.title && item.path,
    );
    if (!items.length) {
      mount.innerHTML =
        '<p class="doc-article__text">Примеры пока не добавлены.</p>';
      return;
    }

    const markup = items
      .map((example, index) => {
        const methodRaw = String(example.method || "GET").toUpperCase();
        const methodClass =
          DOCS_METHOD_CLASS[methodRaw.toLowerCase()] || DOCS_METHOD_CLASS.get;
        const articleId = `examples-${slugify(example.id || example.title || `item-${index + 1}`) || `item-${index + 1}`}`;
        const textMarkup = example.text
          ? `<p class="doc-article__text">${esc(example.text)}</p>`
          : "";
        const endpointDesc = example.endpointDesc
          ? `<span class="endpoint__desc">${esc(example.endpointDesc)}</span>`
          : "";

        return `<article class="doc-article docs-example" id="${articleId}">
          <h2 class="doc-article__title">${esc(example.title)}</h2>
          ${textMarkup}
          <div class="endpoint">
            <span class="method ${methodClass}">${methodRaw}</span>
            <span class="endpoint__path">${esc(example.path)}</span>
            ${endpointDesc}
          </div>
          ${renderDocsExampleCodeBlock(example, index)}
        </article>`;
      })
      .join("");

    mount.innerHTML = markup;
  };

  /* ================= SIDEBAR ACCORDION ================= */
  const initDocsSidebarAccordion = () => {
    const root = $(".docs-page");
    if (!root) return;

    $$(".nav-section__trigger", root).forEach((btn) => {
      btn.addEventListener("click", () => {
        const section = btn.getAttribute("data-section");
        const items = section ? $(`#nav-${section}`, root) : null;
        if (!items) return;
        const isOpen = items.classList.contains("is-open");

        $$(".nav-section__items", root).forEach((el) =>
          el.classList.remove("is-open"),
        );
        $$(".nav-section__trigger", root).forEach((el) =>
          el.classList.remove("is-open"),
        );

        if (!isOpen) {
          items.classList.add("is-open");
          btn.classList.add("is-open");
        }
      });
    });
  };

  /* ================= CODE BLOCK TABS ================= */
  const initDocsCodeBlockTabs = () => {
    const root = $(".docs-page");
    if (!root) return;

    $$(".code-block__tab", root).forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.getAttribute("data-target");
        const lang = tab.getAttribute("data-lang");
        const block = tab.closest(".code-block");
        if (!block || !target || !lang) return;

        $$(".code-block__tab", block).forEach((t) =>
          t.classList.remove("is-active"),
        );
        tab.classList.add("is-active");

        $$(".code-snippet", block).forEach((s) =>
          s.classList.remove("is-active"),
        );
        const snippet = $(`#${target}-${lang}`, root);
        if (snippet) snippet.classList.add("is-active");

        const langLabel = $(`#${target}-lang`, root);
        if (langLabel)
          langLabel.textContent = tab.textContent
            .trim()
            .toUpperCase()
            .slice(0, 8);
      });
    });
  };

  /* ================= COPY BUTTON ================= */
  const initDocsCopyButton = () => {
    const root = $(".docs-page");
    if (!root) return;

    $$(".code-block__copy", root).forEach((btn) => {
      btn.addEventListener("click", async () => {
        const block = btn.closest(".code-block");
        const active = block
          ? $(".code-snippet.is-active .code-block__pre", block)
          : null;
        if (!active) return;

        const ok = await copyText(active.innerText);
        if (!ok) return;

        const label = $(".code-block__copy-label", btn);
        btn.classList.add("is-copied");
        if (label) label.textContent = "Скопировано";

        setTimeout(() => {
          btn.classList.remove("is-copied");
          if (label) label.textContent = "Копировать";
        }, 1500);
      });
    });
  };

  /* ================= RESPONSE TABS ================= */
  const initDocsResponseTabs = () => {
    const root = $(".docs-page");
    if (!root) return;

    $$(".response-tab", root).forEach((tab) => {
      tab.addEventListener("click", () => {
        const id = tab.getAttribute("data-resp");
        const group = tab.closest(".doc-article, section");
        if (!group || !id) return;

        $$(".response-tab", group).forEach((t) =>
          t.classList.remove("is-active"),
        );
        $$(".response-panel", group).forEach((p) =>
          p.classList.remove("is-active"),
        );
        tab.classList.add("is-active");

        const panel = $(`#${id}`, root);
        if (panel) panel.classList.add("is-active");
      });
    });
  };

  /* ================= SCROLL SPY ================= */
  const SECTION_MAP = {
    intro: "intro",
    "intro-requests": "intro",
    "intro-responses": "intro",
    "intro-status": "intro",
    "intro-ratelimit": "intro",
    "intro-auth": "intro",
    "intro-format": "intro",
    "intro-versioning": "intro",
    examples: "intro",
    account: "account",
    "account-get": "account",
    "account-update": "account",
    "account-finances": "account",
    servers: "servers",
    "servers-list": "servers",
    "servers-create": "servers",
    "servers-get": "servers",
    "servers-update": "servers",
    "servers-delete": "servers",
    "servers-action": "servers",
    databases: "databases",
    "db-list": "databases",
    "db-create": "databases",
    "db-delete": "databases",
    kubernetes: "kubernetes",
    "k8s-clusters": "kubernetes",
    "k8s-nodegroups": "kubernetes",
    storage: "storage",
    "s3-buckets": "storage",
    "s3-objects": "storage",
    tokens: "tokens",
    "tokens-list": "tokens",
    "tokens-create": "tokens",
    "tokens-delete": "tokens",
    vpc: "vpc",
    "vpc-list": "vpc",
    "vpc-create": "vpc",
    firewall: "firewall",
    "fw-groups": "firewall",
    "fw-rules": "firewall",
    ssh: "ssh",
    "ssh-list": "ssh",
    "ssh-add": "ssh",
    "ssh-delete": "ssh",
  };

  const initDocsScrollSpy = () => {
    const root = $(".docs-page");
    if (!root) return;

    const navLinks = $$('.nav-link[href^="#"]', root);
    if (!navLinks.length) return;

    const headerEl = $(".site-header");
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const seen = new Set();
    const sections = navLinks
      .map((link) => {
        const id = (link.getAttribute("href") || "").slice(1);
        return id ? $(`#${id}`, root) : null;
      })
      .filter((el) => {
        if (!el || !el.id || seen.has(el.id)) return false;
        seen.add(el.id);
        return true;
      });

    if (!sections.length) return;

    const validIds = new Set(sections.map((s) => s.id));

    const getHeaderHeight = () =>
      headerEl ? Math.ceil(headerEl.getBoundingClientRect().height) : 0;

    const scrollToSection = (id) => {
      const target = $(`#${id}`, root);
      if (!target) return;
      const top =
        window.scrollY +
        target.getBoundingClientRect().top -
        getHeaderHeight() -
        4;
      window.scrollTo({
        top: Math.max(0, Math.round(top)),
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
      history.replaceState(null, "", `#${id}`);
    };

    let activeId = "";

    const setActive = (id) => {
      if (!id || id === activeId) return;
      activeId = id;

      let activeLink = null;
      navLinks.forEach((link) => {
        const linkId = (link.getAttribute("href") || "").slice(1);
        const isActive = linkId === id;
        link.classList.toggle("is-active", isActive);
        if (isActive) activeLink = link;
      });

      const sidebar = $(".sidebar", root);
      if (sidebar && activeLink) {
        const linkTop = activeLink.offsetTop;
        const linkBottom = linkTop + activeLink.offsetHeight;
        const viewTop = sidebar.scrollTop;
        const viewBottom = viewTop + sidebar.clientHeight;
        const pad = 10;
        if (linkTop < viewTop + pad) {
          sidebar.scrollTop = Math.max(0, linkTop - pad);
        } else if (linkBottom > viewBottom - pad) {
          sidebar.scrollTop = Math.max(
            0,
            linkBottom - sidebar.clientHeight + pad,
          );
        }
      }

      const sectionKey = SECTION_MAP[id];
      if (!sectionKey) return;

      const btn = $(`[data-section="${sectionKey}"]`, root);
      const items = $(`#nav-${sectionKey}`, root);

      $$(".nav-section__trigger", root).forEach((el) => {
        el.classList.toggle("is-active", el === btn);
      });

      if (!btn || !items || items.classList.contains("is-open")) return;
      $$(".nav-section__items", root).forEach((el) =>
        el.classList.remove("is-open"),
      );
      $$(".nav-section__trigger", root).forEach((el) =>
        el.classList.remove("is-open"),
      );
      items.classList.add("is-open");
      btn.classList.add("is-open");
    };

    const intersecting = new Set();

    const pickActive = () => {
      for (const section of sections) {
        if (intersecting.has(section.id)) {
          setActive(section.id);
          return;
        }
      }
    };

    const buildObserver = () => {
      const headerHeight = getHeaderHeight();
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              intersecting.add(entry.target.id);
            } else {
              intersecting.delete(entry.target.id);
            }
          });
          pickActive();
        },
        {
          rootMargin: `-${headerHeight + 4}px 0px -40% 0px`,
          threshold: 0,
        },
      );

      sections.forEach((section) => observer.observe(section));
      return observer;
    };

    let observer = buildObserver();

    let resizeTimer = null;
    window.addEventListener(
      "resize",
      () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          observer.disconnect();
          intersecting.clear();
          observer = buildObserver();
        }, 200);
      },
      { passive: true },
    );

    navLinks.forEach((link) => {
      link.addEventListener("click", (e) => {
        const id = (link.getAttribute("href") || "").slice(1);
        if (!validIds.has(id)) return;
        e.preventDefault();
        setActive(id);
        scrollToSection(id);
      });
    });

    const initialHash = window.location.hash.slice(1);
    if (validIds.has(initialHash)) {
      const target = $(`#${initialHash}`, root);
      if (target) {
        const top =
          window.scrollY +
          target.getBoundingClientRect().top -
          getHeaderHeight() -
          4;
        window.scrollTo({
          top: Math.max(0, Math.round(top)),
          behavior: "auto",
        });
        setActive(initialHash);
      }
    }
  };

  /* ================= INIT ================= */
  const init = () => {
    runSafe("unlock-scroll-on-load", ensurePageScrollUnlocked);
    runSafe("docs-sticky-offset", initDocsStickyOffset);
    runSafe("dismiss", initDismiss);
    runSafe("mega-menu", initMegaMenu);
    runSafe("mega-menu-categories", initMegaMenuCategories);
    runSafe("burger-menu", initBurgerMenu);
    runSafe("mobile-nav", initMobileNav);
    runSafe("simple-tabs", initSimpleTabs);
    runSafe("automation-tabs", initAutomationTabs);
    runSafe("sliders", initSliders);
    runSafe("docs-generated-examples", initDocsGeneratedExamples);
    runSafe("docs-sidebar-accordion", initDocsSidebarAccordion);
    runSafe("docs-code-block-tabs", initDocsCodeBlockTabs);
    runSafe("docs-copy-button", initDocsCopyButton);
    runSafe("docs-response-tabs", initDocsResponseTabs);
    runSafe("docs-scroll-spy", initDocsScrollSpy);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
