import { useState, useEffect, useCallback } from 'react';
import { GameItem } from '../types/game';
import { shouldUseScramjetByDefault, getScramjetTargetUrl, getPlayableGameUrl } from '../services/gameService';
import { launchInScramjetFrame } from '../services/scramjetProxyService';
import { getSeasonalBrand } from '../utils/seasonalBrand';

const INITIAL_SEASONAL_BRAND = getSeasonalBrand();


export interface CloakPreset {
  id: string;
  name: string;
  title: string;
  favicon: string;
}

export const CLOAK_PRESETS: CloakPreset[] = [
  {
    id: 'default',
    name: INITIAL_SEASONAL_BRAND.name,
    title: INITIAL_SEASONAL_BRAND.name,
    favicon: INITIAL_SEASONAL_BRAND.favicon,
  },
  {
    id: 'google',
    name: 'Google',
    title: 'Google',
    favicon: 'https://favicon.vemetric.com/google.com',
  },
  {
    id: 'classroom',
    name: 'Google Classroom',
    title: 'Classes',
    favicon: 'https://ssl.gstatic.com/classroom/ic_product_classroom_48.png',
  },
  {
    id: 'drive',
    name: 'Google Drive',
    title: 'My Drive - Google Drive',
    favicon: 'https://ssl.gstatic.com/images/branding/product/2x/drive_2020q4_48dp.png',
  },
  {
    id: 'desmos',
    name: 'Desmos',
    title: 'Desmos | Graphing Calculator',
    favicon: 'https://www.google.com/s2/favicons?domain=desmos.com&sz=64',
  },
  {
    id: 'canvas',
    name: 'Canvas',
    title: 'Dashboard',
    favicon: 'https://www.google.com/s2/favicons?domain=canvas.instructure.com&sz=64',
  },
  {
    id: 'clever',
    name: 'Clever',
    title: 'Clever | Portal',
    favicon: 'https://favicone.com/clever.com',
  },
];

const CLOAK_STORAGE_KEY = 'melted_cloak_preset';
const PANIC_KEY_STORAGE = 'melted_panic_key';
const PANIC_URL_STORAGE = 'melted_panic_url';

function resolveFullUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  try {
    return new URL(url, window.location.href).href;
  } catch {
    return url;
  }
}

function getFaviconMimeType(url: string): string {
  if (url.startsWith('data:')) {
    const m = url.match(/^data:([^;]+);/i);
    if (m && m[1]) return m[1];
  }
  const cleanUrl = url.split('?')[0].split('#')[0].toLowerCase();
  if (cleanUrl.endsWith('.svg')) return 'image/svg+xml';
  if (cleanUrl.endsWith('.png')) return 'image/png';
  if (cleanUrl.endsWith('.ico')) return 'image/x-icon';
  if (cleanUrl.endsWith('.webp')) return 'image/webp';
  return '';
}

function setLinkElementIcon(link: HTMLLinkElement, href: string, explicitMime?: string) {
  const mime = explicitMime || getFaviconMimeType(href);
  if (mime) {
    link.type = mime;
  } else {
    link.removeAttribute('type');
  }
  link.href = href;
}

function updateDocumentFavicon(faviconUrl: string, presetId?: string) {
  if (typeof document === 'undefined' || !faviconUrl) return;

  // Apply cache-buster for HTTP/HTTPS/relative URLs to force browser re-fetching
  let targetHref = faviconUrl;
  if (!faviconUrl.startsWith('data:') && !faviconUrl.startsWith('blob:')) {
    const sep = faviconUrl.includes('?') ? '&' : '?';
    targetHref = `${faviconUrl}${sep}_t=${Date.now()}`;
  }

  // Remove old icon links cleanly
  document.querySelectorAll("link[rel*='icon']").forEach((el) => {
    el.parentNode?.removeChild(el);
  });

  // Create fresh standard <link rel="icon">
  const link = document.createElement('link');
  link.id = 'dynamic-favicon';
  link.rel = 'icon';
  setLinkElementIcon(link, targetHref);
  document.head.appendChild(link);

  // Create shortcut icon for legacy/Chromium compatibility
  const shortcut = document.createElement('link');
  shortcut.id = 'dynamic-shortcut-icon';
  shortcut.rel = 'shortcut icon';
  setLinkElementIcon(shortcut, targetHref);
  document.head.appendChild(shortcut);

  // Convert remote or local icons into Data URIs to bypass browser HTTP caching
  // and guarantee instant cross-origin & Cloudflare compatibility
  const fetchUrl = resolveFullUrl(faviconUrl);
  const tryFetchToDataUrl = (urlToFetch: string) =>
    fetch(urlToFetch, { mode: 'cors' })
      .then(async (res) => {
        if (!res.ok) throw new Error('Favicon fetch failed');
        const blob = await res.blob();
        if (blob.type.includes('svg')) {
          const text = await blob.text();
          if (text.includes('icon-tabler-world-question')) {
            throw new Error('Placeholder globe SVG');
          }
        }
        return blob;
      })
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = reader.result as string;
              if (res) resolve(res);
              else reject(new Error('Empty data URL'));
            };
            reader.onerror = () => reject(new Error('FileReader error'));
            reader.readAsDataURL(blob);
          })
      );

  if (fetchUrl.startsWith('http://') || fetchUrl.startsWith('https://')) {
    tryFetchToDataUrl(fetchUrl)
      .catch(() => {
        // Retry through Cloudflare same-origin image proxy if direct CORS fails
        if (!faviconUrl.startsWith('/')) {
          return tryFetchToDataUrl(`/api/proxy-image?url=${encodeURIComponent(faviconUrl)}`);
        }
        throw new Error('Local fetch failed');
      })
      .catch(() => {
        // Final fallback to bundled local SVG if available
        if (presetId && presetId !== 'custom') {
          return tryFetchToDataUrl(resolveFullUrl(`/assets/cloaks/${presetId}.svg`));
        }
        return null;
      })
      .then((dataUrl) => {
        if (dataUrl && link.isConnected) {
          setLinkElementIcon(link, dataUrl);
          setLinkElementIcon(shortcut, dataUrl);
          notifyParentMetadata(document.title, dataUrl);
        }
      })
      .catch(() => {
        // Keep targetHref fallback
      });
  }

  // Force Chrome/Chromium tab repaint by touching title
  try {
    const currentTitle = document.title;
    document.title = currentTitle + ' ';
    document.title = currentTitle;
  } catch {}
}

function persistCloakState(preset: string, customTitle?: string, customFavicon?: string) {
  try {
    localStorage.setItem(CLOAK_STORAGE_KEY, preset);
    if (customTitle !== undefined) localStorage.setItem('melted_cloak_custom_title', customTitle);
    if (customFavicon !== undefined) localStorage.setItem('melted_cloak_custom_favicon', customFavicon);
  } catch {}
  try {
    const t = customTitle !== undefined ? customTitle : (localStorage.getItem('melted_cloak_custom_title') || '');
    const f = customFavicon !== undefined ? customFavicon : (localStorage.getItem('melted_cloak_custom_favicon') || '');
    window.name = JSON.stringify({
      cloakPreset: preset,
      customTitle: t,
      customFavicon: f,
    });
  } catch {}
}

function getStoredCloakState() {
  let preset = 'default';
  let customTitle = '';
  let customFavicon = '';
  try {
    preset = localStorage.getItem(CLOAK_STORAGE_KEY) || 'default';
    customTitle = localStorage.getItem('melted_cloak_custom_title') || '';
    customFavicon = localStorage.getItem('melted_cloak_custom_favicon') || '';
  } catch {
    try {
      if (window.name) {
        const parsed = JSON.parse(window.name);
        if (parsed?.cloakPreset) preset = parsed.cloakPreset;
        if (parsed?.customTitle) customTitle = parsed.customTitle;
        if (parsed?.customFavicon) customFavicon = parsed.customFavicon;
      }
    } catch {}
  }
  return { preset, customTitle, customFavicon };
}

let lastNotifiedTitle = '';
let lastNotifiedFavicon = '';

function notifyParentMetadata(title: string, favicon: string) {
  if (typeof window === 'undefined' || window.self === window.top) return;
  try {
    const fullFavicon = resolveFullUrl(favicon);
    if (title === lastNotifiedTitle && fullFavicon === lastNotifiedFavicon) return;
    lastNotifiedTitle = title;
    lastNotifiedFavicon = fullFavicon;
    window.parent.postMessage(
      {
        type: 'TAB_METADATA_UPDATE',
        title: title || document.title,
        favicon: fullFavicon,
      },
      '*'
    );
  } catch (err) {
    console.debug('Failed to send metadata to parent frame:', err);
  }
}

export function useCloak() {
  const [activePreset, setActivePreset] = useState<string>(() => {
    return getStoredCloakState().preset;
  });

  const [panicKey, setPanicKey] = useState<string>(() => {
    return localStorage.getItem(PANIC_KEY_STORAGE) || ']';
  });

  const [panicUrl, setPanicUrl] = useState<string>(() => {
    return localStorage.getItem(PANIC_URL_STORAGE) || 'https://classroom.google.com';
  });

  // Apply tab cloak to document and notify parent frame
  const applyPreset = useCallback((presetId: string) => {
    const preset = CLOAK_PRESETS.find((p) => p.id === presetId) || CLOAK_PRESETS[0];
    document.title = preset.title;
    updateDocumentFavicon(preset.favicon, preset.id);

    setActivePreset(presetId);
    persistCloakState(presetId);

    notifyParentMetadata(preset.title, preset.favicon);
  }, []);

  // Custom apply title & favicon
  const applyCustomCloak = useCallback((title: string, favicon: string) => {
    if (title) document.title = title;
    if (favicon) updateDocumentFavicon(favicon, 'custom');
    setActivePreset('custom');
    persistCloakState('custom', title, favicon);

    const iconEl = document.querySelector("link[rel*='icon']") as HTMLLinkElement | null;
    notifyParentMetadata(title || document.title, favicon || (iconEl ? iconEl.href : ''));
  }, []);

  // Update panic key
  const updatePanicKey = useCallback((newKey: string) => {
    setPanicKey(newKey);
    localStorage.setItem(PANIC_KEY_STORAGE, newKey);
  }, []);

  // Update panic URL
  const updatePanicUrl = useCallback((newUrl: string) => {
    setPanicUrl(newUrl);
    localStorage.setItem(PANIC_URL_STORAGE, newUrl);
  }, []);

  // Panic trigger handler
  const triggerPanic = useCallback(() => {
    window.location.replace(panicUrl);
  }, [panicUrl]);

  // Global key listener for panic button and postMessage cross-origin metadata sync
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.key === panicKey) {
        e.preventDefault();
        triggerPanic();
      }
    };

    const handleMessage = (event: MessageEvent) => {
      try {
        if (!event.data) return;

        // Parent requests metadata update
        if (event.data.type === 'REQUEST_TAB_METADATA') {
          const currentPreset = CLOAK_PRESETS.find((p) => p.id === activePreset) || CLOAK_PRESETS[0];
          const iconEl = document.querySelector("link[rel*='icon']") as HTMLLinkElement | null;
          const currentFavicon = iconEl ? iconEl.href : currentPreset.favicon;
          notifyParentMetadata(document.title, currentFavicon);
          return;
        }

        // Child receives metadata from nested frame
        if (event.data.type === 'TAB_METADATA_UPDATE') {
          const { title, favicon } = event.data;
          if (activePreset !== 'default') {
            if (title && document.title !== title) {
              document.title = title;
            }
            if (favicon) {
              updateDocumentFavicon(favicon);
            }
          }
          // Propagate upward if embedded
          notifyParentMetadata(title || document.title, favicon);
        }
      } catch {}
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('message', handleMessage);
    };
  }, [panicKey, triggerPanic, activePreset]);

  // Restore saved preset on mount and notify parent
  useEffect(() => {
    const state = getStoredCloakState();
    if (state.preset === 'custom') {
      if (state.customTitle) document.title = state.customTitle;
      if (state.customFavicon) updateDocumentFavicon(state.customFavicon, 'custom');
      notifyParentMetadata(state.customTitle || document.title, state.customFavicon);
    } else {
      const preset = CLOAK_PRESETS.find((p) => p.id === state.preset) || CLOAK_PRESETS[0];
      document.title = preset.title;
      updateDocumentFavicon(preset.favicon, preset.id);
      notifyParentMetadata(preset.title, preset.favicon);
    }
  }, []);

  return {
    activePreset,
    applyPreset,
    applyCustomCloak,
    panicKey,
    updatePanicKey,
    panicUrl,
    updatePanicUrl,
    triggerPanic,
    presets: CLOAK_PRESETS,
  };
}

const META_INJECTION_SCRIPT = `
  (function () {
    if (window.self === window.top) return;

    function getFaviconHref() {
      const iconEl =
        document.querySelector('link[rel="icon"]') ||
        document.querySelector('link[rel="shortcut icon"]') ||
        document.querySelector('link[rel*="icon"]');
      return iconEl ? iconEl.href : '';
    }

    function sendTabMetadata() {
      window.parent.postMessage(
        {
          type: 'TAB_METADATA_UPDATE',
          title: document.title,
          favicon: getFaviconHref()
        },
        '*'
      );
    }

    window.addEventListener('DOMContentLoaded', sendTabMetadata);
    window.addEventListener('load', sendTabMetadata);

    const observer = new MutationObserver(sendTabMetadata);
    function observeHead() {
      if (document.head) {
        observer.observe(document.head, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['href', 'rel'],
          characterData: true
        });
        sendTabMetadata();
      } else {
        requestAnimationFrame(observeHead);
      }
    }

    observeHead();
  })();
`;

export function launchAboutBlank(gameUrl: string, gameTitle: string) {
  try {
    const win = window.open('about:blank', '_blank');
    if (!win) {
      window.open(gameUrl, '_blank');
      return;
    }

    win.document.title = gameTitle || 'Classes';
    
    // Desktop Spoofing Script for School Chromebooks
    const script = win.document.createElement('script');
    script.textContent = `(function(){try{var u='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';Object.defineProperty(navigator,'userAgent',{get:function(){return u},configurable:true});Object.defineProperty(navigator,'platform',{get:function(){return'Win32'},configurable:true});Object.defineProperty(navigator,'vendor',{get:function(){return'Google Inc.'},configurable:true});if(navigator.userAgentData){Object.defineProperty(navigator,'userAgentData',{get:function(){return{brands:[{brand:'Chromium',version:'124'},{brand:'Google Chrome',version:'124'}],mobile:false,platform:'Windows',getHighEntropyValues:function(){return Promise.resolve({architecture:'x86',bitness:'64',mobile:false,platform:'Windows'})}}},configurable:true})}}catch(e){}})();`;
    win.document.head.appendChild(script);

    // Inject cross-origin postMessage metadata sync script
    const metaScript = win.document.createElement('script');
    metaScript.textContent = META_INJECTION_SCRIPT;
    win.document.head.appendChild(metaScript);

    // Set favicon to Google Classroom icon for extra stealth
    const link = win.document.createElement('link');
    link.rel = 'icon';
    link.href = 'https://ssl.gstatic.com/classroom/favicon.png';
    win.document.head.appendChild(link);

    const resolvedUrl = (() => {
      try {
        return new URL(gameUrl, window.location.href).href;
      } catch {
        return gameUrl;
      }
    })();

    const iframe = win.document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.top = '0';
    iframe.style.left = '0';
    iframe.style.width = '100vw';
    iframe.style.height = '100vh';
    iframe.style.border = 'none';
    iframe.allowFullscreen = true;
    iframe.setAttribute('allow', 'fullscreen; autoplay; gamepad; microphone; clipboard-read; clipboard-write');
    iframe.src = resolvedUrl;

    win.document.body.style.margin = '0';
    win.document.body.style.padding = '0';
    win.document.body.style.overflow = 'hidden';
    win.document.body.style.backgroundColor = '#000';
    win.document.body.appendChild(iframe);
  } catch (err) {
    console.error('About blank launch error:', err);
    window.open(gameUrl, '_blank');
  }
}

export async function launchGameInNewTab(game: GameItem) {
  const gameTitle = game.name || 'Game';
  const useScramjet = shouldUseScramjetByDefault(game);
  const targetUrl = useScramjet ? getScramjetTargetUrl(game) : getPlayableGameUrl(game);

  try {
    const win = window.open('about:blank', '_blank');
    if (!win) {
      window.open(targetUrl, '_blank');
      return;
    }

    win.document.title = `${gameTitle} — Google Classroom`;
    
    const script = win.document.createElement('script');
    script.textContent = `(function(){try{var u='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';Object.defineProperty(navigator,'userAgent',{get:function(){return u},configurable:true});Object.defineProperty(navigator,'platform',{get:function(){return'Win32'},configurable:true});Object.defineProperty(navigator,'vendor',{get:function(){return'Google Inc.'},configurable:true});}catch(e){}})();`;
    win.document.head.appendChild(script);

    const metaScript = win.document.createElement('script');
    metaScript.textContent = META_INJECTION_SCRIPT;
    win.document.head.appendChild(metaScript);

    const link = win.document.createElement('link');
    link.rel = 'icon';
    link.href = 'https://ssl.gstatic.com/classroom/favicon.png';
    win.document.head.appendChild(link);

    const iframe = win.document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.top = '0';
    iframe.style.left = '0';
    iframe.style.width = '100vw';
    iframe.style.height = '100vh';
    iframe.style.border = 'none';
    iframe.allowFullscreen = true;
    iframe.setAttribute('allow', 'fullscreen; autoplay; gamepad; microphone; clipboard-read; clipboard-write; focus-without-user-activation; pointer-lock');

    win.document.body.style.margin = '0';
    win.document.body.style.padding = '0';
    win.document.body.style.overflow = 'hidden';
    win.document.body.style.backgroundColor = '#000';
    win.document.body.appendChild(iframe);

    if (useScramjet && targetUrl) {
      try {
        await launchInScramjetFrame(iframe, targetUrl);
      } catch (error) {
        console.warn('[Cloak] Scramjet unavailable; opening the original game URL:', error);
        iframe.src = targetUrl;
      }
    } else {
      iframe.src = targetUrl;
    }

  } catch (err) {
    console.error('Failed to launch game in new tab:', err);
    window.open(targetUrl, '_blank');
  }
}
