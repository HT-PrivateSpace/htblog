/* =========================================================
   跨页面续播预热
   在页面解析最早期创建音频，并使用媒体片段 #t= 直接定位到上次进度，
   立即起播，尽量压缩切换页面时的空白间隙
   ========================================================= */
(function () {
  try {
    if (window.self !== window.top) return;
    var raw = sessionStorage.getItem("blog_player_resume");
    if (!raw) return;
    var state = JSON.parse(raw);
    if (!state || !state.playing || !state.src) return;
    if (Date.now() - (state.updated || 0) > 30 * 60 * 1000) return;

    var audio = document.createElement("audio");
    audio.id = "audioPlayer";
    audio.preload = "auto";
    audio.setAttribute("playsinline", "");
    audio.style.display = "none";
    audio.dataset.boot = "1";
    var vol = parseInt(localStorage.getItem("blog_player_volume") || "60", 10);
    if (!isNaN(vol)) audio.volume = Math.max(0, Math.min(1, vol / 100));

    window.__blogBootAudio = audio;

    var savedTime = Number(state.time) || 0;
    var target = savedTime > 0.2 ? savedTime : 0;
    var localSrc = state.src;
    var host = location.hostname;
    var isLocal = host === "localhost" || host === "127.0.0.1" || host === "";
    var baseSrc = localSrc;
    if (!isLocal && !/^https?:\/\//i.test(localSrc)) {
      baseSrc = "https://cdn.jsdelivr.net/gh/HT-PrivateSpace/htblog@main/" + localSrc.replace(/^\/+/, "");
    }
    var src = baseSrc;
    if (target > 0) {
      src += (src.indexOf("#") === -1 ? "#" : "&") + "t=" + target.toFixed(2);
    }
    audio.src = src;

    // CDN 不可用时回退到本地音频
    audio.addEventListener("error", function () {
      if (!audio.src || audio.src.indexOf("cdn.jsdelivr.net") === -1) return;
      window.__blogCdnFailed = true;
      audio.dataset.boot = "0";
      var fallback = localSrc;
      if (target > 0) fallback += (fallback.indexOf("#") === -1 ? "#" : "&") + "t=" + target.toFixed(2);
      audio.src = fallback;
      try {
        var p = audio.play();
        if (p && typeof p.catch === "function") p.catch(function () {});
      } catch (e) {}
    });

    function requestPlay() {
      try {
        var p = audio.play();
        if (p && typeof p.catch === "function") p.catch(function () {});
      } catch (e) {}
    }

    var corrected = false;
    function ensurePosition() {
      if (corrected || target <= 0.2 || audio.readyState < 1) return;
      if (audio.currentTime < target - 2) {
        corrected = true;
        var dur = audio.duration;
        var pos = (dur && isFinite(dur) && dur > 0) ? Math.min(target, Math.max(0, dur - 0.3)) : target;
        try { audio.currentTime = pos; } catch (e) {}
      }
    }
    window.__bootDebug = { want: target, src: src, stateTime: state.time, stateUpdated: state.updated, metaTime: null, playingTime: null, playingEpoch: null, corrected: false };
    audio.addEventListener("loadedmetadata", () => {
      window.__bootDebug.metaTime = audio.currentTime;
      ensurePosition();
    });
    audio.addEventListener("playing", () => {
      if (window.__bootDebug.playingTime === null) {
        window.__bootDebug.playingTime = audio.currentTime;
        window.__bootDebug.playingEpoch = Date.now();
      }
      ensurePosition();
    }, { once: true });
    audio.addEventListener("seeked", () => {
      if (audio.currentTime > 0.5) window.__bootDebug.seekedTime = audio.currentTime;
    });

    // 立即请求播放（浏览器支持自动播放时，直接从 #t 指定位置出声，无额外 seek 空档）
    requestPlay();
  } catch (e) {}
})();
