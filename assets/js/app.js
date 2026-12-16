/* =========================================================
   公共应用 v2 - 含 REQ-001~REQ-010 二次优化
   情绪入口增强、阅读进度条、自动季节切换、微交互等
   ========================================================= */

const App = {
  currentPage: "",

  healingQuotes: [
    "此刻的你，已经做得很好了。",
    "允许自己偶尔停下来，世界不会因此崩塌。",
    "你不必一直坚强，偶尔脆弱也没关系。",
    "今天的阳光是为你晒的，风是为你吹的。",
    "深呼吸，你值得所有美好的事物。",
    "慢慢来，比较快。",
    "你不需要成为任何人，只需要成为你自己。",
    "累了就休息，这不是偷懒，是对自己好。",
    "这个世界的温柔，正在以你看不见的方式靠近你。",
    "每一个今天，都是新的开始。",
    "你已经在很努力地生活了，真的。",
    "没关系的，一切都会好起来的。",
    "你值得被温柔以待，从自己开始。",
    "那些让你难过的事，有一天你会笑着讲出来。",
    "活着本身，就是一件了不起的事。",
    "你不是一个人，我在这里。",
    "给自己一个拥抱吧，你值得。",
    "所有的等待，都是为了更好的相遇。",
    "你比你想象的，更勇敢、更坚强。",
    "今天也要好好吃饭、好好睡觉，这很重要。",
    "愿你走过的每一步，都是通往更好的自己。",
    "焦虑不会消失，但你可以学会与它共处。",
    "没关系，不完美也没关系。",
    "你的存在，本身就有意义。"
  ],

  warmReplies: [
    "谢谢你愿意分享，我已经好好收藏了。",
    "你的心情我已经收到了，希望它能轻一点。",
    "谢谢你的信任，这里永远欢迎你。",
    "你的故事很重要，我在认真看。",
    "希望这份心情，带给你一点点被听见的感觉。",
    "写下这些，本身就是一种勇气。"
  ],

  init() {
    this.currentPage = document.body.dataset.page || "home";
    this.isEmbedded = window.self !== window.top;
    if (this.isEmbedded) document.documentElement.classList.add("is-embedded");
    this.injectReadingProgress(); // REQ-005: 阅读进度条
    this.injectHeader();
    this.injectFooter();
    this.injectPlayer();
    this.injectLyricBar();
    this.injectDashboard();
    this.injectParticles();
    this.highlightNav();
    this.bindMenuToggle();
    this.injectSettings();
    this.injectTechToggle();
    this.injectEmotionEntry();
    this.injectHealingCard();
    Theme.init();
    if (typeof Player !== "undefined") Player.init();
    this.applyPersistedSettings();
    this.bindGlobalEvents();
    this.initMicroInteractions();  // REQ-010: 微交互
    this.initScrollReveal();       // REQ-010: 滚动入场

    // ============ 博客转场体验增强 ============
    this.bindNavigationTransition();  // FR-2: 导航拦截 + View Transitions
    this.bindShellMessages();
    if (this.isEmbedded) {
      try {
        window.parent.postMessage({
          type: "blog-shell-url",
          url: location.pathname + location.search + location.hash
        }, "*");
        window.parent.postMessage({
          type: "blog-shell-hide-player",
          hidden: this.currentPage === "heal-whisper" || this.currentPage === "heal-breath"
        }, "*");
      } catch (e) {}
    }
    this.transition({ immediate: true });  // FR-1 + FR-4: 本次页面淡入 + 引导语
  },

  // ============ 转场统一入口 App.transition({ greeting, theme }) ============
  transition(opts = {}) {
    const theme = opts.theme || Theme.current || localStorage.getItem("blog_theme") || "spring";
    const greeting = opts.greeting || this.getPageGreeting(this.currentPage, theme);

    // FR-4: 注入引导语（逐字浮现）
    if (!opts.skipGreeting) {
      this.injectGreeting(greeting);
    }

    // FR-1: 主体淡入上移
    const main = document.querySelector(".site-main");
    if (main) {
      // 移除之前的 ready，强制重播
      main.classList.remove("ready");
      requestAnimationFrame(() => {
        main.classList.add("ready");
      });
    }

    // FR-3: 转场粒子（瞬时，用完即焚）
    if (!opts.skipParticles) {
      this.playTransitionParticles(theme);
    }

    // FR-5: 卡片错峰入场（已有 scroll-reveal，这次额外给首屏卡片立即触发）
    if (!opts.skipStagger) {
      this.triggerFirstScreenStagger();
    }
  },

  // 根据 data-page + data-theme 获取对应引导语
  getPageGreeting(page, theme) {
    const g = (DB.greetings && DB.greetings[page]) || null;
    if (!g) return "";
    // 优先取季节版本，fallback 到 default
    return g[theme] || g.default || "";
  },

  // FR-4: 在 .site-main 顶部注入引导语（真实文本节点，可被读屏朗读）
  injectGreeting(text) {
    if (!text) return;
    const main = document.querySelector(".site-main");
    if (!main) return;

    // 避免重复注入
    let box = main.querySelector(".page-greeting");
    if (!box) {
      box = document.createElement("div");
      box.className = "page-greeting";
      box.setAttribute("aria-live", "polite");
      // 插入到 container 内部、第一个子元素之前
      const container = main.querySelector(".container");
      if (container) {
        container.insertBefore(box, container.firstChild);
      } else {
        main.insertBefore(box, main.firstChild);
      }
    }
    box.innerHTML = "";
    // 逐字浮现
    this.typewriteGreeting(box, text);
  },

  // 逐字浮现动画（每字 40ms 上浮 6px）
  typewriteGreeting(container, text) {
    const reduced = document.body.getAttribute("data-motion") === "reduced" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      container.textContent = text;
      container.classList.add("ready");
      return;
    }

    // 按字符拆分（保留标点和空格）
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const span = document.createElement("span");
      span.textContent = ch === " " ? "\u00A0" : ch;
      span.style.display = "inline-block";
      span.style.opacity = "0";
      span.style.transform = "translateY(6px)";
      span.style.transition = "opacity .4s ease, transform .4s ease";
      span.style.transitionDelay = (i * 40) + "ms";
      container.appendChild(span);
    }

    requestAnimationFrame(() => {
      container.querySelectorAll("span").forEach(s => {
        s.style.opacity = "1";
        s.style.transform = "translateY(0)";
      });
    });

    // 全部播完后加 ready class
    setTimeout(() => container.classList.add("ready"), text.length * 40 + 500);
  },

  // FR-3: 转场瞬时粒子（用完即焚，1.5s 后销毁）
  playTransitionParticles(theme) {
    const reduced = document.body.getAttribute("data-motion") === "reduced" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const chars = Theme.particles[theme] || Theme.particles.spring;
    const layer = document.createElement("div");
    layer.className = "transition-particles";
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);

    const count = 10 + Math.floor(Math.random() * 6); // 10~15 枚
    for (let i = 0; i < count; i++) {
      const el = document.createElement("span");
      el.textContent = chars[Math.floor(Math.random() * chars.length)];
      el.style.left = Math.random() * 100 + "%";
      el.style.fontSize = (14 + Math.random() * 12) + "px";
      el.style.animationDelay = (Math.random() * 0.3) + "s";
      el.style.animationDuration = (1.2 + Math.random() * 0.6) + "s";
      layer.appendChild(el);
    }

    // 1.5s 后销毁层（用完即焚）
    setTimeout(() => layer.remove(), 2000);
  },

  // FR-5: 首屏卡片错峰入场（已经在视口内的 scroll-reveal 立即触发）
  triggerFirstScreenStagger() {
    const reduced = document.body.getAttribute("data-motion") === "reduced";
    if (reduced) return;

    const items = document.querySelectorAll(
      ".site-main .scroll-reveal, .site-main .article-item, .site-main .album-card, " +
      ".site-main .travel-preview-card, .site-main .gallery-photo, .site-main .timeline-photo, " +
      ".site-main .topic-card, .site-main .wish-item, .site-main .message-item, " +
      ".site-main .contact-card, .site-main .related-card, .site-main .related-post-card, " +
      ".site-main .season-card, .site-main .best-time-card, .site-main .travel-detail, " +
      ".site-main .article-detail, .site-main .section-title, .site-main .page-title, " +
      ".site-main .page-subtitle, .site-main .hero-section, .site-main .about-hero, " +
      ".site-main .travel-hero, .site-main .empty-state"
    );
    items.forEach((el, i) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight + 40) {
        el.classList.add("scroll-reveal");
        el.style.transitionDelay = (i % 5) * 80 + "ms";
        requestAnimationFrame(() => {
          el.classList.add("visible");
        });
      }
    });
  },

  // ============ FR-2: 导航拦截 + 遮罩过渡幕 ============
  bindNavigationTransition() {
    // 站内导航：顶部文档创建全屏 iframe 承载页面，音频/播放器留在外层不卸载，
    // 这样切换板块时音乐完全不会中断或卡顿
    document.addEventListener("click", (e) => {
      const a = e.target.closest("a[href]");
      if (!a) return;
      if (a.target === "_blank" || a.hasAttribute("download")) return;
      const href = a.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("http") || href.startsWith("mailto:") ||
          href.startsWith("javascript:") || href.startsWith("tel:")) return;

      const targetFile = href.split("?")[0].split("#")[0].split("/").pop() || "index.html";
      const currentFile = location.pathname.split("/").pop() || "index.html";
      const sameFile = targetFile === currentFile;

      if (this.isEmbedded) {
        e.preventDefault();
        if (sameFile && !href.includes("?")) return;
        try {
          const abs = new URL(href, location.href).href;
          window.parent.postMessage({ type: "blog-shell-nav", url: abs }, "*");
        } catch (err) {}
        return;
      }

      e.preventDefault();
      if (sameFile && !href.includes("?")) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      this.openInShell(href);
    });
  },

  openInShell(href) {
    try {
      const abs = new URL(href, location.href).href;
      const existing = document.getElementById("shellFrame");
      if (!existing || !existing.isConnected) {
        const frame = document.createElement("iframe");
        frame.id = "shellFrame";
        frame.className = "shell-frame";
        frame.title = "页面内容";
        frame.addEventListener("load", () => {
          frame.classList.add("ready");
          try {
            const doc = frame.contentDocument;
            if (doc) {
              const mirror = () => {
                const de = document.documentElement;
                de.setAttribute("data-theme", doc.documentElement.getAttribute("data-theme") || "spring");
                const dark = doc.documentElement.getAttribute("data-dark");
                if (dark) de.setAttribute("data-dark", dark); else de.removeAttribute("data-dark");
              };
              mirror();
              new MutationObserver(mirror).observe(doc.documentElement, {
                attributes: true, attributeFilter: ["data-theme", "data-dark"]
              });
            }
          } catch (err) {}
        });
        document.body.appendChild(frame);
        document.body.classList.add("shell-active");
        history.pushState({ shell: true, url: abs }, "", abs);
        frame.src = href;
      } else {
        history.pushState({ shell: true, url: abs }, "", abs);
        existing.classList.remove("ready");
        existing.src = href;
      }
      window.scrollTo(0, 0);
    } catch (e) {
      location.href = href;
    }
  },

  bindShellMessages() {
    if (this.isEmbedded) return;
    window.addEventListener("message", (e) => {
      if (e.origin !== location.origin) return;
      const d = e.data || {};
      if (d.type === "blog-shell-nav") {
        const frame = document.getElementById("shellFrame");
        if (!frame) return;
        try {
          const abs = new URL(d.url, location.href).href;
          history.pushState({ shell: true, url: abs }, "", abs);
        } catch (err) {}
        frame.classList.remove("ready");
        frame.src = d.url;
        window.scrollTo(0, 0);
      } else if (d.type === "blog-shell-url") {
        if (document.body.classList.contains("shell-active")) {
          try { history.replaceState({ shell: true, url: d.url }, "", d.url); } catch (err) {}
        }
      } else if (d.type === "blog-shell-hide-player") {
        document.body.classList.toggle("shell-hide-player", !!d.hidden);
        const mp = document.getElementById("musicPlayer");
        if (mp) mp.style.visibility = d.hidden ? "hidden" : "";
      }
    });
    window.addEventListener("popstate", () => {
      const frame = document.getElementById("shellFrame");
      if (!frame) return;
      if (history.state && history.state.shell) {
        const url = history.state.url || location.href;
        frame.classList.remove("ready");
        frame.src = url;
      } else {
        frame.remove();
        document.body.classList.remove("shell-active", "shell-hide-player");
        const mp = document.getElementById("musicPlayer");
        if (mp) mp.style.visibility = "";
      }
    });
  },

  // 遮罩过渡幕回退（像翻过一页日记）
  playMaskTransition(onDone) {
    const theme = Theme.current || "spring";
    const mask = document.createElement("div");
    mask.className = "transition-mask";
    mask.setAttribute("aria-hidden", "true");
    mask.dataset.theme = theme;
    document.body.appendChild(mask);

    requestAnimationFrame(() => {
      mask.classList.add("show");
    });

    // 遮罩升起盖住 → 切页面
    setTimeout(() => {
      onDone && onDone();
    }, 450);
  },

  injectHeader() {
    const settings = DB.getSettings();
    // REQ-002: 主题按钮带情绪标签
    const themeSwitcherHTML = Theme.themes.map(t => `
      <button class="theme-btn ${t === this.currentTheme() ? 'active' : ''}" 
              data-theme="${t}" 
              data-emotion="${Theme.themeLabels[t].emotion}"
              title="${Theme.themeLabels[t].name}季 · ${Theme.themeLabels[t].emotion}"
              aria-label="${Theme.themeLabels[t].name}季 · ${Theme.themeLabels[t].emotion}">
        ${Theme.themeLabels[t].icon}
      </button>
    `).join("");

    const navItems = [
      { page: "home", href: "index.html", label: "首页" },
      { page: "travel", href: "travel.html", label: "四季旅行" },
      { page: "heal", href: "heal.html", label: "治愈角落" },
      { page: "album", href: "album.html", label: "时光相册" },
      { page: "music", href: "music.html", label: "音乐" },
      { page: "message", href: "message.html", label: "留言板" },
      { page: "about", href: "about.html", label: "关于" },
      { page: "admin", href: "admin.html", label: "后台" }
    ];

    const navHTML = navItems.map(n => `
      <li><a href="${n.href}" data-nav="${n.page}">${n.label}</a></li>
    `).join("");

    const header = `
      <header class="site-header">
        <div class="container">
          <a href="index.html" class="site-logo" aria-label="${settings.siteName} 首页">
            <span class="logo-mark" aria-hidden="true">满</span>
            <span class="logo-text">
              <span class="logo-name">${settings.siteName}</span>
              <span class="logo-sub">Slow Seasons Journal</span>
            </span>
          </a>
          <nav>
            <ul class="site-nav" id="siteNav">${navHTML}</ul>
          </nav>
          <div class="theme-switcher">${themeSwitcherHTML}</div>
          <button class="dark-toggle" id="darkToggleHeader" title="切换深色模式" aria-label="切换深色模式">🌙</button>
          <button class="menu-toggle" id="menuToggle" aria-label="菜单" aria-expanded="false">☰</button>
        </div>
      </header>
    `;
    document.body.insertAdjacentHTML("afterbegin", header);
  },

  injectFooter() {
    const settings = DB.getSettings();
    const year = new Date().getFullYear();
    const footer = `
      <footer class="site-footer">
        <div class="container">
          <div class="footer-text">© ${year} ${settings.siteName} · ${settings.siteDesc}</div>
          <div class="footer-links">
            <a href="${settings.social.github}" target="_blank">GitHub</a>
            ${settings.social.twitter ? `<a href="${settings.social.twitter}" target="_blank">Twitter</a>` : ""}
            <a href="${settings.social.rss || "#"}">RSS</a>
          </div>
        </div>
      </footer>
    `;
    document.body.insertAdjacentHTML("beforeend", footer);
  },

  injectPlayer() {
    const playerHTML = `
      <div class="music-player is-collapsed" id="musicPlayer">
        <div class="player-shell">
          <button class="player-fab" id="playerFab" type="button" aria-label="展开音乐播放器" aria-expanded="false" title="展开音乐播放器">
            <span class="player-fab-cover" id="playerFabCover">🎵</span>
            <span class="player-fab-eq" aria-hidden="true"><i></i><i></i><i></i></span>
          </button>
          <div class="player-bar player-window" id="playerBar" role="region" aria-label="音乐播放器">
            <div class="pw-head">
              <div class="player-cover-wrap">
                <img class="player-cover" id="playerCover" alt="" draggable="false">
              </div>
              <div class="player-track-info">
                <div class="player-title" id="playerTitle">未播放</div>
                <div class="player-sub">
                  <div class="player-author" id="playerAuthor">点击播放，让心慢下来</div>
                  <span class="pw-badge">NOW PLAYING</span>
                </div>
              </div>
              <div class="pw-head-actions">
                <div class="playlist-toggle">
                  <button class="player-btn player-mini-btn" id="playlistToggle" type="button" title="播放列表" aria-label="播放列表">
                    <svg viewBox="0 0 24 24" aria-hidden="true" class="stroke"><path d="M4 6h16M4 10h16M4 14h10M4 18h10"/></svg>
                  </button>
                  <div class="playlist-panel" id="playlistPanel">
                    <div class="playlist-header">
                      <span>播放列表 · Playlist</span>
                      <button class="player-btn" id="playlistClose" type="button" aria-label="关闭列表">×</button>
                    </div>
                    <div id="playlistItems"></div>
                  </div>
                </div>
                <button class="player-btn player-mini-btn" id="collapseBtn" type="button" title="收起" aria-label="收起播放器">
                  <svg viewBox="0 0 24 24" aria-hidden="true" class="stroke"><path d="M19 12H5"/></svg>
                </button>
              </div>
            </div>

            <p class="player-lyric-line">
              <span class="pw-note" aria-hidden="true">♪</span>
              <span class="player-lyric" id="playerLyric">点击播放，让心慢下来</span>
            </p>

            <div class="player-progress-wrap">
              <span class="player-time" id="currentTime">0:00</span>
              <div class="player-progress" id="progressBar" role="slider" aria-label="播放进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0">
                <div class="player-progress-fill" id="progressFill"></div>
              </div>
              <span class="player-time" id="duration">0:00</span>
            </div>

            <div class="pw-controls">
              <div class="player-controls">
                <button class="player-btn" id="prevBtn" type="button" title="上一首" aria-label="上一首">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>
                </button>
                <button class="player-btn play-btn" id="playBtn" type="button" title="播放" aria-label="播放">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
                </button>
                <button class="player-btn" id="nextBtn" type="button" title="下一首" aria-label="下一首">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 6h2v12h-2zM6 18l8.5-6L6 6v12z"/></svg>
                </button>
              </div>
              <div class="pw-controls-right">
                <button class="player-btn player-mode-btn" id="modeBtn" type="button" title="列表循环" aria-label="播放模式"></button>
                <div class="player-volume">
                  <button class="player-btn player-mini-btn" id="muteBtn" type="button" title="静音" aria-label="静音"></button>
                  <input type="range" class="volume-slider" id="volumeSlider" min="0" max="100" value="60" aria-label="音量">
                </div>
              </div>
            </div>
          </div>
        </div>
        <audio id="audioPlayer" preload="auto"></audio>
      </div>
    `;
    document.body.insertAdjacentHTML("beforeend", playerHTML);
    const placeholder = document.getElementById("audioPlayer");
    const bootAudio = window.__blogBootAudio;
    if (placeholder && bootAudio && bootAudio !== placeholder) {
      placeholder.replaceWith(bootAudio);
    }
  },

  injectLyricBar() {
    if (this.currentPage !== "home") return;
    const hero = document.querySelector(".home-bento") || document.querySelector(".hero-section");
    if (!hero) return;
    const lyricHTML = `
      <section class="lyric-bar" id="lyricBar" role="button" tabindex="0" aria-label="歌词栏，点击换一句">
        <div class="lyric-waves" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
        <p class="lyric-text"><span id="lyricText"></span><span class="lyric-cursor" aria-hidden="true"></span></p>
        <div class="lyric-note" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"/></svg>
        </div>
      </section>
    `;
    hero.insertAdjacentHTML("afterend", lyricHTML);
  },

  injectDashboard() {
    if (this.currentPage !== "home") return;
    const container = document.querySelector(".site-main .container");
    if (!container) return;
    container.insertAdjacentHTML("beforeend", `
      <section class="site-dashboard" aria-label="小站运行状态">
        <div class="dash-clock">
          <span class="dash-label">LOCAL TIME</span>
          <span class="dash-time" id="dashTime">00:00:00</span>
        </div>
        <div class="dash-info">
          <span class="dash-dot" aria-hidden="true"></span>
          <span>四季小站已陪你看过 <b id="dashDays">0</b> 个日夜</span>
        </div>
        <div class="dash-links">
          <a href="travel.html">四季旅行</a>
          <a href="album.html">时光相册</a>
          <a href="music.html">沉浸音乐</a>
        </div>
      </section>
    `);
    const tick = () => {
      const now = new Date();
      const timeEl = document.getElementById("dashTime");
      const daysEl = document.getElementById("dashDays");
      if (timeEl) {
        timeEl.textContent = [now.getHours(), now.getMinutes(), now.getSeconds()]
          .map((n) => String(n).padStart(2, "0")).join(":");
      }
      if (daysEl) {
        const start = new Date(2026, 0, 1);
        daysEl.textContent = String(Math.max(0, Math.floor((now - start) / 86400000)));
      }
    };
    tick();
    clearInterval(this._dashTimer);
    this._dashTimer = setInterval(tick, 1000);
  },

  injectParticles() {
    const deco = document.createElement("div");
    deco.className = "season-decoration";
    document.body.appendChild(deco);
    const particles = document.createElement("div");
    particles.className = "season-particles";
    document.body.appendChild(particles);
  },

  // ============ REQ-005: 阅读进度条 ============
  injectReadingProgress() {
    const bar = document.createElement("div");
    bar.className = "reading-progress";
    bar.innerHTML = '<div class="reading-progress__fill" id="readingProgressFill"></div>';
    document.body.appendChild(bar);

    let ticking = false;
    window.addEventListener("scroll", () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          const fill = document.getElementById("readingProgressFill");
          if (!fill) return;
          const scrollTop = window.scrollY || document.documentElement.scrollTop;
          const docHeight = document.documentElement.scrollHeight - window.innerHeight;
          const percent = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;
          fill.style.width = percent + "%";
          ticking = false;
        });
        ticking = true;
      }
    }, { passive: true });
  },

  // ============ REQ-001 v2: 增强情绪入口 ============
  injectEmotionEntry() {
    if (this.isEmbedded) return;
    if (!["home", "about"].includes(this.currentPage)) return;

    const entry = document.createElement("div");
    entry.className = "emotion-entry";
    const greetings = [
      "今天过得怎么样？",
      "停下来，喘口气。",
      "嘿，你来了。",
      "今天也要对自己温柔一点。"
    ];
    const greeting = greetings[Math.floor(Math.random() * greetings.length)];

    entry.innerHTML = `
      <div class="emotion-entry__card">
        <div class="emotion-entry__greeting">${greeting}</div>
        <div class="emotion-entry__breath"></div>
        <div class="emotion-entry__breath-phase" id="breathPhase">吸气…4</div>
        <div class="emotion-entry__breath-hint">跟我一起深呼吸 ✨（点击或滚动跳过）</div>
      </div>
    `;
    document.body.appendChild(entry);

    // REQ-001: 4-7-8 呼吸法阶段提示更新
    const phaseEl = entry.querySelector("#breathPhase");
    if (phaseEl) {
      // 4s 吸气 → 7s 屏息 → 8s 呼气，总共 19s 一轮
      const phases = [
        { text: "吸气…4", cls: "inhale", duration: 4000 },
        { text: "屏息…7", cls: "hold", duration: 7000 },
        { text: "呼气…8", cls: "exhale", duration: 8000 }
      ];
      let phaseIndex = 0;
      let phaseStart = Date.now();

      const updatePhase = () => {
        // 隐藏动画延迟 1.2s，跳过初始阶段
        const elapsed = Date.now() - phaseStart - 2300;
        if (elapsed < 0) return;

        let cycleTime = elapsed % 19000; // 19s 一轮
        if (cycleTime < 4000) phaseIndex = 0;
        else if (cycleTime < 11000) phaseIndex = 1;
        else phaseIndex = 2;

        const p = phases[phaseIndex];
        phaseEl.textContent = p.text;
        phaseEl.className = "emotion-entry__breath-phase " + p.cls;
      };

      const phaseTimer = setInterval(updatePhase, 100);

      // 清除定时器
      const cleanup = () => { clearInterval(phaseTimer); };
      entry.addEventListener("transitionend", cleanup);
    }

    // REQ-001: 3s 后自动淡出
    const autoHide = setTimeout(() => {
      this.hideEmotionEntry(entry);
    }, 3000);

    // REQ-001: 点击任意位置立即淡出
    entry.addEventListener("click", () => {
      clearTimeout(autoHide);
      this.hideEmotionEntry(entry);
    }, { once: true });

    // REQ-001: 滚动立即淡出
    const scrollHide = () => {
      clearTimeout(autoHide);
      window.removeEventListener("scroll", scrollHide);
      this.hideEmotionEntry(entry);
    };
    window.addEventListener("scroll", scrollHide, { passive: true, once: true });
  },

  hideEmotionEntry(entry) {
    if (entry.classList.contains("hide")) return;
    entry.classList.add("hide");
    setTimeout(() => entry.remove(), 900);
  },

  injectHealingCard() {
    if (!["home", "about"].includes(this.currentPage)) return;

    const quote = this.healingQuotes[Math.floor(Math.random() * this.healingQuotes.length)];
    const card = document.createElement("div");
    card.className = "healing-card scroll-reveal";
    card.innerHTML = `
      <span class="healing-card__icon" role="img" aria-label="治愈">✨</span>
      <p class="healing-card__quote">「${quote}」</p>
    `;

    const hero = document.querySelector(".hero-section, .about-hero");
    if (hero) {
      const anchor = document.querySelector(".marquee") || hero;
      anchor.insertAdjacentElement("afterend", card);
    } else {
      const container = document.querySelector(".site-main .container");
      if (container) container.prepend(card);
    }
  },

  // ============ 设置面板 ============
  injectSettings() {
    const btn = document.createElement("button");
    btn.className = "settings-toggle";
    btn.id = "settingsToggle";
    btn.setAttribute("aria-label", "设置");
    btn.innerHTML = "⚙️";
    document.body.appendChild(btn);

    const panel = document.createElement("div");
    panel.className = "settings-panel";
    panel.id = "settingsPanel";
    // REQ-004: 字体改为 14-20px + 步长 2px 的四档调节
    panel.innerHTML = `
      <div class="settings-row">
        <span>🌙 深色模式</span>
        <button class="settings-btn" id="darkToggle">已开启</button>
      </div>
      <div class="settings-row">
        <span>🔤 字体大小</span>
        <div style="display:flex;gap:4px">
          <button class="settings-btn font-btn" data-size="small" title="小 14px">A-</button>
          <button class="settings-btn font-btn" data-size="normal" title="默认 16px">A</button>
          <button class="settings-btn font-btn" data-size="medium" title="中 18px">A²</button>
          <button class="settings-btn font-btn" data-size="large" title="大 20px">A+</button>
        </div>
      </div>
      <div class="settings-row">
        <span>🌸 自动季节</span>
        <button class="settings-btn" id="autoSeasonToggle">开启</button>
      </div>
      <div class="settings-row">
        <span>✨ 动画效果</span>
        <button class="settings-btn" id="motionToggle">开启</button>
      </div>
      <div class="whitenoise-panel" id="whitenoisePanel">
        <div class="whitenoise-title">🎧 白噪音氛围</div>
        <div class="whitenoise-options" id="whitenoiseOptions">
          <button class="whitenoise-btn" data-noise="rain">
            <span class="wn-icon">🌧️</span>
            雨声
          </button>
          <button class="whitenoise-btn" data-noise="fire">
            <span class="wn-icon">🔥</span>
            篝火
          </button>
          <button class="whitenoise-btn" data-noise="ocean">
            <span class="wn-icon">🌊</span>
            海浪
          </button>
          <button class="whitenoise-btn" data-noise="forest">
            <span class="wn-icon">🌲</span>
            鸟鸣
          </button>
        </div>
        <div class="whitenoise-volume">
          <span>🔈</span>
          <input type="range" id="whitenoiseVolume" min="0" max="100" value="40">
        </div>
      </div>
      <div style="margin-top:12px;text-align:center">
        <button class="settings-btn" id="resetSettings">恢复默认</button>
      </div>
    `;
    document.body.appendChild(panel);
  },

  injectTechToggle() {
    const btn = document.createElement("button");
    btn.className = "tech-toggle";
    btn.id = "techToggle";
    btn.setAttribute("aria-label", "切换纸张颗粒质感");
    btn.title = "纸张质感";
    btn.innerHTML = "✦";
    document.body.appendChild(btn);
  },

  applyPersistedSettings() {
    // 深色模式（默认深色，切换后保存为浅色）
    const isLight = localStorage.getItem("blog_light") === "true";
    if (!isLight) {
      document.documentElement.setAttribute("data-dark", "true");
      document.body.setAttribute("data-dark", "true");
    } else {
      document.documentElement.removeAttribute("data-dark");
      document.body.removeAttribute("data-dark");
    }

    // REQ-004 v2: html 根字号
    const rootFont = localStorage.getItem("blog_root_font") || "normal";
    document.documentElement.setAttribute("data-root-font", rootFont);

    // 科技装饰
    const techOff = localStorage.getItem("blog_tech_off");
    if (techOff === "true") {
      document.body.classList.add("tech-off");
    }

    // 动画效果
    const reducedMotion = localStorage.getItem("blog_motion") === "reduced";
    if (reducedMotion) {
      document.body.setAttribute("data-motion", "reduced");
    }

    this.updateDarkUI();
  },

  isDark() {
    return document.documentElement.getAttribute("data-dark") === "true";
  },

  setDark(dark) {
    if (dark) {
      document.documentElement.setAttribute("data-dark", "true");
      document.body.setAttribute("data-dark", "true");
    } else {
      document.documentElement.removeAttribute("data-dark");
      document.body.removeAttribute("data-dark");
    }
    localStorage.setItem("blog_light", dark ? "false" : "true");
    localStorage.removeItem("blog_dark");
    this.updateDarkUI();
  },

  updateDarkUI() {
    const dark = this.isDark();
    const headerBtn = document.getElementById("darkToggleHeader");
    if (headerBtn) {
      headerBtn.textContent = dark ? "☀️" : "🌙";
      headerBtn.title = dark ? "切换到浅色模式" : "切换到深色模式";
      headerBtn.setAttribute("aria-label", headerBtn.title);
    }
    const settingBtn = document.getElementById("darkToggle");
    if (settingBtn) {
      settingBtn.textContent = dark ? "已开启" : "切换";
      settingBtn.classList.toggle("active", dark);
    }
  },

  bindGlobalEvents() {
    // 设置面板开关
    document.addEventListener("click", (e) => {
      if (e.target.closest("#settingsToggle")) {
        document.getElementById("settingsPanel").classList.toggle("open");
      } else if (!e.target.closest("#settingsPanel") && !e.target.closest("#settingsToggle")) {
        document.getElementById("settingsPanel").classList.remove("open");
      }
    });

    // REQ-006: 暗色模式（设置面板 + 导航栏按钮）
    document.getElementById("darkToggle").addEventListener("click", () => {
      this.setDark(!this.isDark());
    });
    const headerDarkToggle = document.getElementById("darkToggleHeader");
    if (headerDarkToggle) {
      headerDarkToggle.addEventListener("click", () => {
        this.setDark(!this.isDark());
      });
    }

    // REQ-004 v2: html 根字号调节
    document.querySelectorAll(".font-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const size = btn.dataset.size;
        document.documentElement.setAttribute("data-root-font", size);
        localStorage.setItem("blog_root_font", size);
        document.querySelectorAll(".font-btn").forEach(b => b.classList.toggle("active", b.dataset.size === size));
      });
    });
    const currentFontSize = localStorage.getItem("blog_root_font") || "normal";
    document.querySelectorAll(`.font-btn[data-size="${currentFontSize}"]`).forEach(b => b.classList.add("active"));

    // REQ-006: 自动季节开关
    const autoSeasonBtn = document.getElementById("autoSeasonToggle");
    if (autoSeasonBtn) {
      const autoDisabled = localStorage.getItem("blog_auto_season_disabled") === "true";
      autoSeasonBtn.textContent = autoDisabled ? "关闭" : "开启";
      autoSeasonBtn.classList.toggle("active", !autoDisabled);
      autoSeasonBtn.addEventListener("click", () => {
        const isDisabled = localStorage.getItem("blog_auto_season_disabled") === "true";
        if (isDisabled) {
          localStorage.removeItem("blog_auto_season_disabled");
          autoSeasonBtn.textContent = "开启";
          autoSeasonBtn.classList.add("active");
        } else {
          localStorage.setItem("blog_auto_season_disabled", "true");
          autoSeasonBtn.textContent = "关闭";
          autoSeasonBtn.classList.remove("active");
        }
      });
    }

    // REQ-010: 动画效果开关
    const motionBtn = document.getElementById("motionToggle");
    if (motionBtn) {
      const reduced = localStorage.getItem("blog_motion") === "reduced";
      motionBtn.textContent = reduced ? "关闭" : "开启";
      motionBtn.classList.toggle("active", !reduced);
      motionBtn.addEventListener("click", () => {
        const isReduced = document.body.getAttribute("data-motion") === "reduced";
        if (isReduced) {
          document.body.removeAttribute("data-motion");
          localStorage.removeItem("blog_motion");
          motionBtn.textContent = "开启";
          motionBtn.classList.add("active");
        } else {
          document.body.setAttribute("data-motion", "reduced");
          localStorage.setItem("blog_motion", "reduced");
          motionBtn.textContent = "关闭";
          motionBtn.classList.remove("active");
        }
      });
    }

    // REQ-003: 科技装饰开关
    document.addEventListener("click", (e) => {
      const toggle = e.target.closest("#techToggle");
      if (toggle) {
        const isOff = document.body.classList.toggle("tech-off");
        localStorage.setItem("blog_tech_off", isOff ? "true" : "false");
        toggle.innerHTML = isOff ? "◌" : "✦";
      }
    });
    if (document.body.classList.contains("tech-off")) {
      const toggle = document.getElementById("techToggle");
      if (toggle) toggle.innerHTML = "◌";
    }

    // REQ-005: 白噪音
    document.querySelectorAll(".whitenoise-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const noise = btn.dataset.noise;
        App.whitenoiseManager.play(noise);
        document.querySelectorAll(".whitenoise-btn").forEach(b => b.classList.toggle("active", b.dataset.noise === noise));
      });
    });

    const wnVol = document.getElementById("whitenoiseVolume");
    if (wnVol) {
      wnVol.addEventListener("input", (e) => {
        App.whitenoiseManager.setVolume(parseInt(e.target.value));
      });
    }

    // 恢复默认
    const resetBtn = document.getElementById("resetSettings");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        ["blog_light", "blog_dark", "blog_root_font", "blog_tech_off", "blog_theme",
         "blog_motion", "blog_auto_season_disabled"].forEach(k => localStorage.removeItem(k));
        document.documentElement.setAttribute("data-dark", "true");
        document.documentElement.removeAttribute("data-root-font");
        document.body.setAttribute("data-dark", "true");
        document.body.removeAttribute("data-motion");
        document.body.classList.remove("tech-off");
        Theme.apply("spring");
        location.reload();
      });
    }
  },

  // ============ REQ-010: 微交互增强 ============
  initMicroInteractions() {
    // 涟漪效果：给所有按钮添加
    const rippleTargets = ".btn, .page-btn, .player-btn, .theme-btn, .settings-btn, .whitenoise-btn, .mood-option";
    document.addEventListener("click", (e) => {
      const target = e.target.closest(rippleTargets);
      if (!target) return;
      if (document.body.getAttribute("data-motion") === "reduced") return;

      const rect = target.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const ripple = document.createElement("span");
      ripple.className = "ripple";
      ripple.style.width = ripple.style.height = size + "px";
      ripple.style.left = (e.clientX - rect.left - size / 2) + "px";
      ripple.style.top = (e.clientY - rect.top - size / 2) + "px";
      target.appendChild(ripple);
      setTimeout(() => ripple.remove(), 600);
    });

    // 卡片 3D 倾斜已移除 — 保持编辑部版式的稳定感
  },

  // ============ REQ-010: 滚动入场动画 ============
  initScrollReveal() {
    // 为主要内容添加 scroll-reveal 类
    const toReveal = document.querySelectorAll(
      ".section-title, .article-item, .album-card, .travel-preview-card, " +
      ".message-item, .contact-card, .healing-card, .card, .empty-state"
    );
    toReveal.forEach((el, i) => {
      el.classList.add("scroll-reveal");
      el.style.transitionDelay = (i % 4) * 0.1 + "s";
    });

    if (!("IntersectionObserver" in window)) {
      // 降级：直接显示
      toReveal.forEach(el => el.classList.add("visible"));
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: "0px 0px -50px 0px" });

    toReveal.forEach(el => observer.observe(el));
  },

  highlightNav() {
    document.querySelectorAll(`[data-nav="${this.currentPage}"]`).forEach(a => a.classList.add("active"));
  },

  bindMenuToggle() {
    document.addEventListener("click", (e) => {
      if (e.target.closest("#menuToggle")) {
        document.getElementById("siteNav").classList.toggle("open");
      } else if (!e.target.closest("#siteNav") && !e.target.closest("#menuToggle")) {
        document.getElementById("siteNav").classList.remove("open");
      }
    });
  },

  currentTheme() {
    return localStorage.getItem("blog_theme") || "spring";
  },

  // ============ REQ-005: 白噪音管理器 ============
  whitenoiseManager: {
    volume: 0.4,
    ctx: null,
    sourceNode: null,
    gainNode: null,

    play(type) {
      this.stop();
      try {
        if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (this.ctx.state === "suspended") this.ctx.resume();
        const bufferSize = 2 * this.ctx.sampleRate;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const output = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          switch (type) {
            case "rain": output[i] = Math.random() * 2 - 1; break;
            case "ocean": output[i] = (Math.random() * 2 - 1) * 0.6 + Math.sin(i / 2000) * 0.3; break;
            case "fire": output[i] = Math.random() * Math.random() * (Math.random() > 0.9 ? 0.8 : 0.3); break;
            case "forest": output[i] = (Math.random() * 2 - 1) * 0.4; break;
            default: output[i] = Math.random() * 2 - 1;
          }
        }
        this.sourceNode = this.ctx.createBufferSource();
        this.sourceNode.buffer = buffer;
        this.sourceNode.loop = true;
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = type === "rain" ? 2000 : type === "ocean" ? 800 : 1500;
        this.gainNode = this.ctx.createGain();
        this.gainNode.gain.value = this.volume * 0.15;
        this.sourceNode.connect(filter);
        filter.connect(this.gainNode);
        this.gainNode.connect(this.ctx.destination);
        this.sourceNode.start();
      } catch (e) {
        console.warn("白噪音播放失败:", e);
      }
    },
    stop() {
      if (this.sourceNode) {
        try { this.sourceNode.stop(); } catch(e) {}
        this.sourceNode.disconnect();
        this.sourceNode = null;
      }
      if (this.gainNode) { this.gainNode.disconnect(); this.gainNode = null; }
      document.querySelectorAll(".whitenoise-btn").forEach(b => b.classList.remove("active"));
    },
    setVolume(v) {
      this.volume = v / 100;
      if (this.gainNode) this.gainNode.gain.value = this.volume * 0.15;
    }
  },

  // ====== 工具方法 ======
  formatViews(n) { return n >= 1000 ? (n / 1000).toFixed(1) + "k" : n; },
  formatDate(date) { return date ? date.replace(/-/g, "年").replace(/-/g, "月") + "日" : ""; },
  escapeHtml(str) {
    if (!str) return "";
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  },
  isEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); },
  getParam(key) { return new URLSearchParams(window.location.search).get(key); },
  paginate(list, page = 1, perPage = 5) {
    const start = (page - 1) * perPage;
    return { items: list.slice(start, start + perPage), total: list.length, pages: Math.ceil(list.length / perPage), page };
  },
  renderPagination(pages, current, onChange) {
    if (pages <= 1) return "";
    let html = '<div class="pagination">';
    html += `<button class="page-btn" ${current === 1 ? "disabled" : ""} data-page="${current - 1}">‹</button>`;
    for (let i = 1; i <= pages; i++) {
      html += `<button class="page-btn ${i === current ? "active" : ""}" data-page="${i}">${i}</button>`;
    }
    html += `<button class="page-btn" ${current === pages ? "disabled" : ""} data-page="${current + 1}">›</button>`;
    html += "</div>";
    return html;
  }
};

// 早期设置应用（避免 FOUC）
(function earlySettings() {
  try {
    const isLight = localStorage.getItem("blog_light") === "true";
    if (!isLight) {
      document.documentElement.setAttribute("data-dark", "true");
      document.body?.setAttribute("data-dark", "true");
    }
    const rootFont = localStorage.getItem("blog_root_font");
    if (rootFont) document.documentElement?.setAttribute("data-root-font", rootFont);
    const techOff = localStorage.getItem("blog_tech_off");
    if (techOff === "true") document.body?.classList.add("tech-off");
    const motion = localStorage.getItem("blog_motion");
    if (motion === "reduced") document.body?.setAttribute("data-motion", "reduced");
  } catch(e) {}
})();

document.addEventListener("DOMContentLoaded", () => App.init());
