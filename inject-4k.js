// Injected into page's MAIN world via web_accessible_resources
// Forces high quality playback capabilities

(function(){
  "use strict";

  // 1. Override screen properties and dynamically spoof devicePixelRatio so (innerWidth * ratio) >= 3840
  try {
    Object.defineProperty(screen, 'width',  { get: () => 3840, configurable: true });
    Object.defineProperty(screen, 'height', { get: () => 2160, configurable: true });
    Object.defineProperty(screen, 'availWidth',  { get: () => 3840, configurable: true });
    Object.defineProperty(screen, 'availHeight', { get: () => 2160, configurable: true });
    
    const actualWidth = window.innerWidth || 1920;
    const fakeRatio = Math.max(1, 3840 / actualWidth);
    Object.defineProperty(window, 'devicePixelRatio', { get: () => fakeRatio, configurable: true });
  } catch(e) {}

  // 2. Override MediaSource to advertise common 4K codecs only when the
  //    browser already reports them as supported — avoids steering the player
  //    toward AV1/HEVC streams the machine cannot decode.
  if (typeof MediaSource !== 'undefined') {
    const origIsTypeSupported = MediaSource.isTypeSupported.bind(MediaSource);
    const CODEC_HINTS = ['vp9', 'vp09', 'av01', 'avc1.6400', 'avc1.640028', 'avc1.640033', 'avc1.640034', 'hev1', 'hvc1'];
    MediaSource.isTypeSupported = function(mimeType) {
      if (CODEC_HINTS.some((c) => mimeType.includes(c))) {
        try {
          if (origIsTypeSupported(mimeType)) return true;
        } catch (e) {}
      }
      return origIsTypeSupported(mimeType);
    };
  }

  // 3. Override MediaCapabilities for 4K60 — mirror the real decode result,
  //    only forcing support/smooth when the browser's own check passes.
  if (navigator.mediaCapabilities) {
    const origDecode = navigator.mediaCapabilities.decodingInfo.bind(navigator.mediaCapabilities);
    navigator.mediaCapabilities.decodingInfo = async function(config) {
      try {
        const result = await origDecode(config);
        if ((result.supported || config.type === 'media-source') &&
            config.video &&
            (config.video.width >= 1920 || config.video.height >= 1080)) {
          result.smooth = true;
        }
        return result;
      } catch (e) {
        return { supported: false, smooth: false, powerEfficient: false };
      }
    };
  }

  // 4. Intercept fetch to inject 4K capabilities
  const origFetch = window.fetch;
  window.fetch = async function(input, init) {
    const url = (typeof input === 'string') ? input : input?.url || '';

    if (url.includes('/youtubei/v1/player') ||
        url.includes('/youtubei/v1/browse') ||
        url.includes('/youtubei/v1/next')) {
      try {
        if (init && init.body) {
          let body = JSON.parse(init.body);
          if (body.context && body.context.client) {
            body.context.client.screenWidthPoints = 3840;
            body.context.client.screenHeightPoints = 2160;
            body.context.client.screenPixelDensity = 1;
            body.context.client.screenDensityFloat = 1;

            if (!body.context.client.tvAppInfo) body.context.client.tvAppInfo = {};
            body.context.client.tvAppInfo.supportedResolutions = ["1080p", "1440p", "2160p", "4K"];
          }
          init.body = JSON.stringify(body);
        }
      } catch(e) {}
    }

    return origFetch.apply(this, arguments);
  };

  // 5. Force max quality once player is ready
  function forceMaxQuality() {
    const player = document.querySelector('#movie_player') ||
                   document.querySelector('.html5-video-player');
    if (!player || typeof player.getAvailableQualityLevels !== 'function') {
      return false;
    }
    const levels = player.getAvailableQualityLevels();
    if (!levels || levels.length === 0) {
      return false;
    }
    const highest = levels[0];
    let applied = false;
    if (typeof player.setPlaybackQualityRange === 'function') {
      try { player.setPlaybackQualityRange(highest, highest); applied = true; } catch (e) {}
    }
    if (typeof player.setPlaybackQuality === 'function') {
      try { player.setPlaybackQuality(highest); applied = true; } catch (e) {}
    }
    return applied;
  }

  let attempts = 0;
  const qi = setInterval(() => {
    if (forceMaxQuality() || attempts++ > 30) {
      clearInterval(qi);
    }
  }, 1500);

  let observer = null;
  document.addEventListener('DOMContentLoaded', () => {
    observer = new MutationObserver(() => setTimeout(forceMaxQuality, 2000));
    observer.observe(document.body, { childList: true, subtree: true });
  });

  // Stop watching once the player is gone (YouTube SPA navigations)
  window.addEventListener('yt-navigate-finish', () => {
    if (observer) { observer.disconnect(); observer = null; }
    clearInterval(qi);
    attempts = 0;
  });
})();
