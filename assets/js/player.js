/* =========================================================
   悬浮音乐播放器 v3（唱片胶囊版）
   - 左下角悬浮圆形唱片，点击展开胶囊控制条，可拖动位置
   - 播放/暂停/上一首/下一首/播放模式/静音/音量/播放列表
   - 首页歌词栏：声波律动 + 逐字打字机效果
   - localStorage 保存音量、曲目、播放模式与悬浮位置
   ========================================================= */

const PLAYER_ICONS = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>',
  loop: '<svg viewBox="0 0 24 24" aria-hidden="true" class="stroke"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 014-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 01-4 4H3"/></svg>',
  single: '<svg viewBox="0 0 24 24" aria-hidden="true" class="stroke"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 014-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 01-4 4H3"/><text x="10" y="15" fill="currentColor" stroke="none" font-size="8" font-weight="bold">1</text></svg>',
  random: '<svg viewBox="0 0 24 24" aria-hidden="true" class="stroke"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  volumeHigh: '<svg viewBox="0 0 24 24" aria-hidden="true" class="stroke"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 010 14.14M15.54 8.46a5 5 0 010 7.07"/></svg>',
  volumeLow: '<svg viewBox="0 0 24 24" aria-hidden="true" class="stroke"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 010 7.07"/></svg>',
  volumeMute: '<svg viewBox="0 0 24 24" aria-hidden="true" class="stroke"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>'
};

const PLAYER_MODES = {
  loop: { label: "列表循环", icon: PLAYER_ICONS.loop },
  single: { label: "单曲循环", icon: PLAYER_ICONS.single },
  random: { label: "随机播放", icon: PLAYER_ICONS.random }
};

const CDN_BASE = "https://cdn.jsdelivr.net/gh/HT-PrivateSpace/htblog@main/";

const Player = {
  audio: null,
  playlist: [],
  CDN_BASE: CDN_BASE,
  _cdnFailed: false,
  currentIndex: 0,
  isPlaying: false,
  playMode: "loop",
  muted: false,
  lastVolume: 60,
  saying: "",
  lyricTarget: "",
  barTimer: null,
  timers: {},
  didDrag: false,
  fabWiggleDone: false,
  mpTrackIndex: -1,
  mpActiveIndex: -1,
  _pageHiding: false,
  _navigating: false,
  _autoResuming: false,
  _autoResumePending: false,
  _lastSaveAt: 0,

  init() {
    this._embedded = window.self !== window.top;
    const parentPlayer = (this._embedded && window.parent && window.parent.Player && window.parent.Player !== this)
      ? window.parent.Player : null;
    if (this._embedded) document.documentElement.classList.add("is-embedded");
    let parentAudio = null;
    if (this._embedded && window.parent && window.parent !== window) {
      try {
        parentAudio = (parentPlayer && parentPlayer.audio) || window.parent.document.getElementById("audioPlayer");
      } catch (e) {}
    }
    this._hasParentAudio = !!(this._embedded && parentAudio);
    this.audio = parentAudio || document.getElementById("audioPlayer");
    if (!this.audio) return;
    this.playlist = DB.getMusic();

    const savedMode = localStorage.getItem("blog_player_mode") || "loop";
    this.playMode = PLAYER_MODES[savedMode] ? savedMode : "loop";
    const savedVolume = parseInt(localStorage.getItem("blog_player_volume") || "60");
    this.lastVolume = isNaN(savedVolume) ? 60 : savedVolume;
    this.saying = this.pickSaying();

    this.bindEvents();
    if (!this._embedded) this.bindPersistence();
    this.bindUI();
    this.bindDrag();
    this.bindLyricBar();
    this.bindOutsideCollapse();
    this.bindCloudPlayer();
    this.bindMusicPage();

    // 内嵌在壳层 iframe 中：直接复用外层播放器的音频，音频永不中断
    if (this._embedded && this._hasParentAudio) {
      const savedIndex = parseInt(localStorage.getItem("blog_player_index") || "0", 10) || 0;
      this.currentIndex = (parentPlayer && typeof parentPlayer.currentIndex === "number")
        ? parentPlayer.currentIndex
        : (this.playlist[savedIndex] ? savedIndex : 0);
      this.playMode = (parentPlayer && parentPlayer.playMode) || this.playMode;
      this.muted = parentPlayer ? !!parentPlayer.muted : !!this.audio.muted;
      this.lastVolume = (parentPlayer && parentPlayer.lastVolume) || this.lastVolume;
      this.isPlaying = !this.audio.paused;
      const track = this.playlist[this.currentIndex];
      if (track) {
        const titleEl = document.getElementById("playerTitle");
        if (titleEl) titleEl.textContent = track.title;
        const authorEl = document.getElementById("playerAuthor");
        if (authorEl) authorEl.textContent = track.author;
        this.setCover(track.cover);
        const durEl = document.getElementById("duration");
        if (durEl) durEl.textContent = track.duration || "0:00";
      }
      const slider = document.getElementById("volumeSlider");
      if (slider) slider.value = this.muted ? 0 : this.lastVolume;
      this.renderPlaylist();
      this.updateModeBtn();
      this.updateMuteBtn();
      this.updatePlayBtn();
      this.loadLocalLyrics(track, this.currentIndex);
      this.updateLyric(true);
      this.syncExtraWidgets(true);
      this.syncExtraProgress();
      return;
    }

    this.restorePosition();
    this.loadFromStorage();
    this.applyVolume();
    this.renderPlaylist();
    this.updateModeBtn();
    this.updateMuteBtn();
    this.updatePlayBtn();
    this.updateLyric(true);
    this.syncExtraWidgets(true);
    this.syncExtraProgress();
    this.restoreResumeState();

    // 会话内保持展开状态
    if (sessionStorage.getItem("blog_player_expanded") === "1") {
      this.expand(false);
    }
  },

  // 外层播放器同步内嵌页面切歌后的标题/封面等信息（不动音频）
  syncTrackFromChild(index) {
    if (typeof index !== "number" || !this.playlist[index]) return;
    if (index === this.currentIndex) return;
    this.currentIndex = index;
    localStorage.setItem("blog_player_index", this.currentIndex);
    const track = this.playlist[this.currentIndex];
    const titleEl = document.getElementById("playerTitle");
    if (titleEl) titleEl.textContent = track.title;
    const authorEl = document.getElementById("playerAuthor");
    if (authorEl) authorEl.textContent = track.author;
    this.setCover(track.cover);
    const durEl = document.getElementById("duration");
    if (durEl) durEl.textContent = track.duration || "0:00";
    this.lyricTarget = "";
    this.loadLocalLyrics(track, this.currentIndex);
    this.updateLyric(true);
    this.renderPlaylist();
    this.syncExtraWidgets(true);
    this.syncExtraProgress();
    this.updatePlayBtn();
    this.updateModeBtn();
  },

  // 内嵌页面联动外层播放器切歌（不动音频，仅刷新界面与歌词）
  syncFromParent(index) {
    if (typeof index !== "number" || !this.playlist[index]) return;
    if (index === this.currentIndex) return;
    this.currentIndex = index;
    const track = this.playlist[this.currentIndex];
    const titleEl = document.getElementById("playerTitle");
    if (titleEl) titleEl.textContent = track.title;
    const authorEl = document.getElementById("playerAuthor");
    if (authorEl) authorEl.textContent = track.author;
    this.setCover(track.cover);
    const durEl = document.getElementById("duration");
    if (durEl) durEl.textContent = track.duration || "0:00";
    this.lyricTarget = "";
    this.loadLocalLyrics(track, this.currentIndex);
    this.updateLyric(true);
    this.renderPlaylist();
    this.syncExtraWidgets(true);
    this.syncExtraProgress();
    this.updatePlayBtn();
  },

  pickSaying(exclude) {
    const pool = (typeof App !== "undefined" && App.healingQuotes && App.healingQuotes.length)
      ? App.healingQuotes
      : ["此刻的风，刚刚好。"];
    let next = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1 && next === exclude) {
      next = pool[(pool.indexOf(next) + 1) % pool.length];
    }
    return next;
  },

  refreshSaying() {
    this.saying = this.pickSaying(this.saying);
    this.updateLyric(true);
  },

  loadFromStorage() {
    const savedIndex = parseInt(localStorage.getItem("blog_player_index") || "0");
    this.currentIndex = (savedIndex >= 0 && savedIndex < this.playlist.length) ? savedIndex : 0;
    this.loadTrack(this.currentIndex, false);
    this.audio.volume = this.lastVolume / 100;
    const slider = document.getElementById("volumeSlider");
    if (slider) slider.value = this.muted ? 0 : this.lastVolume;
  },

  applyVolume() {
    if (!this.audio) return;
    this.audio.volume = this.lastVolume / 100;
    this.audio.muted = this.muted;
  },

  setCover(cover) {
    const img = document.getElementById("playerCover");
    const fabCover = document.getElementById("playerFabCover");
    const isUrl = typeof cover === "string" && /[\/.]/.test(cover);
    if (img) {
      if (isUrl) {
        img.src = cover;
        img.style.display = "block";
      } else {
        img.style.display = "none";
      }
    }
    if (fabCover) {
      if (isUrl) {
        fabCover.style.backgroundImage = `url("${cover}")`;
        fabCover.textContent = "";
      } else {
        fabCover.style.backgroundImage = "";
        fabCover.textContent = cover || "🎵";
      }
    }
  },

  // 线上环境音频走 jsDelivr CDN（国内比 GitHub Pages 快很多），本地预览保持相对路径
  resolveTrackSrc(src) {
    if (!src) return src;
    if (/^https?:\/\//i.test(src)) return src;
    const host = location.hostname;
    const isLocal = this._cdnFailed || window.__blogCdnFailed || host === "localhost" || host === "127.0.0.1" || host === "";
    if (isLocal) return src;
    return this.CDN_BASE + src.replace(/^\/+/, "");
  },

  loadTrack(index, autoplay = true) {
    if (!this.playlist.length) {
      this.updateLyric(true);
      return;
    }
    this.currentIndex = (index + this.playlist.length) % this.playlist.length;
    const track = this.playlist[this.currentIndex];
    const playSrc = this.resolveTrackSrc(track.src);
    let resolvedSrc = playSrc;
    try { resolvedSrc = new URL(playSrc, location.href).href; } catch (e) {}
    // 预热的音频已经加载并定位到断点进度，保持不动，避免重新加载造成卡顿
    const bootedSame = this.audio.dataset.boot === "1" && this.audio.src === resolvedSrc;
    if (!bootedSame) {
      this.audio.src = playSrc;
      delete this.audio.dataset.boot;
    }
    localStorage.setItem("blog_player_index", this.currentIndex);

    const titleEl = document.getElementById("playerTitle");
    if (titleEl) titleEl.textContent = track.title;
    const authorEl = document.getElementById("playerAuthor");
    if (authorEl) authorEl.textContent = track.author;
    this.setCover(track.cover);
    const durEl = document.getElementById("duration");
    if (durEl) durEl.textContent = track.duration || "0:00";
    if (!bootedSame) {
      const curEl = document.getElementById("currentTime");
      if (curEl) curEl.textContent = "0:00";
      const fill = document.getElementById("progressFill");
      if (fill) fill.style.width = "0%";
      const bar = document.getElementById("progressBar");
      if (bar) bar.setAttribute("aria-valuenow", "0");
    }

    this.lyricTarget = "";
    this.loadLocalLyrics(track, this.currentIndex);
    this.updateLyric(true);
    this.renderPlaylist();
    this.syncExtraWidgets(true);
    this.syncExtraProgress();
    if (autoplay) this.play();
    else this.updatePlayBtn();
    if (this._embedded) {
      if (window.parent && window.parent.Player && window.parent.Player !== this) {
        try { window.parent.Player.syncTrackFromChild(this.currentIndex); } catch (e) {}
      }
    } else {
      const frame = document.getElementById("shellFrame");
      const child = frame && frame.contentWindow && frame.contentWindow.Player;
      if (child && child !== this) {
        try { child.syncFromParent(this.currentIndex); } catch (e) {}
      }
    }
  },

  play() {
    if (!this.audio.src) {
      this.loadTrack(0, true);
      return;
    }
    const p = this.audio.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        this.isPlaying = false;
        this.updatePlayBtn();
        if (this._autoResumePending) this.showResumeChip();
      });
    }
    this.isPlaying = true;
    this.updatePlayBtn();
  },

  /* —— 跨页面续播（同标签页切换板块时保持音乐） —— */
  bindPersistence() {
    document.addEventListener("click", (e) => {
      const a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if (!a || a.target === "_blank") return;
      const href = a.getAttribute("href") || "";
      if (!href || href.startsWith("#") || href.startsWith("javascript:") || href.startsWith("mailto:")) return;
      const targetFile = href.split("#")[0].split("/").pop();
      const currentFile = location.pathname.split("/").pop() || "index.html";
      if (targetFile && targetFile !== currentFile && this.isPlaying) {
        this._navigating = true;
        this.writeResumeState();
        setTimeout(() => { this._navigating = false; }, 4000);
      }
    }, true);
  },

  writeResumeState() {
    if (!this.audio) return;
    try {
      const track = this.playlist[this.currentIndex];
      sessionStorage.setItem("blog_player_resume", JSON.stringify({
        index: this.currentIndex,
        src: track ? track.src : "",
        time: this.audio.currentTime || 0,
        playing: true,
        updated: Date.now()
      }));
    } catch (e) {}
  },

  saveResumeState(forcePlaying) {
    if (this._pageHiding || !this.audio) return;
    const playing = typeof forcePlaying === "boolean" ? forcePlaying : this.isPlaying;
    try {
      if (!playing) {
        sessionStorage.removeItem("blog_player_resume");
        return;
      }
    } catch (e) {
      return;
    }
    this.writeResumeState();
  },

  restoreResumeState() {
    let state = null;
    try {
      state = JSON.parse(sessionStorage.getItem("blog_player_resume") || "null");
    } catch (e) {
      state = null;
    }
    if (!state || !state.playing) return;
    if (Date.now() - (state.updated || 0) > 30 * 60 * 1000) {
      try { sessionStorage.removeItem("blog_player_resume"); } catch (e) {}
      return;
    }
    if (typeof state.index === "number" && state.index !== this.currentIndex && this.playlist[state.index]) {
      this.loadTrack(state.index, false);
    }
    const savedTime = Number(state.time) || 0;

    // 预热音频已自动续播且进度正确：无需再次 seek，避免切换瞬间卡顿
    if (this.audio.dataset.boot === "1" && !this.audio.paused && Math.abs(this.audio.currentTime - savedTime) < 2.5) {
      this.isPlaying = true;
      this.hideResumeChip();
      this.updatePlayBtn();
      this._autoResuming = true;
      this.syncExtraWidgets(false);
      this.syncExtraProgress();
      setTimeout(() => { this._autoResuming = false; }, 600);
      return;
    }

    this._autoResuming = true;
    this._autoResumePending = true;

    const seekToSaved = () => {
      if (savedTime <= 0.2) return;
      const dur = this.audio.duration;
      const target = dur && isFinite(dur) && dur > 0
        ? Math.min(savedTime, Math.max(0, dur - 0.3))
        : savedTime;
      if (Math.abs(this.audio.currentTime - target) < 0.5) return;
      try { this.audio.currentTime = target; } catch (e) {}
    };

    // 播放真正开始后再校准：部分浏览器会忽略 play 之前的 seek，导致从头播放
    const enforceSeek = () => {
      if (savedTime <= 0.2 || !this.isPlaying) return;
      if (this.audio.seeking) return;
      if (this.audio.currentTime < savedTime - 1.2) seekToSaved();
    };

    const onPlaying = () => {
      enforceSeek();
      this.syncExtraProgress();
      setTimeout(() => { this._autoResuming = false; }, 300);
    };
    this.audio.addEventListener("playing", onPlaying, { once: true });
    this.audio.addEventListener("canplay", enforceSeek, { once: true });

    const begin = () => {
      seekToSaved();
      this.syncExtraProgress();
      this.play();
      // 连续几次兜底校准，确保进度落点稳定在切换前的时刻
      const startedAt = Date.now();
      const retryTimer = setInterval(() => {
        if (Date.now() - startedAt > 1500) {
          clearInterval(retryTimer);
          return;
        }
        enforceSeek();
      }, 200);
    };

    if (this.audio.readyState >= 1) {
      begin();
    } else {
      const onMeta = () => {
        this.audio.removeEventListener("loadedmetadata", onMeta);
        begin();
      };
      this.audio.addEventListener("loadedmetadata", onMeta);
    }
    setTimeout(() => { this._autoResuming = false; }, 1800);
  },

  showResumeChip() {
    if (document.getElementById("resumeChip")) return;
    const btn = document.createElement("button");
    btn.id = "resumeChip";
    btn.type = "button";
    btn.className = "player-resume-chip";
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><span>继续播放音乐</span>';
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.hideResumeChip();
      this.play();
    });
    document.body.appendChild(btn);
  },

  hideResumeChip() {
    const chip = document.getElementById("resumeChip");
    if (chip) chip.remove();
  },

  pause() {
    this.audio.pause();
    this.isPlaying = false;
    this.updatePlayBtn();
  },

  toggle() {
    if (this.isPlaying) this.pause();
    else this.play();
  },

  next() {
    if (!this.playlist.length) return;
    if (this.playlist.length === 1) {
      this.audio.currentTime = 0;
      this.play();
      return;
    }
    let idx;
    if (this.playMode === "random") {
      do { idx = Math.floor(Math.random() * this.playlist.length); } while (idx === this.currentIndex);
    } else {
      idx = this.currentIndex + 1;
    }
    this.loadTrack(idx, true);
  },

  prev() {
    if (!this.playlist.length) return;
    if (this.playlist.length === 1) {
      this.audio.currentTime = 0;
      this.play();
      return;
    }
    this.loadTrack(this.currentIndex - 1, true);
  },

  updatePlayBtn() {
    const btn = document.getElementById("playBtn");
    if (btn) {
      btn.innerHTML = this.isPlaying ? PLAYER_ICONS.pause : PLAYER_ICONS.play;
      btn.setAttribute("aria-label", this.isPlaying ? "暂停" : "播放");
      btn.title = this.isPlaying ? "暂停" : "播放";
    }
    const root = document.getElementById("musicPlayer");
    if (root) root.classList.toggle("is-playing", this.isPlaying);
    const bar = document.getElementById("lyricBar");
    if (bar) bar.classList.toggle("is-playing", this.isPlaying);
    ["cpPlay", "mpPlay"].forEach((id) => {
      const b = document.getElementById(id);
      if (b) {
        b.innerHTML = this.isPlaying ? PLAYER_ICONS.pause : PLAYER_ICONS.play;
        b.setAttribute("aria-label", this.isPlaying ? "暂停" : "播放");
        b.title = this.isPlaying ? "暂停" : "播放";
      }
    });
    const cpCard = document.getElementById("cloudPlayer");
    if (cpCard) cpCard.classList.toggle("is-playing", this.isPlaying);
    const mp = document.getElementById("musicPage");
    if (mp) mp.classList.toggle("is-playing", this.isPlaying);
  },

  toggleMode() {
    const order = ["loop", "single", "random"];
    const i = order.indexOf(this.playMode);
    this.playMode = order[(i + 1) % order.length];
    localStorage.setItem("blog_player_mode", this.playMode);
    this.updateModeBtn();
  },

  updateModeBtn() {
    const meta = PLAYER_MODES[this.playMode] || PLAYER_MODES.loop;
    ["modeBtn", "mpMode"].forEach((id) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.innerHTML = meta.icon;
      btn.title = meta.label;
      btn.setAttribute("aria-label", meta.label);
    });
  },

  toggleMute() {
    this.muted = !this.muted;
    this.audio.muted = this.muted;
    if (!this.muted && this.audio.volume === 0) {
      this.audio.volume = this.lastVolume / 100;
    }
    this.updateMuteBtn();
  },

  updateMuteBtn() {
    const vol = this.muted ? 0 : this.lastVolume;
    const icon = this.muted || vol === 0
      ? PLAYER_ICONS.volumeMute
      : (vol > 50 ? PLAYER_ICONS.volumeHigh : PLAYER_ICONS.volumeLow);
    const label = this.muted ? "取消静音" : "静音";
    ["muteBtn", "mpMute"].forEach((id) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.innerHTML = icon;
      btn.title = label;
      btn.setAttribute("aria-label", label);
    });
    ["volumeSlider", "mpVolume"].forEach((id) => {
      const slider = document.getElementById(id);
      if (slider) slider.value = this.muted ? 0 : this.lastVolume;
    });
  },

  seek(percent) {
    if (!this.audio.duration) return;
    const p = Math.max(0, Math.min(1, percent));
    this.audio.currentTime = this.audio.duration * p;
    const fill = document.getElementById("progressFill");
    if (fill) fill.style.width = (p * 100) + "%";
    const time = document.getElementById("currentTime");
    if (time) time.textContent = this.formatTime(this.audio.duration * p);
    const bar = document.getElementById("progressBar");
    if (bar) bar.setAttribute("aria-valuenow", String(Math.round(p * 100)));
    this.updateLyric();
    this.syncExtraProgress();
    this.syncMusicLyrics();
  },

  setVolume(percent) {
    this.lastVolume = percent;
    localStorage.setItem("blog_player_volume", percent);
    if (!this.muted) this.audio.volume = percent / 100;
    this.updateMuteBtn();
  },

  renderPlaylist() {
    const wrap = document.getElementById("playlistItems");
    if (!wrap) return;
    if (!this.playlist.length) {
      wrap.innerHTML = '<div class="playlist-empty">播放列表是空的</div>';
      return;
    }
    wrap.innerHTML = this.playlist.map((t, i) => {
      const current = i === this.currentIndex;
      const isUrl = typeof t.cover === "string" && /[\/.]/.test(t.cover);
      const coverStyle = isUrl ? `style="background-image:url('${t.cover}')"` : "";
      const coverText = isUrl ? "" : App.escapeHtml(t.cover || "🎵");
      return `
        <div class="playlist-item ${current ? "playing" : ""}" data-index="${i}">
          <span class="pl-cover" ${coverStyle}>${coverText}</span>
          <div class="pl-meta">
            <div class="pl-title">${App.escapeHtml(t.title)}</div>
            <div class="pl-author">${App.escapeHtml(t.author)}</div>
          </div>
          ${current
            ? '<span class="pl-eq" aria-hidden="true"><i></i><i></i><i></i></span>'
            : `<span class="pl-duration">${App.escapeHtml(t.duration || "")}</span>`}
        </div>
      `;
    }).join("");
  },

  highlightPlaylistItem() {
    this.renderPlaylist();
  },

  /* —— 歌词 / 心语 —— */
  // 解析 LRC 歌词文本为 [{ t, text }]
  parseLrc(raw) {
    if (!raw) return [];
    const entries = [];
    let offset = 0;
    const tsRe = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
    raw.replace(/^\uFEFF/, "").split(/\r?\n/).forEach(line => {
      const off = line.match(/^\[offset:\s*([+-]?\d+)\s*\]/i);
      if (off) {
        offset = parseInt(off[1], 10) / 1000;
        return;
      }
      const stamps = [];
      let m;
      tsRe.lastIndex = 0;
      while ((m = tsRe.exec(line))) {
        const frac = m[3] ? parseInt(m[3], 10) / Math.pow(10, m[3].length) : 0;
        stamps.push(parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac);
      }
      if (!stamps.length) return;
      const text = line.replace(tsRe, "").trim();
      if (!text) return;
      stamps.forEach(sec => entries.push({ t: Math.max(0, sec + offset), text }));
    });
    entries.sort((a, b) => a.t - b.t);
    return entries;
  },

  // 自动加载 assets/lyrics/ 下的同名 .lrc 歌词文件（线上优先 CDN，失败回退本地）
  loadLocalLyrics(track, index) {
    if (!track || track._lrcTried) return;
    track._lrcTried = true;
    const base = (track.src || "").split("/").pop().replace(/\.[^.]+$/, "");
    if (!base) return;
    const rel = "assets/lyrics/" + base + ".lrc";
    const cdn = this.resolveTrackSrc(rel);
    const fetchText = (url, fallback) => fetch(url, { cache: "no-store" })
      .then(res => (res.ok ? res.text() : (fallback ? fetchText(fallback, null) : "")))
      .catch(() => (fallback ? fetchText(fallback, null) : ""));
    fetchText(cdn, cdn !== rel ? rel : null)
      .then(raw => {
        const parsed = this.parseLrc(raw);
        if (!parsed.length) return;
        track.lyrics = parsed;
        if (this.playlist[this.currentIndex] === track) {
          this.lyricTarget = "";
          this.updateLyric(true);
          if (document.getElementById("musicPage")) this.renderMusicLyrics();
        }
      })
      .catch(() => {});
  },

  getTargetText() {
    if (!this.playlist.length) return this.saying || "此刻，安静听风";
    if (!this.isPlaying) return this.saying;
    const track = this.playlist[this.currentIndex];
    if (track && Array.isArray(track.lyrics) && track.lyrics.length) {
      const t = this.audio.currentTime || 0;
      let line = track.lyrics[0].text;
      for (let i = 0; i < track.lyrics.length; i++) {
        if (t >= track.lyrics[i].t) line = track.lyrics[i].text;
        else break;
      }
      return line;
    }
    if (track) return `♪ ${track.title} · ${track.author} ♪`;
    return "♪ ♪";
  },

  updateLyric(force = false) {
    const text = this.getTargetText();
    if (!force && text === this.lyricTarget) return;
    this.lyricTarget = text;
    const line = document.getElementById("playerLyric");
    if (line) line.textContent = text;
    this.typeBar(text);
    const cpLyric = document.getElementById("cpLyric");
    if (cpLyric) this.typeTextTo(cpLyric, text, "cp");
    const mpLine = document.getElementById("mpLyricLine");
    if (mpLine) mpLine.textContent = text;
  },

  typeTextTo(el, text, key) {
    if (!el) return;
    if (this.timers[key]) {
      clearInterval(this.timers[key]);
      this.timers[key] = null;
    }
    if (!text) {
      el.textContent = "";
      return;
    }
    const reduced = document.body.getAttribute("data-motion") === "reduced" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      el.textContent = text;
      return;
    }
    const chars = Array.from(text);
    let i = 0;
    el.textContent = "";
    this.timers[key] = setInterval(() => {
      i++;
      el.textContent = chars.slice(0, i).join("");
      if (i >= chars.length) {
        clearInterval(this.timers[key]);
        this.timers[key] = null;
      }
    }, 45);
  },

  typeBar(text) {
    const el = document.getElementById("lyricText");
    if (!el) return;
    if (this.barTimer) {
      clearInterval(this.barTimer);
      this.barTimer = null;
    }
    if (!text) {
      el.textContent = "";
      return;
    }
    const reduced = document.body.getAttribute("data-motion") === "reduced" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      el.textContent = text;
      return;
    }
    const chars = Array.from(text);
    let i = 0;
    el.textContent = "";
    this.barTimer = setInterval(() => {
      i++;
      el.textContent = chars.slice(0, i).join("");
      if (i >= chars.length) {
        clearInterval(this.barTimer);
        this.barTimer = null;
      }
    }, 50);
  },

  bindLyricBar() {
    const bar = document.getElementById("lyricBar");
    if (!bar) return;
    const activate = () => {
      if (!this.isPlaying) this.refreshSaying();
      else this.expand(false);
    };
    bar.addEventListener("click", activate);
    bar.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        activate();
      }
    });
  },

  /* —— 展开 / 折叠 —— */
  expand(openPlaylist = false) {
    const root = document.getElementById("musicPlayer");
    if (!root) return;
    root.classList.remove("is-collapsed");
    root.classList.add("is-expanded");
    const fab = document.getElementById("playerFab");
    if (fab) fab.setAttribute("aria-expanded", "true");
    sessionStorage.setItem("blog_player_expanded", "1");
    if (openPlaylist) {
      const panel = document.getElementById("playlistPanel");
      if (panel) {
        // 延迟到当前点击事件冒泡结束（document 的点击外部关闭逻辑）之后再打开
        setTimeout(() => {
          this.positionPlaylist();
          panel.classList.add("open");
        }, 0);
      }
    }
    requestAnimationFrame(() => {
      this.restoreRawPosition();
    });
  },

  collapse() {
    const root = document.getElementById("musicPlayer");
    if (!root) return;
    root.classList.add("is-collapsed");
    root.classList.remove("is-expanded");
    const fab = document.getElementById("playerFab");
    if (fab) fab.setAttribute("aria-expanded", "false");
    const panel = document.getElementById("playlistPanel");
    if (panel) panel.classList.remove("open");
    sessionStorage.setItem("blog_player_expanded", "0");
    requestAnimationFrame(() => {
      this.restoreRawPosition();
    });
  },

  positionPlaylist() {
    const panel = document.getElementById("playlistPanel");
    const bar = document.getElementById("playerBar");
    if (!panel || !bar) return;
    const rect = bar.getBoundingClientRect();
    panel.classList.toggle("down", rect.top < 280);
  },

  /* —— 拖动悬浮位置 —— */
  bindDrag() {
    const root = document.getElementById("musicPlayer");
    if (!root) return;
    let sx = 0, sy = 0, ox = 0, oy = 0, dragging = false, moved = false;

    root.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const interactive = e.target.closest("button, input, .playlist-panel");
      if (interactive && !e.target.closest("#playerFab")) return;
      const rect = root.getBoundingClientRect();
      sx = e.clientX;
      sy = e.clientY;
      ox = rect.left;
      oy = rect.top;
      dragging = true;
      moved = false;
      this.didDrag = false;
      root.classList.add("dragging");
    });

    window.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (!moved && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) moved = true;
      if (!moved) return;
      this.didDrag = true;
      const rect = root.getBoundingClientRect();
      const maxLeft = Math.max(10, window.innerWidth - rect.width - 10);
      const maxTop = Math.max(10, window.innerHeight - rect.height - 10);
      const left = Math.min(Math.max(10, ox + dx), maxLeft);
      const top = Math.min(Math.max(10, oy + dy), maxTop);
      root.style.left = left + "px";
      root.style.top = top + "px";
      root.style.right = "auto";
      root.style.bottom = "auto";
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      root.classList.remove("dragging");
      if (moved) {
        const rect = root.getBoundingClientRect();
        localStorage.setItem("blog_player_pos", JSON.stringify({
          left: Math.round(rect.left),
          top: Math.round(rect.top)
        }));
        setTimeout(() => { this.didDrag = false; }, 60);
      }
    };
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
  },

  restorePosition() {
    this.restoreRawPosition();
    window.addEventListener("resize", () => this.restoreRawPosition());
  },

  restoreRawPosition() {
    const root = document.getElementById("musicPlayer");
    if (!root) return;
    let pos = null;
    try {
      pos = JSON.parse(localStorage.getItem("blog_player_pos") || "null");
    } catch (e) {
      pos = null;
    }
    const rect = root.getBoundingClientRect();
    let left, top;
    if (pos && typeof pos.left === "number" && typeof pos.top === "number") {
      left = pos.left;
      top = pos.top;
    } else {
      if (!root.style.left && !root.style.top) return;
      left = rect.left;
      top = rect.top;
    }
    const maxLeft = Math.max(10, window.innerWidth - rect.width - 10);
    const maxTop = Math.max(10, window.innerHeight - rect.height - 10);
    root.style.left = Math.min(Math.max(10, left), maxLeft) + "px";
    root.style.top = Math.min(Math.max(10, top), maxTop) + "px";
    root.style.right = "auto";
    root.style.bottom = "auto";
  },

  bindUI() {
    const playBtn = document.getElementById("playBtn");
    if (playBtn) playBtn.addEventListener("click", () => this.toggle());
    const nextBtn = document.getElementById("nextBtn");
    if (nextBtn) nextBtn.addEventListener("click", () => this.next());
    const prevBtn = document.getElementById("prevBtn");
    if (prevBtn) prevBtn.addEventListener("click", () => this.prev());
    const modeBtn = document.getElementById("modeBtn");
    if (modeBtn) modeBtn.addEventListener("click", () => this.toggleMode());
    const muteBtn = document.getElementById("muteBtn");
    if (muteBtn) muteBtn.addEventListener("click", () => this.toggleMute());

    const fab = document.getElementById("playerFab");
    if (fab) {
      fab.addEventListener("click", () => {
        if (this.didDrag) return;
        this.expand();
      });
    }

    // 进度条点击 / 拖动跳转
    const bar = document.getElementById("progressBar");
    if (bar) {
      const percentFromEvent = (e) => {
        const rect = bar.getBoundingClientRect();
        return (e.clientX - rect.left) / rect.width;
      };
      bar.addEventListener("pointerdown", (e) => {
        bar.classList.add("is-dragging");
        if (bar.setPointerCapture) {
          try { bar.setPointerCapture(e.pointerId); } catch (err) {}
        }
        this.seek(percentFromEvent(e));
      });
      bar.addEventListener("pointermove", (e) => {
        if (bar.classList.contains("is-dragging")) this.seek(percentFromEvent(e));
      });
      const endDrag = () => bar.classList.remove("is-dragging");
      bar.addEventListener("pointerup", endDrag);
      bar.addEventListener("pointercancel", endDrag);

      bar.addEventListener("keydown", (e) => {
        if (!this.audio.duration) return;
        if (e.key === "ArrowRight") {
          this.audio.currentTime = Math.min(this.audio.duration, this.audio.currentTime + 5);
        } else if (e.key === "ArrowLeft") {
          this.audio.currentTime = Math.max(0, this.audio.currentTime - 5);
        }
      });
    }

    // 音量
    const slider = document.getElementById("volumeSlider");
    if (slider) {
      slider.addEventListener("input", (e) => {
        const v = parseInt(e.target.value, 10);
        if (this.muted && v > 0) {
          this.muted = false;
          this.audio.muted = false;
        }
        this.setVolume(v);
      });
    }

    // 播放列表切换
    const playlistToggle = document.getElementById("playlistToggle");
    const panel = document.getElementById("playlistPanel");
    if (playlistToggle && panel) {
      playlistToggle.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!panel.classList.contains("open")) this.positionPlaylist();
        panel.classList.toggle("open");
      });
    }
    const playlistClose = document.getElementById("playlistClose");
    if (playlistClose && panel) {
      playlistClose.addEventListener("click", (e) => {
        e.stopPropagation();
        panel.classList.remove("open");
      });
    }
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".playlist-toggle")) {
        const p = document.getElementById("playlistPanel");
        if (p) p.classList.remove("open");
      }
    });

    const items = document.getElementById("playlistItems");
    if (items) {
      items.addEventListener("click", (e) => {
        const item = e.target.closest(".playlist-item");
        if (item) {
          this.loadTrack(parseInt(item.dataset.index, 10), true);
          const p = document.getElementById("playlistPanel");
          if (p) p.classList.remove("open");
        }
      });
    }

    const collapseBtn = document.getElementById("collapseBtn");
    if (collapseBtn) collapseBtn.addEventListener("click", () => this.collapse());
  },

  bindOutsideCollapse() {
    document.addEventListener("mousedown", (e) => {
      const root = document.getElementById("musicPlayer");
      if (!root) return;
      if (root.classList.contains("is-expanded") && !root.contains(e.target)) {
        this.collapse();
      }
    });
  },

  /* —— 首页云音乐卡片 —— */
  bindCloudPlayer() {
    const cp = document.getElementById("cloudPlayer");
    if (!cp) return;
    const stop = (e) => e.stopPropagation();
    const bind = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", (e) => { stop(e); fn(); });
    };
    bind("cpPrev", () => this.prev());
    bind("cpNext", () => this.next());
    bind("cpPlay", () => this.toggle());
    const range = document.getElementById("cpProgress");
    if (range) {
      range.addEventListener("click", stop);
      range.addEventListener("pointerdown", stop);
      range.addEventListener("input", (e) => {
        stop(e);
        this.seek(parseInt(e.target.value, 10) / 100);
      });
    }
    cp.addEventListener("click", (e) => {
      if (e.target.closest("button, input")) return;
      location.href = "music.html";
    });
  },

  /* —— 独立音乐页 —— */
  bindMusicPage() {
    if (!document.getElementById("musicPage")) return;
    const bind = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", fn);
    };
    bind("mpPrev", () => this.prev());
    bind("mpNext", () => this.next());
    bind("mpPlay", () => this.toggle());
    bind("mpMode", () => this.toggleMode());
    bind("mpMute", () => this.toggleMute());

    const vol = document.getElementById("mpVolume");
    if (vol) {
      vol.addEventListener("input", (e) => {
        const v = parseInt(e.target.value, 10);
        if (this.muted && v > 0) {
          this.muted = false;
          this.audio.muted = false;
        }
        this.setVolume(v);
      });
    }

    const prog = document.getElementById("mpProgress");
    if (prog) {
      prog.addEventListener("input", (e) => {
        this.seek(parseInt(e.target.value, 10) / 100);
      });
    }

    document.querySelectorAll(".mp-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".mp-tab").forEach((t) => {
          t.classList.toggle("active", t === tab);
          t.setAttribute("aria-selected", t === tab ? "true" : "false");
        });
        const key = tab.dataset.tab;
        const lp = document.getElementById("mpPanelLyrics");
        const pp = document.getElementById("mpPanelPlaylist");
        if (lp && pp) {
          lp.hidden = key !== "lyrics";
          pp.hidden = key !== "playlist";
        }
      });
    });

    const lyricsWrap = document.getElementById("mpLyrics");
    if (lyricsWrap) {
      lyricsWrap.addEventListener("click", (e) => {
        const item = e.target.closest(".mp-lyric-item");
        if (!item) return;
        const t = parseFloat(item.dataset.t || "0");
        const dur = this.audio.duration;
        if (dur) {
          this.seek(t / dur);
        } else {
          this.play();
          setTimeout(() => {
            if (this.audio.duration) this.seek(t / this.audio.duration);
          }, 350);
        }
      });
    }

    const pl = document.getElementById("mpPlaylist");
    if (pl) {
      pl.addEventListener("click", (e) => {
        const item = e.target.closest("[data-index]");
        if (item) this.loadTrack(parseInt(item.dataset.index, 10), true);
      });
    }
  },

  syncExtraWidgets(force = false) {
    const track = this.playlist[this.currentIndex];
    if (!track) return;
    const isUrl = typeof track.cover === "string" && /[\/.]/.test(track.cover);

    const cp = document.getElementById("cloudPlayer");
    if (cp) {
      const cover = document.getElementById("cpCover");
      if (cover && isUrl) cover.src = track.cover;
      const title = document.getElementById("cpTitle");
      if (title) title.textContent = track.title;
      const artist = document.getElementById("cpArtist");
      if (artist) artist.textContent = track.author;
      const dur = document.getElementById("cpDuration");
      if (dur) dur.textContent = track.duration || "0:00";
    }

    if (document.getElementById("musicPage")) {
      const cover = document.getElementById("mpCover");
      if (cover && isUrl) cover.src = track.cover;
      const title = document.getElementById("mpTitle");
      if (title) title.textContent = track.title;
      const artist = document.getElementById("mpArtist");
      if (artist) artist.textContent = track.author;
      const dur = document.getElementById("mpDuration");
      if (dur) dur.textContent = track.duration || "0:00";
      const glow = document.getElementById("mpGlow");
      if (glow && isUrl) glow.style.backgroundImage = `url("${track.cover}")`;
      if (this.mpTrackIndex !== this.currentIndex || force) {
        this.mpTrackIndex = this.currentIndex;
        this.renderMusicLyrics();
        this.renderMusicPlaylist();
      }
    }
  },

  syncExtraProgress() {
    const d = this.audio.duration || 0;
    const cur = this.audio.currentTime || 0;
    const p = d ? Math.min(100, (cur / d) * 100) : 0;
    const curStr = this.formatTime(cur);
    const durStr = d ? this.formatTime(d) : null;

    const cpRange = document.getElementById("cpProgress");
    if (cpRange) {
      cpRange.value = p;
      cpRange.style.background = `linear-gradient(to right, var(--accent) ${p}%, rgba(148, 163, 184, 0.35) ${p}%)`;
    }
    const cpCur = document.getElementById("cpCurrent");
    if (cpCur) cpCur.textContent = curStr;
    if (durStr) {
      const cpDur = document.getElementById("cpDuration");
      if (cpDur) cpDur.textContent = durStr;
    }

    const mpFill = document.getElementById("mpProgressFill");
    if (mpFill) mpFill.style.width = p + "%";
    const mpRange = document.getElementById("mpProgress");
    if (mpRange) mpRange.value = p;
    const mpCur = document.getElementById("mpCurrent");
    if (mpCur) mpCur.textContent = curStr;
    if (durStr) {
      const mpDur = document.getElementById("mpDuration");
      if (mpDur) mpDur.textContent = durStr;
    }
  },

  renderMusicLyrics() {
    const wrap = document.getElementById("mpLyrics");
    if (!wrap) return;
    const track = this.playlist[this.currentIndex];
    this.mpActiveIndex = -1;
    if (!track || !Array.isArray(track.lyrics) || !track.lyrics.length) {
      wrap.innerHTML = '<div class="mp-empty">暂无歌词，安静听一会儿歌吧。<span class="mp-empty-tip">放入同名 .lrc 文件到 assets/lyrics/ 后会自动显示</span></div>';
      return;
    }
    wrap.innerHTML = '<div class="mp-lyrics-pad"></div>' +
      track.lyrics.map((l, i) =>
        `<div class="mp-lyric-item" data-index="${i}" data-t="${l.t}">${App.escapeHtml(l.text)}</div>`
      ).join("") +
      '<div class="mp-lyrics-pad"></div>';
    this.syncMusicLyrics();
  },

  renderMusicPlaylist() {
    const wrap = document.getElementById("mpPlaylist");
    if (!wrap) return;
    if (!this.playlist.length) {
      wrap.innerHTML = '<div class="mp-empty">播放列表是空的</div>';
      return;
    }
    wrap.innerHTML = this.playlist.map((t, i) => {
      const current = i === this.currentIndex;
      const isUrl = typeof t.cover === "string" && /[\/.]/.test(t.cover);
      const cover = isUrl ? `style="background-image:url('${t.cover}')"` : "";
      return `
        <button class="mp-song ${current ? "playing" : ""}" type="button" data-index="${i}">
          <span class="mp-song-index">${current
            ? '<span class="pl-eq" aria-hidden="true"><i></i><i></i><i></i></span>'
            : String(i + 1).padStart(2, "0")}</span>
          <span class="mp-song-cover" ${cover}>${isUrl ? "" : App.escapeHtml(t.cover || "🎵")}</span>
          <span class="mp-song-meta">
            <span class="mp-song-title">${App.escapeHtml(t.title)}</span>
            <span class="mp-song-artist">${App.escapeHtml(t.author)}</span>
          </span>
          <span class="mp-song-dur">${App.escapeHtml(t.duration || "")}</span>
        </button>
      `;
    }).join("");
  },

  syncMusicLyrics() {
    const wrap = document.getElementById("mpLyrics");
    if (!wrap) return;
    const track = this.playlist[this.currentIndex];
    if (!track || !Array.isArray(track.lyrics) || !track.lyrics.length) return;
    const t = this.audio.currentTime || 0;
    let idx = 0;
    for (let i = 0; i < track.lyrics.length; i++) {
      if (t >= track.lyrics[i].t) idx = i;
      else break;
    }
    const items = wrap.querySelectorAll(".mp-lyric-item");
    if (!items.length) return;
    if (idx === this.mpActiveIndex) return;
    this.mpActiveIndex = idx;
    items.forEach((el, i) => {
      el.classList.toggle("active", i === idx);
      el.classList.toggle("passed", i < idx);
    });
    const active = items[idx];
    if (active) {
      const wrapRect = wrap.getBoundingClientRect();
      const elRect = active.getBoundingClientRect();
      if (wrapRect.height > 0) {
        wrap.scrollTo({
          top: wrap.scrollTop + (elRect.top - wrapRect.top) - wrap.clientHeight / 2 + elRect.height / 2,
          behavior: "smooth"
        });
      }
    }
  },

  _onAudio(event, handler, opts) {
    this.audio.addEventListener(event, handler, opts);
    if (this._embedded) {
      if (!this._audioListeners) {
        this._audioListeners = [];
        window.addEventListener("pagehide", () => {
          if (!this._audioListeners) return;
          this._audioListeners.forEach(item => {
            try { this.audio.removeEventListener(item.event, item.handler, item.opts); } catch (e) {}
          });
          this._audioListeners = null;
        }, { once: true });
      }
      this._audioListeners.push({ event, handler, opts });
    }
  },

  bindEvents() {
    this._onAudio("timeupdate", () => {
      if (!this.audio.duration) return;
      const percent = (this.audio.currentTime / this.audio.duration) * 100;
      const fill = document.getElementById("progressFill");
      if (fill) fill.style.width = percent + "%";
      const curEl = document.getElementById("currentTime");
      if (curEl) curEl.textContent = this.formatTime(this.audio.currentTime);
      const bar = document.getElementById("progressBar");
      if (bar) bar.setAttribute("aria-valuenow", String(Math.round(percent)));
      this.updateLyric();
      this.syncExtraProgress();
      this.syncMusicLyrics();
      const now = Date.now();
      if (!this._embedded && this.isPlaying && now - this._lastSaveAt > 700) {
        this._lastSaveAt = now;
        this.saveResumeState(true);
      }
    });

    window.addEventListener("pagehide", () => {
      if (this._embedded) return;
      const wasPlaying = this.isPlaying || this._navigating;
      this._pageHiding = true;
      if (wasPlaying) this.writeResumeState();
    });
    window.addEventListener("beforeunload", () => {
      if (this._embedded) return;
      const wasPlaying = this.isPlaying || this._navigating;
      this._pageHiding = true;
      if (wasPlaying) this.writeResumeState();
    });
    document.addEventListener("visibilitychange", () => {
      if (this._embedded) return;
      if (document.visibilityState === "hidden") {
        if (this.isPlaying || this._navigating) this.writeResumeState();
      } else {
        this._pageHiding = false;
      }
    });

    this._onAudio("loadedmetadata", () => {
      const dur = this.audio.duration;
      if (dur && !isNaN(dur)) {
        const durEl = document.getElementById("duration");
        if (durEl) durEl.textContent = this.formatTime(dur);
      }
      this.syncExtraProgress();
    });

    // CDN 加载失败时自动回退到站点本地音频
    this._onAudio("error", () => {
      const cur = this.audio.currentSrc || this.audio.src || "";
      if (cur.indexOf("cdn.jsdelivr.net") === -1) return;
      const track = this.playlist[this.currentIndex];
      if (!track || !track.src) return;
      this._cdnFailed = true;
      window.__blogCdnFailed = true;
      const wasPlaying = this.isPlaying;
      const savedTime = this.audio.currentTime || 0;
      const resume = () => {
        if (savedTime > 0.2) { try { this.audio.currentTime = savedTime; } catch (e) {} }
        if (wasPlaying) this.play();
      };
      this.audio.addEventListener("loadedmetadata", resume, { once: true });
      this.audio.src = track.src;
    });

    this._onAudio("play", () => {
      this.isPlaying = true;
      this._autoResumePending = false;
      this._navigating = false;
      this.hideResumeChip();
      this.updatePlayBtn();
      this.updateLyric(true);
      if (!this._pageHiding) this.saveResumeState(true);
    });
    this._onAudio("pause", () => {
      this.isPlaying = false;
      this.updatePlayBtn();
      this.updateLyric(true);
      if (this._navigating || this._pageHiding) {
        // 切换页面导致的暂停：保留精确的离开进度，供新页面无缝续播
        this.writeResumeState();
      } else if (!this._autoResuming) {
        this.saveResumeState(false);
      }
    });

    this._onAudio("ended", () => {
      if (this.playMode === "single") {
        this.audio.currentTime = 0;
        this.play();
        return;
      }
      this.next();
    });
  },

  formatTime(sec) {
    if (!sec || isNaN(sec)) return "0:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m + ":" + (s < 10 ? "0" + s : s);
  }
};


// 暴露到全局，供壳层内嵌页面复用外层音频
window.Player = Player;
