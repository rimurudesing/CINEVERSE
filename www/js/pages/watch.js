/* ═══ cineverse/js/pages/watch.js ═══ */

import { api } from '../api.js';
import { getSupabase, isSupabaseConfigured } from '../supabase.js';
import { getCurrentUser, addXP } from '../auth.js';
import { 
  initPageTransition,
  buildTMDBImageURL, 
  formatYear, 
  formatRating, 
  navigateTo, 
  showToast 
} from '../utils.js';
import { initCustomCursor } from '../cursor.js';
import '../components/navbar.js';

import { addToHistory } from '../history.js';
import { getGlobalSettings } from '../settings.js';
import { detectAdBlock, showAdBlockModal } from '../adblock-detector.js';

// ── Detección de plataforma nativa (APK Capacitor) ──────────────────────────
const IS_NATIVE = typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.();

// ── Bloqueo estricto de popups, publicidad y redirecciones ───────────────────
if (typeof window !== 'undefined') {
  if (!window.__openProtected) {
    window.__openProtected = true;
    const _origOpen = window.open;
    try {
      window.open = function(url, target, features) {
        if (url && (url.includes('paypal.me') || url.includes('github.com') || url.includes('wvc-x-callback') || url.includes('intent://') || url.includes('ko-fi.com'))) {
          return _origOpen ? _origOpen.call(window, url, target, features) : null;
        }
        console.warn('[CineVerse Shield] Popup o anuncio bloqueado:', url);
        return null;
      };
    } catch (_) {}
  }

  // Prevenir que anuncios en el reproductor secuestren o redirijan la ventana
  let isInternalNavigation = false;
  document.addEventListener('click', (e) => {
    // Bloquear links externos que no sean permitidos
    const a = e.target && e.target.closest ? e.target.closest('a') : null;
    if (a && a.href) {
      try {
        const url = new URL(a.href, window.location.href);
        const isInternal = url.origin === window.location.origin || 
                           a.getAttribute('href')?.startsWith('#') || 
                           a.getAttribute('href')?.startsWith('javascript:');
        const isAllowed = url.hostname.includes('paypal.me') || 
                          url.hostname.includes('github.com') ||
                          url.protocol === 'intent:' || 
                          url.protocol.includes('wvc-x-callback');
        if (isInternal || isAllowed) {
          isInternalNavigation = true;
          setTimeout(() => { isInternalNavigation = false; }, 1500);
        } else {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          console.warn('[CineVerse Shield] Redirección/enlace no autorizado bloqueado:', url.href);
          return false;
        }
      } catch (err) {}
    }
  }, true);

  // Prevenir que anuncios en segundo plano roben foco
  window.addEventListener('blur', () => {
    if (!isInternalNavigation) {
      setTimeout(() => {
        window.focus();
      }, 50);
    }
  });
}

// 🎬🎬 Generadores de URL para los 4 Servidores de Alta Disponibilidad 🎬🎬🎬🎬🎬🎬🎬🎬🎬
// Servidor 1: VidLink (Principal Ultra HD / Anime / Multi-subtítulos en Español)
function getServer1URL(mediaType, tmdbId, season, episode) {
  const id = String(tmdbId || '');
  const se = season ? String(season) : '1';
  const ep = episode ? String(episode) : '1';
  if (mediaType === 'movie') {
    return 'https://vidlink.pro/movie/' + id + '?primaryColor=e50914&secondaryColor=ffffff&autoplay=true&title=true&poster=true&nextbutton=true';
  } else {
    return 'https://vidlink.pro/tv/' + id + '/' + se + '/' + ep + '?primaryColor=e50914&secondaryColor=ffffff&autoplay=true&title=true&poster=true&nextbutton=true';
  }
}

// Servidor 2: Multiembed (Audio Español Latino, Castellano y Multi-subtítulos)
function getServer2URL(mediaType, tmdbId, season, episode) {
  const id = String(tmdbId || '');
  const se = season ? String(season) : '1';
  const ep = episode ? String(episode) : '1';
  if (mediaType === 'movie') {
    return 'https://multiembed.mov/?video_id=' + id + '&tmdb=1';
  } else {
    return 'https://multiembed.mov/?video_id=' + id + '&tmdb=1&s=' + se + '&e=' + ep;
  }
}

// Servidor 3: 2Embed (Multi-Servidor / Anime / Películas y Series)
function getServer3URL(mediaType, tmdbId, season, episode) {
  const id = String(tmdbId || '');
  const se = season ? String(season) : '1';
  const ep = episode ? String(episode) : '1';
  if (mediaType === 'movie') {
    return 'https://www.2embed.cc/embed/' + id;
  } else {
    return 'https://www.2embed.cc/embedtv/' + id + '&s=' + se + '&e=' + ep;
  }
}

// Servidor 4: Vidsrc.pm (Alta Velocidad / Multi-idioma / Anime sin popups)
function getServer4URL(mediaType, tmdbId, season, episode) {
  const id = String(tmdbId || '');
  const se = season ? String(season) : '1';
  const ep = episode ? String(episode) : '1';
  if (mediaType === 'movie') {
    return 'https://vidsrc.pm/embed/movie/' + id;
  } else {
    return 'https://vidsrc.pm/embed/tv/' + id + '/' + se + '/' + ep;
  }
}

// Servidor 5: Vimeus (Oficial Premium / Audio Español Latino y Castellano / Multi-sub)
const VIMEUS_VIEW_KEY = 'DEQSS8_TuPL9sinlFbSMcj4rITXFTOAnoFGFbdbAHro';
function getServer5URL(mediaType, tmdbId, season, episode, isAnime) {
  const id = String(tmdbId || '');
  const se = season ? String(season) : '1';
  const ep = episode ? String(episode) : '1';
  const vParams = `view_key=${VIMEUS_VIEW_KEY}&theme=red&loader=v3&font=v3&overlay=v5&selector=v3&playUI=v3&epanel=v3&splash=v3&autoplay=1`;
  if (isAnime) {
    return `https://vimeus.net/e/anime?tmdb=${id}&se=${se}&ep=${ep}&${vParams}`;
  }
  if (mediaType === 'movie') {
    return `https://vimeus.net/e/movie?tmdb=${id}&${vParams}`;
  } else {
    return `https://vimeus.net/e/serie?tmdb=${id}&se=${se}&ep=${ep}&${vParams}`;
  }
}

// Aliases de retrocompatibilidad
function getVidlinkURL(m, id, s, e) { return getServer1URL(m, id, s, e); }
function getMultiembedURL(m, id, s, e) { return getServer2URL(m, id, s, e); }
function getVideasyURL(m, id, s, e) { return getServer3URL(m, id, s, e); }
function getVimeusURL(m, id, s, e, a) { return getServer5URL(m, id, s, e, a); }

class WatchPageController {
  constructor() {
    this.mediaId    = null;
    this.mediaType  = 'movie';
    this.mediaDetails = null;
    this.currentUser  = null;
    this.season  = null;
    this.episode = null;
    this.currentServer = 'vidlink';
    this.isAnimeMode = false;
    this.smartlinkUrl = null;
  }

  async init() {

    // Preconnect a servidores de video para máxima velocidad de carga
    ['https://vidlink.pro', 'https://multiembed.mov', 'https://www.2embed.cc', 'https://vidsrc.pm', 'https://vimeus.net'].forEach(url => {
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = url;
      link.crossOrigin = 'anonymous';
      document.head.appendChild(link);
    });

    initPageTransition();
    initCustomCursor();

    const params = new URLSearchParams(window.location.search);
    const rawId = parseInt(params.get('id'), 10);
    this.mediaId = (!isNaN(rawId) && rawId > 0) ? rawId : null;

    const rawType = (params.get('type') || 'movie').toLowerCase().trim();
    this.mediaType = (rawType === 'tv') ? 'tv' : 'movie';

    const rawSeason = parseInt(params.get('season'), 10);
    this.season = (!isNaN(rawSeason) && rawSeason > 0) ? rawSeason : null;

    const rawEpisode = parseInt(params.get('episode'), 10);
    this.episode = (!isNaN(rawEpisode) && rawEpisode > 0) ? rawEpisode : null;
    this.isAnimeMode = params.get('server') === 'anime';

    if (!this.mediaId) {
      console.warn('[CineVerse Security] ID de contenido inválido o ausente.');
      navigateTo('index.html');
      return;
    }

    // Default to season 1, episode 1 if playing a show and not specified
    if (this.mediaType === 'tv') {
      if (!this.season) this.season = 1;
      if (!this.episode) this.episode = 1;
    }

    // Selección inmediata de servidor predeterminado (en TV priorizamos server1 VidLink por velocidad y compatibilidad)
    const explicitServer = params.get('server');
    const isTV = document.documentElement.classList.contains('tv-mode');
    const savedServer = localStorage.getItem('cineverse_player_server') || 'server1';
    if (explicitServer) {
      this.currentServer = explicitServer;
    } else if (['server1', 'server2', 'server3', 'server4', 'server5'].includes(savedServer)) {
      this.currentServer = savedServer;
    } else {
      this.currentServer = 'server1';
    }
    this.isAnime = this.isAnimeMode || (params.get('server') === 'anime');

    // Arranque INSTANTÁNEO del reproductor sin esperar a auth/settings/TMDB
    this.renderPlayer();

    // Cargar usuario, ajustes y detalles TMDB en paralelo en segundo plano
    Promise.all([
      getCurrentUser().catch(() => null),
      getGlobalSettings().catch(() => null),
      (this.mediaType === 'movie'
        ? api.getMovieDetails(this.mediaId)
        : api.getTVDetails(this.mediaId)
      ).catch(() => null)
    ]).then(([user, settings, details]) => {
      this.currentUser = user;
      if (settings?.smartlink_url) {
        this.smartlinkUrl = settings.smartlink_url;
      }
      if (!details) return;

      this.mediaDetails = details;
      const isAnimeGenre = details.genres?.some(g => g.id === 16);
      const isJapaneseOrigin = details.original_language === 'ja' ||
                               (Array.isArray(details.origin_country) && details.origin_country.includes('JP'));
      this.isAnime = this.isAnimeMode || (isAnimeGenre && isJapaneseOrigin) || (params.get('server') === 'anime');

      const title = details.title || details.name;
      if (title) document.title = `${title} — CineVerse`;

      this.renderMeta();
      if (!isTV) {
        this.renderSidebar();
      }

      // Inyectar selector de episodios si es serie sin recargar el iframe
      if (this.mediaType === 'tv' && !document.getElementById('episode-bar-root')) {
        const epHtml = this.buildEpisodeBar();
        if (epHtml) {
          const castBar = document.getElementById('wvc-cast-bar');
          if (castBar) {
            castBar.insertAdjacentHTML('afterend', epHtml);
            this.bindEpisodeBarEvents();
          }
        }
      }

      this.saveToWatchHistory();
    }).catch(err => {
      console.error('Error en WatchPageController:', err);
    });
  }

  // ── Reproductor Multi-Servidor ───────────────────────────────────────────
  async renderPlayer() {
    const playerRoot = document.getElementById('player-area-root');
    if (!playerRoot) return;
    this.renderActualPlayer(playerRoot);
  }

  getServerURL(serverKey) {
    const s = serverKey || this.currentServer || 'server1';
    // Servidor 2: Multiembed (audio español latino/castellano)
    if (s === 'server2' || s === 'multiembed' || s === 'smashy') {
      return getServer2URL(this.mediaType, this.mediaId, this.season, this.episode);
    }
    // Servidor 3: 2Embed (multi-servidor / anime)
    if (s === 'server3' || s === 'autoembed' || s === '2embed' || s === 'espanol' || s === 'videasy') {
      return getServer3URL(this.mediaType, this.mediaId, this.season, this.episode);
    }
    // Servidor 4: Vidsrc.pm (alta velocidad sin popups)
    if (s === 'server4' || s === 'vidsrc' || s === 'vidsrcpm') {
      return getServer4URL(this.mediaType, this.mediaId, this.season, this.episode);
    }
    // Servidor 5: Vimeus (audio español / HD / oficial)
    if (s === 'server5' || s === 'vimeus') {
      return getServer5URL(this.mediaType, this.mediaId, this.season, this.episode, this.isAnime);
    }
    // Predeterminado: Servidor 1 (VidLink)
    return getServer1URL(this.mediaType, this.mediaId, this.season, this.episode);
  }

  buildServersBar() {
    const s = this.currentServer;
    const isTV = document.documentElement.classList.contains('tv-mode');
    const isS1 = s === 'server1' || s === 'vidlink' || !s;
    const isS2 = s === 'server2' || s === 'multiembed' || s === 'smashy';
    const isS3 = s === 'server3' || s === 'autoembed' || s === '2embed' || s === 'espanol' || s === 'videasy';
    const isS4 = s === 'server4' || s === 'vidsrc' || s === 'vidsrcpm';
    const isS5 = s === 'server5' || s === 'vimeus';

    // En TV: layout de 2 filas — servidores arriba (fila 1), acciones abajo (fila 2)
    // para que todo quepa sin cortar botones
    if (isTV) {
      return `
        <div class="player-servers-header" id="player-servers-header" style="flex-direction:column;gap:0.3rem;padding:0.3rem 0.5rem;">
          <!-- Fila 1: Servidores -->
          <div class="player-servers-list" style="width:100%;justify-content:flex-start;">
            <button class="server-tab ${isS1 ? 'active' : ''}" data-server="server1" title="VidLink HD">
              <span class="server-tab__icon">⚡</span><span class="server-tab__name">S1</span>
            </button>
            <button class="server-tab ${isS2 ? 'active' : ''}" data-server="server2" title="Multiembed ESP">
              <span class="server-tab__icon">🌍</span><span class="server-tab__name">S2</span>
            </button>
            <button class="server-tab ${isS3 ? 'active' : ''}" data-server="server3" title="2Embed Anime">
              <span class="server-tab__icon">🎌</span><span class="server-tab__name">S3</span>
            </button>
            <button class="server-tab ${isS4 ? 'active' : ''}" data-server="server4" title="Vidsrc.pm">
              <span class="server-tab__icon">🛡️</span><span class="server-tab__name">S4</span>
            </button>
            <button class="server-tab ${isS5 ? 'active' : ''}" data-server="server5" title="Servidor 5">
              <span class="server-tab__icon">🎬</span><span class="server-tab__name">S5</span>
            </button>
            <span style="flex:1;"></span>
            <!-- Indicador de estado del servidor activo -->
            <span id="tv-server-status" style="font-size:0.65rem;color:#aaa;padding:0 0.3rem;align-self:center;"></span>
          </div>
          <!-- Fila 2: Acciones -->
          <div class="player-quick-actions" style="width:100%;display:flex;gap:0.3rem;align-items:center;justify-content:space-between;">
            <button class="server-tab" id="player-play-tap-btn" style="background:#e50914;border-color:#e50914;color:#fff;font-weight:700;flex:1;">
              <span class="server-tab__icon">▶</span><span class="server-tab__name">Play / Pausar</span>
            </button>
            <button class="server-tab" id="player-cursor-tv-btn" style="flex:1;">
              <span class="server-tab__icon">🖱️</span><span class="server-tab__name">Puntero TV</span>
            </button>
            <button class="server-tab" id="player-next-server-btn" style="flex:1;">
              <span class="server-tab__icon">🔄</span><span class="server-tab__name">Cambiar</span>
            </button>
            <button class="server-tab" id="player-fullscreen-btn" style="background:rgba(229,9,20,0.25);border-color:rgba(229,9,20,0.6);color:#fff;flex:1;">
              <span class="server-tab__icon">⛶</span><span class="server-tab__name">Pantalla Completa</span>
            </button>
          </div>
        </div>
      `;
    }

    // Desktop/móvil: layout original de 1 fila
    return `
      <div class="player-servers-header" id="player-servers-header">
        <div class="player-servers-list">
          <span class="servers-label">Servidor:</span>
          <button class="server-tab ${isS1 ? 'active' : ''}" data-server="server1" title="VidLink HD — Multi-sub">
            <span class="server-tab__icon">⚡</span>
            <span class="server-tab__name">Servidor 1</span>
            <span class="server-tab__badge">HD</span>
          </button>
          <button class="server-tab ${isS2 ? 'active' : ''}" data-server="server2" title="Multiembed — Audio Español/Latino">
            <span class="server-tab__icon">🌍</span>
            <span class="server-tab__name">Servidor 2</span>
            <span class="server-tab__badge server-tab__badge--es">ESP</span>
          </button>
          <button class="server-tab ${isS3 ? 'active' : ''}" data-server="server3" title="2Embed — Multi-servidor / Anime">
            <span class="server-tab__icon">🎌</span>
            <span class="server-tab__name">Servidor 3</span>
            <span class="server-tab__badge">Anime</span>
          </button>
          <button class="server-tab ${isS4 ? 'active' : ''}" data-server="server4" title="Vidsrc.pm — Sin popups / Rápido">
            <span class="server-tab__icon">🛡️</span>
            <span class="server-tab__name">Servidor 4</span>
            <span class="server-tab__badge">Fast</span>
          </button>
          <button class="server-tab ${isS5 ? 'active' : ''}" data-server="server5" title="Servidor 5">
            <span class="server-tab__icon">🎬</span>
            <span class="server-tab__name">Servidor 5</span>
          </button>
        </div>
        <div class="player-quick-actions" style="display:flex;gap:0.5rem;align-items:center;margin-left:auto;flex-wrap:wrap;">
          <button class="server-tab" id="player-play-tap-btn" title="Iniciar / Pausar reproducción en el centro del video (Especial TV)" style="background:#e50914;border-color:#e50914;color:#fff;font-weight:700;">
            <span class="server-tab__icon">▶</span>
            <span class="server-tab__name">Play / Pausar</span>
          </button>
          <button class="server-tab" id="player-cursor-tv-btn" title="Activar puntero virtual con las flechas del control remoto">
            <span class="server-tab__icon">🖱️</span>
            <span class="server-tab__name">Puntero TV</span>
          </button>
          <button class="server-tab" id="player-next-server-btn" title="Cambiar al siguiente servidor si no carga">
            <span class="server-tab__icon">🔄</span>
            <span class="server-tab__name">Cambiar</span>
          </button>
          <button class="server-tab" id="player-fullscreen-btn" title="Pantalla Completa / Modo Cine" style="background:rgba(229,9,20,0.18);border-color:rgba(229,9,20,0.45);color:#fff;">
            <span class="server-tab__icon">⛶</span>
            <span class="server-tab__name">Pantalla Completa</span>
          </button>
        </div>
      </div>
    `;
  }

  bindServerTabs() {
    const tabs = document.querySelectorAll('.server-tab[data-server]');
    const iframe = document.getElementById('vimeus-iframe');
    const switchServer = (serverKey) => {
      if (!serverKey || serverKey === this.currentServer) return;
      if (window.__cvAutoSwitchTimer) {
        clearTimeout(window.__cvAutoSwitchTimer);
        window.__cvAutoSwitchTimer = null;
      }
      const targetTab = document.querySelector(`.server-tab[data-server="${serverKey}"]`);
      tabs.forEach(t => t.classList.remove('active'));
      if (targetTab) targetTab.classList.add('active');
      this.currentServer = serverKey;
      localStorage.setItem('cineverse_player_server', serverKey);

      const newUrl = this.getServerURL(serverKey);
      if (iframe) {
        iframe._cvLoaded = false;
        const statusEl = document.getElementById('tv-server-status');
        const serverLabels = {
          server1: 'VidLink HD',
          server2: 'Multiembed (Español)',
          server3: '2Embed (Anime)',
          server4: 'Vidsrc.pm',
          server5: 'Servidor 5'
        };
        if (statusEl) statusEl.textContent = `Cargando ${serverLabels[serverKey] || serverKey}...`;
        showToast(`⚡ Cambiando a ${serverLabels[serverKey] || 'Servidor'}...`, 'info');
        iframe.src = newUrl;
      }
    };

    tabs.forEach(tab => {
      tab.addEventListener('click', (e) => {
        e.stopPropagation();
        switchServer(tab.dataset.server);
      });
    });

    const nextServerBtn = document.getElementById('player-next-server-btn');
    if (nextServerBtn) {
      nextServerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const order = ['server1', 'server2', 'server3', 'server4', 'server5'];
        const idx = order.indexOf(this.currentServer);
        const nextKey = order[(idx + 1) % order.length];
        switchServer(nextKey);
      });
    }

    const playTapBtn = document.getElementById('player-play-tap-btn');
    if (playTapBtn) {
      playTapBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        // Si el puntero TV está activo O si acaba de hacer tap (<600ms), ignorar
        // Fire TV envía keydown(Enter) + click sintético en el mismo frame → el lock evita el doble toggle
        if (window.__cvPointerActive) return;
        if (window.__cvTapLock && (Date.now() - window.__cvTapLock) < 600) return;
        const playerEl = document.getElementById('vimeus-iframe') || document.getElementById('vimeus-player-wrapper');
        if (!playerEl) return;
        const rect = playerEl.getBoundingClientRect();
        const cx = (rect.left + rect.width / 2) / window.innerWidth;
        const cy = (rect.top + rect.height / 2) / window.innerHeight;
        if (window.CineVerseNative && typeof window.CineVerseNative.tapAtRatio === 'function') {
          window.__cvTapLock = Date.now();
          window.CineVerseNative.tapAtRatio(cx, cy);
          showToast('▶ Play / Pausa', 'info');
        } else {
          playerEl.focus();
          playerEl.click();
        }
      });
    }

    // Modo Puntero TV para controlar cualquier botón dentro del iframe con las flechas del control remoto
    const cursorTvBtn = document.getElementById('player-cursor-tv-btn');
    if (cursorTvBtn) {
      // Limpiar cualquier pointer activo que haya llegado desde otra página
      window.__cvPointerActive = false;
      window.__cvTapLock = 0;  // Resetear lock al entrar a la página
      let pointerActive = false;
      let px = 0.5;
      let py = 0.45;
      let cursorDot = null;
      let _tvFsObserver = null;

      // attachDot: re-coloca el dot en el contenedor correcto (nativo o CSS fullscreen)
      const attachDot = () => {
        if (!cursorDot) return;
        if (document.fullscreenElement || document.webkitFullscreenElement) {
          showToast('💡 Usa "Pantalla Completa" de la barra superior para mantener el Puntero TV visible', 'info');
        }
        const targetHost = document.body;
        if (cursorDot.parentElement !== targetHost) {
          targetHost.appendChild(cursorDot);
        }
        cursorDot.style.zIndex = '2147483647';
      };

      const stopPointer = () => {
        pointerActive = false;
        window.__cvPointerActive = false;
        if (cursorDot) { cursorDot.remove(); cursorDot = null; }
        if (_tvFsObserver) { _tvFsObserver.disconnect(); _tvFsObserver = null; }
        cursorTvBtn.classList.remove('active');
        window.removeEventListener('keydown', onPointerKey, true);
        document.removeEventListener('fullscreenchange', attachDot);
        document.removeEventListener('webkitfullscreenchange', attachDot);
      };
      window.__cvStopPointer = () => {
        if (pointerActive) {
          stopPointer();
          cursorTvBtn.focus({ preventScroll: true });
        }
      };

      let _dotRaf = 0;
      const updateDot = () => {
        if (!cursorDot || _dotRaf) return;
        _dotRaf = requestAnimationFrame(() => {
          _dotRaf = 0;
          if (!cursorDot) return;
          const tx = Math.round(px * window.innerWidth);
          const ty = Math.round(py * window.innerHeight);
          cursorDot.style.transform = `translate3d(${tx}px, ${ty}px, 0) translate(-50%, -50%)`;
        });
      };

      let _lastMoveTime = 0;
      let _repeatCount = 0;
      const onPointerKey = (ev) => {
        if (!pointerActive) return;
        const now = Date.now();
        if (now - _lastMoveTime < 160) {
          _repeatCount = Math.min(_repeatCount + 1, 6);
        } else {
          _repeatCount = 0;
        }
        // Velocidad rápida base (4.5%) con aceleración progresiva al mantener pulsado (hasta 9.5%)
        const step = 0.045 + _repeatCount * 0.0083;
        if (ev.key === 'ArrowLeft' || ev.keyCode === 37 || ev.keyCode === 21) {
          ev.preventDefault(); ev.stopImmediatePropagation();
          _lastMoveTime = now;
          px = Math.max(0.02, px - step); updateDot();
        } else if (ev.key === 'ArrowRight' || ev.keyCode === 39 || ev.keyCode === 22) {
          ev.preventDefault(); ev.stopImmediatePropagation();
          _lastMoveTime = now;
          px = Math.min(0.98, px + step); updateDot();
        } else if (ev.key === 'ArrowUp' || ev.keyCode === 38 || ev.keyCode === 19) {
          ev.preventDefault(); ev.stopImmediatePropagation();
          _lastMoveTime = now;
          py = Math.max(0.02, py - step); updateDot();
        } else if (ev.key === 'ArrowDown' || ev.keyCode === 40 || ev.keyCode === 20) {
          ev.preventDefault(); ev.stopImmediatePropagation();
          _lastMoveTime = now;
          py = Math.min(0.98, py + step); updateDot();
        } else if (ev.key === 'Enter' || ev.keyCode === 13 || ev.keyCode === 23) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          // Lockout de 600ms: bloquea cualquier click sintético que Fire TV envíe
          // después del keydown (el remote manda keydown+click en el mismo frame)
          window.__cvTapLock = Date.now();
          // Blurear el elemento enfocado ANTES del tap para que no reciba el click sintético
          if (document.activeElement && document.activeElement !== document.body) {
            document.activeElement.blur();
          }
          if (window.CineVerseNative && typeof window.CineVerseNative.tapAtRatio === 'function') {
            window.CineVerseNative.tapAtRatio(px, py);
            // UN solo tapAtRatio — suficiente y predecible
          }
        } else if (ev.key === 'Escape' || ev.key === 'Backspace' || ev.keyCode === 4) {
          ev.preventDefault(); ev.stopImmediatePropagation();
          if (document.body.classList.contains('tv-player-fullscreen')) {
            document.body.classList.remove('tv-player-fullscreen');
          }
          stopPointer();
          cursorTvBtn.focus();
        }
      };

      cursorTvBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (pointerActive) {
          stopPointer();
          return;
        }
        pointerActive = true;
        window.__cvPointerActive = true;
        cursorTvBtn.classList.add('active');
        cursorDot = document.createElement('div');
        cursorDot.id = 'cv-tv-pointer-dot';
        cursorDot.style.cssText = [
          'position:fixed',
          'left:0',
          'top:0',
          'z-index:2147483647',
          'width:28px',
          'height:28px',
          'border-radius:50%',
          'background:#e50914',
          'border:3px solid #fff',
          'will-change:transform',
          'pointer-events:none',
          'transition:none'
        ].join(';') + ';';
        attachDot();
        px = 0.5; py = 0.45;
        updateDot();
        window.addEventListener('keydown', onPointerKey, true);
        document.addEventListener('fullscreenchange', attachDot);
        document.addEventListener('webkitfullscreenchange', attachDot);

        // Observar cambios de clase en body para CSS fullscreen (tv-player-fullscreen)
        _tvFsObserver = new MutationObserver(() => {
          if (cursorDot) {
            attachDot();
            updateDot();
          }
        });
        _tvFsObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

        showToast('🖱️ Puntero TV activo — flechas: mover · OK: clic · Atrás: salir', 'info');
      });
    }

    const fsBtn = document.getElementById('player-fullscreen-btn');
    const wrapper = document.getElementById('vimeus-player-wrapper');
    if (fsBtn && wrapper) {
      let _isTVFS = false;

      // Escuchar el botón Atrás del control remoto para salir de fullscreen CSS
      const onFSBack = (ev) => {
        if (!_isTVFS) return;
        const isBack = ev.key === 'Escape' || ev.key === 'Backspace' || ev.keyCode === 4 || ev.keyCode === 461;
        if (isBack && !window.__cvPointerActive) {
          ev.preventDefault(); ev.stopImmediatePropagation();
          document.body.classList.remove('tv-player-fullscreen');
          _isTVFS = false;
          window.removeEventListener('keydown', onFSBack, true);
          showToast('▶ Saliste de pantalla completa', 'info');
        }
      };

      fsBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (document.documentElement.classList.contains('tv-mode') || IS_NATIVE) {
          _isTVFS = !document.body.classList.contains('tv-player-fullscreen');
          document.body.classList.toggle('tv-player-fullscreen', _isTVFS);
          if (_isTVFS) {
            showToast('⛶ Pantalla completa — Pulsa Atrás para salir', 'info');
            window.addEventListener('keydown', onFSBack, true);
          } else {
            window.removeEventListener('keydown', onFSBack, true);
          }
          return;
        }
        try {
          if (document.fullscreenElement) {
            await document.exitFullscreen();
          } else if (wrapper.requestFullscreen) {
            await wrapper.requestFullscreen();
          } else if (wrapper.webkitRequestFullscreen) {
            wrapper.webkitRequestFullscreen();
          } else {
            document.body.classList.toggle('theater-mode');
            document.querySelector('.theater-overlay')?.classList.toggle('active');
          }
        } catch {
          document.body.classList.toggle('theater-mode');
          document.querySelector('.theater-overlay')?.classList.toggle('active');
        }
      });
    }
  }

  renderActualPlayer(playerRoot, vimeusURL) {
    // Sumar 15 XP por iniciar reproducción (gamificación)
    addXP(15).then(res => {
      if (res && res.leveledUp) {
        showToast(`🎉 ¡Subiste al nivel ${res.newLevel}! 👑`, 'success');
      }
    });

    const initialSrc = this.getServerURL(this.currentServer);
    const isTVMode = document.documentElement.classList.contains('tv-mode');

    playerRoot.innerHTML = `
      ${this.buildServersBar()}
      <div class="vimeus-player-wrap" id="vimeus-player-wrapper" style="
        position: relative;
        width: 100%;
        aspect-ratio: 16/9;
        background: #000;
        ${isTVMode ? '' : 'border-radius: var(--radius-lg); overflow: hidden; border: 1px solid var(--border-subtle); box-shadow: 0 20px 60px rgba(0,0,0,0.8), 0 0 0 1px rgba(229,9,20,0.15); transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);'}
      ">
        ${isTVMode ? '' : `<!-- Glow rojo en la parte inferior del player -->
        <div style="
          position: absolute;
          bottom: -20px; left: 50%;
          transform: translateX(-50%);
          width: 60%; height: 40px;
          background: radial-gradient(ellipse, rgba(229,9,20,0.4) 0%, transparent 70%);
          pointer-events: none; z-index: 0;
        "></div>`}

                <iframe
          id="vimeus-iframe"
          src="${initialSrc}"
          tabindex="-1"
          style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0; display: block;"
          allowfullscreen
          referrerpolicy="no-referrer"
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media; accelerometer; gyroscope; clipboard-write; web-share"
        ></iframe>



        <!-- #59 BRIGHTNESS DIMMING OVERLAY -->
        <div id="player-brightness-overlay" style="
          position: absolute; inset: 0; z-index: 9;
          background: black; opacity: 0; pointer-events: none;
        "></div>

        <!-- #59 HUD OVERLAY -->
        <div id="player-hud-toast" style="
          position: absolute; top: 50%; left: 50%;
          transform: translate(-50%, -50%);
          z-index: 11;
          background: rgba(0,0,0,0.85);
          color: white; border: 1px solid rgba(255,255,255,0.15);
          padding: 0.75rem 1.5rem; border-radius: 30px;
          font-family: var(--font-ui); font-size: 0.9rem; font-weight: 700;
          display: none; align-items: center; gap: 0.5rem;
          pointer-events: none;
          box-shadow: 0 10px 25px rgba(0,0,0,0.5);
        "></div>

        <!-- #53 PIP FLOATING CONTROLS -->
        <div id="player-pip-controls" style="
          display: none; position: absolute; top: 0.75rem; right: 0.75rem;
          z-index: 12; gap: 0.5rem;
        ">
          <button id="pip-restore" style="
            background: rgba(0,0,0,0.75); border: 1px solid rgba(255,255,255,0.25);
            color: #fff; border-radius: 50%; width: 32px; height: 32px;
            cursor: pointer; font-size: 1rem; display: flex; align-items: center; justify-content: center;
          ">⤢</button>
          <button id="pip-close" style="
            background: rgba(0,0,0,0.75); border: 1px solid rgba(255,255,255,0.25);
            color: #fff; border-radius: 50%; width: 32px; height: 32px;
            cursor: pointer; font-size: 1rem; display: flex; align-items: center; justify-content: center;
          ">✕</button>
        </div>


      </div>

      <!-- Botón de Cast a TV con Web Video Caster -->
      ${this.buildCastButton()}

      <!-- Barra inferior de opciones del player (solo series) -->
      ${this.mediaType === 'tv' && this.mediaDetails ? this.buildEpisodeBar() : ''}
    `;

    // Vincular eventos del botón de Cast y PiP
    this.bindServerTabs();
    this.bindCastButton();
    this.bindPiPAndGestures();

    // Vincular eventos del selector de episodios (series)
    if (this.mediaType === 'tv') {
      this.bindEpisodeBarEvents();
    }

    // En modo TV: enfocar botón Play y enviar auto-tap al iframe para iniciar reproducción
    if (document.documentElement.classList.contains('tv-mode')) {
      // 1. Enfocar botón play inmediatamente
      setTimeout(() => {
        document.getElementById('player-play-tap-btn')?.focus();
      }, 150);

      // 2. Auto-tap nativo al iframe cuando esté cargado
      // UN solo tap por intento — el triple tap causaba play→pause→play
      const doAutoTap = () => {
        // No hacer auto-tap si el usuario interactuó manualmente en los últimos 3s
        if (window.__cvTapLock && (Date.now() - window.__cvTapLock) < 3000) return;
        const playerEl = document.getElementById('vimeus-iframe') || document.getElementById('vimeus-player-wrapper');
        if (!playerEl) return;
        const rect = playerEl.getBoundingClientRect();
        const cx = (rect.left + rect.width / 2) / window.innerWidth;
        const cy = (rect.top + rect.height / 2) / window.innerHeight;
        if (window.CineVerseNative && typeof window.CineVerseNative.tapAtRatio === 'function') {
          // Solo UN toque para iniciar — evita el toggle doble play/pause
          window.CineVerseNative.tapAtRatio(cx, cy);
          // Devolver el foco al botón Play/Pausar para que el D-Pad no se pierda dentro del iframe
          if (!window.__cvPointerActive) {
            setTimeout(() => {
              if (!window.__cvPointerActive) {
                document.getElementById('player-play-tap-btn')?.focus({ preventScroll: true });
              }
            }, 150);
          }
        }
      };

      // Primer intento a 2.5s — el iframe necesita ~2s para cargar el reproductor externo
      setTimeout(doAutoTap, 2500);
      // Segundo intento a 5.5s por si el reproductor tardó más (una sola vez, no triple)
      setTimeout(doAutoTap, 5500);

      // 3. Auto-switch de servidor en TV: si el servidor no reproduce en 14s, intentar el siguiente
      //    Detectamos que el reproductor está atascado si el iframe no ha cambiado de readyState
      const serverOrder = ['server1', 'server2', 'server3', 'server4', 'server5'];
      let _autoSwitchAttempts = 0;
      const maxAutoSwitchAttempts = 4; // Intentar máximo 4 servidores

      const tryNextServerIfStuck = () => {
        if (_autoSwitchAttempts >= maxAutoSwitchAttempts) return;
        const iframe = document.getElementById('vimeus-iframe');
        if (!iframe) return;

        // Comprobar si el iframe sigue mostrando "about:blank" o tiene contentDocument vacío
        // (señal de que no cargó correctamente el reproductor externo)
        let isStuck = false;
        try {
          const src = iframe.src || '';
          // Si el src tiene contenido pero el body del iframe sigue vacío tras 14s = atascado
          if (src && src !== 'about:blank') {
            // No podemos leer el contenido del iframe cross-origin, pero sí detectar
            // si el iframe se cargó sin error mirando el evento de carga
            isStuck = !iframe._cvLoaded;
          }
        } catch (_) {}

        if (isStuck) {
          _autoSwitchAttempts++;
          const currentIdx = serverOrder.indexOf(this.currentServer);
          const nextServer = serverOrder[(currentIdx + 1) % serverOrder.length];
          const statusEl = document.getElementById('tv-server-status');
          if (statusEl) statusEl.textContent = `S${currentIdx + 1} no cargó → probando S${(currentIdx % 5) + 2}...`;

          // Cambiar al siguiente servidor
          const targetTab = document.querySelector(`.server-tab[data-server="${nextServer}"]`);
          document.querySelectorAll('.server-tab[data-server]').forEach(t => t.classList.remove('active'));
          if (targetTab) targetTab.classList.add('active');
          this.currentServer = nextServer;
          localStorage.setItem('cineverse_player_server', nextServer);
          iframe.src = this.getServerURL(nextServer);
          iframe._cvLoaded = false;

          showToast(`⚡ Servidor ${currentIdx + 1} no respondió → cambiando a Servidor ${(currentIdx % 5) + 2}...`, 'info');

          // Reintentar auto-tap en el nuevo servidor
          setTimeout(doAutoTap, 3000);
          // Programar otro intento de auto-switch si este tampoco funciona
          window.__cvAutoSwitchTimer = setTimeout(tryNextServerIfStuck, 16000);
        } else if (statusEl) {
          statusEl.textContent = '';
        }
      };

      // Marcar cuando el iframe termina de cargar su URL inicial
      const iframe = document.getElementById('vimeus-iframe');
      if (iframe) {
        iframe._cvLoaded = false;
        iframe.addEventListener('load', () => {
          if (!iframe.src || iframe.src === 'about:blank') return;
          iframe._cvLoaded = true;
          const statusEl = document.getElementById('tv-server-status');
          if (statusEl) statusEl.textContent = '';
          // Si el iframe robó el foco al cargar (y Puntero TV no está activo), devolverlo al UI
          if (document.documentElement.classList.contains('tv-mode') && !window.__cvPointerActive) {
            if (document.activeElement === iframe) {
              iframe.blur();
              (window.__cvLastFocusedEl || document.getElementById('player-play-tap-btn'))?.focus({ preventScroll: true });
            }
          }
        }, { once: false });
        // Primer chequeo a 14s — si no cargó, switch automático
        window.__cvAutoSwitchTimer = setTimeout(tryNextServerIfStuck, 14000);
      }
    }
  }

  // ── Web Video Caster — Cast a TV ───────────────────────────────────────────
  buildCastButton() {
    return [
      '<div id="wvc-cast-bar" style="',
        'margin-top:0.75rem;display:flex;align-items:center;gap:0.75rem;',
        'background:linear-gradient(135deg,rgba(3,155,229,0.08) 0%,rgba(124,58,237,0.04) 100%);',
        'border:1px solid var(--border-subtle);border-radius:var(--radius-md);',
        'padding:0.9rem 1.25rem;flex-wrap:wrap;">',
        '<svg style="width:24px;height:24px;flex-shrink:0;" viewBox="0 0 24 24" fill="none" stroke="#039BE5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">',
          '<rect x="2" y="3" width="20" height="14" rx="2"/>',
          '<polyline points="8 21 12 17 16 21"/>',
          '<circle cx="12" cy="10" r="2" fill="#039BE5" stroke="none"/>',
        '</svg>',
        '<div style="flex:1;min-width:0;">',
          '<p style="font-size:0.82rem;color:var(--text-secondary);margin:0;font-family:var(--font-ui);">',
            '<strong style="color:var(--text-primary);">Transmitir a TV:</strong> Envía el contenido a tu Smart TV.',
          '</p>',
        '</div>',
        '<button id="wvc-cast-btn" class="btn" style="',
          'background:linear-gradient(135deg,#0277BD 0%,#039BE5 100%);color:white;border:none;',
          'padding:0.55rem 1.15rem;font-size:0.85rem;font-weight:700;',
          'border-radius:var(--radius-sm);display:flex;align-items:center;gap:0.5rem;',
          'cursor:pointer;box-shadow:0 4px 12px rgba(3,155,229,0.35);transition:transform 0.2s,box-shadow 0.2s;">',
          '<svg style="width:16px;height:16px;" viewBox="0 0 24 24" fill="white">',
            '<path d="M1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm0-4v2c4.97 0 9 4.03 9 9h2C12 12.94 7.06 8 1 10zm20-7H3C1.9 3 1 3.9 1 5v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/>',
          '</svg>',
          'Enviar a TV',
        '</button>',
      '</div>'
    ].join('');
  }

  bindCastButton() {
    const btn = document.getElementById('wvc-cast-btn');
    if (!btn) return;
    btn.addEventListener('mouseenter', () => {
      btn.style.transform = 'translateY(-1px)';
      btn.style.boxShadow = '0 6px 16px rgba(3,155,229,0.5)';
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.transform = 'translateY(0)';
      btn.style.boxShadow = '0 4px 12px rgba(3,155,229,0.35)';
    });
    btn.addEventListener('click', () => this.castToTV());
  }

  castToTV() {
    const streamURL = this.getServerURL(this.currentServer);
    const title   = this.mediaDetails?.title || this.mediaDetails?.name || 'CineVerse';
    const poster  = this.mediaDetails?.poster_path
      ? buildTMDBImageURL(this.mediaDetails.poster_path, 'w500')
      : '';

    // Añadir episodio al título si es serie
    let displayTitle = title;
    if (this.mediaType === 'tv' && this.season && this.episode) {
      displayTitle = `${title} — T${this.season} E${this.episode}`;
    }

    const encodedURL    = encodeURIComponent(streamURL);
    const encodedTitle  = encodeURIComponent(displayTitle);
    const encodedPoster = encodeURIComponent(poster);

    // Siempre mostrar el modal con instrucciones claras (tanto en web como en APK)
    // En APK el botón principal usará el Intent de Android
    this.showCastModal(streamURL, displayTitle, encodedURL, encodedTitle, encodedPoster);
  }

  showCastModal(vimeusURL, title, encodedURL, encodedTitle, encodedPoster) {
    // Eliminar modal anterior si existe
    document.getElementById('wvc-modal')?.remove();

    // URL scheme para móvil/web y el intent para APK
    const wvcSchemeURL = `wvc-x-callback://open?url=${encodedURL}&title=${encodedTitle}&poster=${encodedPoster}`;
    const intentURL    = `intent://open?url=${encodedURL}&title=${encodedTitle}&poster=${encodedPoster}#Intent;scheme=wvc-x-callback;package=com.instantbits.cast.webvideo;end`;
    const openURL      = IS_NATIVE ? intentURL : wvcSchemeURL;

    const modal = document.createElement('div');
    modal.id = 'wvc-modal';
    modal.style.cssText = `
      position: fixed; inset: 0; z-index: 99999;
      background: rgba(0,0,0,0.9);
      display: flex; align-items: center; justify-content: center;
      padding: 1.5rem; backdrop-filter: blur(10px);
    `;
    modal.innerHTML = `
      <div style="
        background: var(--bg-elevated);
        border: 1px solid rgba(3,155,229,0.4);
        border-radius: var(--radius-lg);
        padding: 1.75rem;
        max-width: 500px;
        width: 100%;
        font-family: var(--font-ui);
        position: relative;
        box-shadow: 0 24px 70px rgba(0,0,0,0.9), 0 0 50px rgba(3,155,229,0.1);
        max-height: 92vh;
        overflow-y: auto;
      ">
        <!-- Cerrar -->
        <button id="wvc-modal-close" style="
          position:absolute;top:1rem;right:1rem;
          background:rgba(255,255,255,0.08);border:none;color:var(--text-muted);
          width:30px;height:30px;border-radius:50%;
          font-size:1rem;cursor:pointer;line-height:1;
          display:flex;align-items:center;justify-content:center;
          transition:background 0.2s;
        ">✕</button>

        <!-- Header -->
        <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.5rem;">
          <div style="
            width:50px;height:50px;border-radius:var(--radius-md);
            background:linear-gradient(135deg,#0277BD,#039BE5);
            display:flex;align-items:center;justify-content:center;
            flex-shrink:0;box-shadow:0 4px 15px rgba(3,155,229,0.45);
          ">
            <svg style="width:26px;height:26px;" viewBox="0 0 24 24" fill="white">
              <path d="M1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm0-4v2c4.97 0 9 4.03 9 9h2C12 12.94 7.06 8 1 10zm20-7H3C1.9 3 1 3.9 1 5v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/>
            </svg>
          </div>
          <div>
            <h3 style="font-size:1.1rem;font-weight:800;margin:0 0 0.15rem;color:var(--text-primary);">Enviar a TV · Web Video Caster</h3>
            <p style="font-size:0.78rem;color:var(--text-secondary);margin:0;">Chromecast · Roku · Smart TV · Fire TV</p>
          </div>
        </div>

        <!-- Botón principal: Abrir WVC -->
        <a href="${openURL}" id="wvc-direct-link" style="
          display:flex;align-items:center;gap:0.9rem;
          background:linear-gradient(135deg,#0277BD 0%,#039BE5 100%);
          border-radius:var(--radius-md);
          padding:1rem 1.2rem;
          text-decoration:none;
          color:white;
          margin-bottom:1.25rem;
          box-shadow:0 6px 22px rgba(3,155,229,0.45);
        ">
          <svg style="width:22px;height:22px;flex-shrink:0;" viewBox="0 0 24 24" fill="white">
            <path d="M1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm0-4v2c4.97 0 9 4.03 9 9h2C12 12.94 7.06 8 1 10zm20-7H3C1.9 3 1 3.9 1 5v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/>
          </svg>
          <div>
            <p style="font-size:0.92rem;font-weight:800;margin:0 0 0.08rem;">📱 Abrir en Web Video Caster</p>
            <p style="font-size:0.73rem;opacity:0.85;margin:0;">Toca si ya tienes la app instalada</p>
          </div>
        </a>

        <!-- Guía paso a paso -->
        <div style="
          background:rgba(3,155,229,0.05);
          border:1px solid rgba(3,155,229,0.2);
          border-radius:var(--radius-md);
          padding:1.1rem 1.15rem;
          margin-bottom:1rem;
        ">
          <p style="font-size:0.73rem;font-weight:800;color:#039BE5;margin:0 0 1rem;text-transform:uppercase;letter-spacing:0.7px;">📋 Guía rápida — Evita cortes por anuncio</p>

          <!-- Paso 1 -->
          <div style="display:flex;gap:0.8rem;align-items:flex-start;margin-bottom:1.1rem;">
            <span style="width:24px;height:24px;border-radius:50%;background:#039BE5;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:0.7rem;font-weight:900;color:white;margin-top:1px;">1</span>
            <p style="font-size:0.83rem;color:var(--text-secondary);margin:0;line-height:1.4;">
              Toca el botón azul de arriba. <strong style="color:var(--text-primary);">Web Video Caster abrirá</strong> cargando la película/serie.
            </p>
          </div>

          <!-- Paso 2 -->
          <div style="display:flex;gap:0.8rem;align-items:flex-start;margin-bottom:1.1rem;">
            <span style="width:24px;height:24px;border-radius:50%;background:#039BE5;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:0.7rem;font-weight:900;color:white;margin-top:1px;">2</span>
            <p style="font-size:0.83rem;color:var(--text-secondary);margin:0;line-height:1.4;">
              <strong style="color:#FFC107;">⚠️ ESPERA EL ANUNCIO EN TU CELULAR:</strong> Si aparece un anuncio, espera a que el reproductor cargue. </p>
          </div>

          <!-- Paso 3 — PROBLEMA DE DESCONEXIÓN EXPLICADO -->
          <div style="display:flex;gap:0.8rem;align-items:flex-start;background:rgba(255,193,7,0.08);border:1.5px solid rgba(255,193,7,0.35);border-radius:10px;padding:0.85rem;margin-bottom:1.1rem;">
            <span style="width:24px;height:24px;border-radius:50%;background:#FFC107;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:0.7rem;font-weight:900;color:#000;margin-top:1px;">3</span>
            <div>
              <p style="font-size:0.85rem;font-weight:800;color:#FFC107;margin:0 0 0.35rem;">🎬 ¿Se desconectó al acabar el anuncio?</p>
              <p style="font-size:0.8rem;color:var(--text-secondary);margin:0;line-height:1.45;">
                Si el anuncio se transmitió y la pantalla de tu TV se quedó en negro o desconectada al terminar:
                <br><br>
                1. Toca el <strong>botón de lista de videos detectados</strong> (es un <strong>círculo amarillo de Play ▶️</strong> en la barra superior o inferior de WVC).
                <br>
                2. Selecciona la opción que corresponde a la película o serie (la reconocerás porque dura más tiempo, ej: <strong>1:45:00</strong> o <strong>45:00</strong>) para enviarla a tu TV.
              </p>
            </div>
          </div>

          <!-- Paso 4 -->
          <div style="display:flex;gap:0.8rem;align-items:flex-start;">
            <span style="width:24px;height:24px;border-radius:50%;background:#039BE5;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:0.7rem;font-weight:900;color:white;margin-top:1px;">4</span>
            <p style="font-size:0.83rem;color:var(--text-secondary);margin:0;line-height:1.4;">
              Conéctate a tu TV pulsando el ícono de cast <strong style="color:var(--text-primary);">(📡 WiFi)</strong> de la barra superior derecha, ¡y listo!
            </p>
          </div>
        </div>

        <!-- Descargar WVC -->
        <a href="https://play.google.com/store/apps/details?id=com.instantbits.cast.webvideo" target="_blank" style="
          display:flex;align-items:center;gap:0.75rem;
          background:rgba(255,255,255,0.03);
          border:1px solid var(--border-subtle);
          border-radius:var(--radius-sm);
          padding:0.7rem 1rem;
          text-decoration:none;
          color:var(--text-secondary);
          font-size:0.79rem;
        ">
          <span style="font-size:1.2rem;">⬇️</span>
          <span>¿No tienes la app? <strong style="color:var(--text-primary);">Descarga Web Video Caster gratis</strong> en Google Play.</span>
        </a>
      </div>
    `;

    document.body.appendChild(modal);

    // Cerrar al hacer click fuera o en X
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
    document.getElementById('wvc-modal-close')?.addEventListener('click', () => modal.remove());
  }

  async renderAd(playerRoot, vimeusURL) {
    // 1. Verificar primero si los anuncios globales están deshabilitados
    try {
      const { getGlobalSettings } = await import('../settings.js');
      const settings = await getGlobalSettings();
      if (settings.global_ads_enabled === false) {
        console.log('[Ads] Publicidad global desactivada. Saltando pre-roll.');
        this.renderActualPlayer(playerRoot, vimeusURL);
        return;
      }
    } catch (e) {
      console.warn('[Ads] No se pudo comprobar el ajuste global de anuncios:', e);
    }

    // 2. Mostrar overlay con botón de reproducir para evitar bloqueo de popups del Smartlink
    playerRoot.innerHTML = `
      <div class="vimeus-player-wrap" id="ad-play-overlay" style="
        position: relative;
        width: 100%;
        aspect-ratio: 16/9;
        background: #0d0d0d;
        border-radius: var(--radius-lg);
        overflow: hidden;
        border: 1px solid var(--border-subtle);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1.5rem;
        cursor: pointer;
        box-shadow: 0 20px 60px rgba(0,0,0,0.8);
        transition: border-color 0.3s;
      ">
        <div class="play-btn-circle" style="
          width: 85px;
          height: 85px;
          border-radius: 50%;
          background: var(--accent-red);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.2s, box-shadow 0.2s;
          box-shadow: 0 0 20px rgba(229, 9, 20, 0.5);
        ">
          <svg style="width: 38px; height: 38px; fill: white; margin-left: 6px;" viewBox="0 0 24 24">
            <path d="M8 5v14l11-7z"/>
          </svg>
        </div>
        <div style="text-align: center; font-family: var(--font-ui);">
          <h4 style="color: white; font-weight: 700; margin: 0 0 0.5rem; font-size: 1.3rem;">Reproducir Contenido en HD</h4>
          <p style="color: var(--text-secondary); font-size: 0.85rem; margin: 0; padding: 0 1rem;">Presiona reproducir para iniciar (Contiene 1 anuncio pre-roll de 30s)</p>
        </div>
      </div>
    `;

    // Efecto hover
    const overlay = document.getElementById('ad-play-overlay');
    const playCircle = overlay.querySelector('.play-btn-circle');
    
    // Configurar estilos iniciales inline para las transiciones
    playCircle.style.transform = 'scale(1)';
    playCircle.style.boxShadow = '0 0 20px rgba(229, 9, 20, 0.5)';
    overlay.style.borderColor = 'var(--border-subtle)';

    overlay.addEventListener('mouseenter', () => {
      playCircle.style.transform = 'scale(1.1)';
      playCircle.style.boxShadow = '0 0 30px rgba(229, 9, 20, 0.8)';
      overlay.style.borderColor = 'var(--accent-red)';
    });
    overlay.addEventListener('mouseleave', () => {
      playCircle.style.transform = 'scale(1)';
      playCircle.style.boxShadow = '0 0 20px rgba(229, 9, 20, 0.5)';
      overlay.style.borderColor = 'var(--border-subtle)';
    });

    overlay.addEventListener('click', () => {
      // Iniciar reproducción directamente sin redirecciones de anuncios
      this.startCountdownAd(playerRoot, vimeusURL);
    });
  }

  startCountdownAd(playerRoot, vimeusURL) {
    const adTrailerUrl = "https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&controls=0&mute=1&loop=1&playlist=dQw4w9WgXcQ";

    playerRoot.innerHTML = `
      <div class="vimeus-player-wrap" id="ad-wrapper" style="
        position: relative;
        width: 100%;
        aspect-ratio: 16/9;
        background: #000;
        border-radius: var(--radius-lg);
        overflow: hidden;
        border: 1px solid var(--border-subtle);
        box-shadow: 0 20px 60px rgba(0,0,0,0.8), 0 0 0 1px rgba(229,9,20,0.15);
        display: flex;
        align-items: center;
        justify-content: center;
      ">
        <iframe
          src="${adTrailerUrl}"
          style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0; display: block; pointer-events: none; opacity: 0.55;"
          allow="autoplay"
        ></iframe>

        <!-- Indicador de tiempo -->
        <div id="ad-timer-container" style="
          position: absolute;
          bottom: 1.5rem;
          right: 1.5rem;
          background: rgba(10, 10, 10, 0.9);
          border: 1px solid var(--border-subtle);
          padding: 0.75rem 1.25rem;
          border-radius: var(--radius-sm);
          font-family: var(--font-ui);
          font-size: 0.85rem;
          z-index: 100;
          display: flex;
          align-items: center;
          gap: 0.5rem;
        ">
          <span style="color: var(--text-secondary);">El video comenzará en:</span>
          <strong id="ad-timer" style="color: var(--accent-red); font-size: 1.1rem; font-family: var(--font-mono);">30</strong>s
        </div>

        <!-- Tag de anuncio -->
        <div style="
          position: absolute;
          top: 1.5rem;
          left: 1.5rem;
          background: rgba(10, 10, 10, 0.9);
          border: 1px solid var(--border-subtle);
          padding: 0.5rem 1rem;
          border-radius: var(--radius-sm);
          font-family: var(--font-ui);
          font-size: 0.75rem;
          z-index: 100;
          color: #FFD700;
          font-weight: 700;
          letter-spacing: 0.05em;
          box-shadow: 0 0 10px rgba(255, 215, 0, 0.2);
        ">
          💎 ANUNCIO CINEVERSE FREE
        </div>

        <div style="
          position: absolute;
          bottom: 1.5rem;
          left: 1.5rem;
          background: rgba(10, 10, 10, 0.9);
          border: 1px solid var(--border-subtle);
          padding: 0.5rem 1rem;
          border-radius: var(--radius-sm);
          font-family: var(--font-ui);
          font-size: 0.75rem;
          z-index: 100;
          color: var(--text-secondary);
        ">
          ¿No quieres esperar? <a href="perfil.html?tab=premium" style="color: var(--accent-red); font-weight: 700; text-decoration: none;">Pásate a Premium</a>
        </div>
      </div>
      
      <!-- Barra inferior de opciones del player (solo series, pero bloqueada mientras se reproduce el ad) -->
      <div id="ad-episode-bar-placeholder"></div>
    `;

    let timeLeft = 30;
    const timerEl = document.getElementById('ad-timer');
    
     const interval = setInterval(() => {
       timeLeft--;
       if (timerEl) timerEl.textContent = timeLeft;
 
       if (timeLeft <= 0) {
         clearInterval(interval);
         
         const timerContainer = document.getElementById('ad-timer-container');
         if (timerContainer) {
           timerContainer.style.background = 'transparent';
           timerContainer.style.border = 'none';
           timerContainer.style.padding = '0';
           timerContainer.innerHTML = `
             <button id="unlock-player-btn" style="
               background: linear-gradient(135deg, #FFD700 0%, #FFA000 100%);
               border: none; color: #000; font-weight: 800;
               padding: 0.6rem 1.35rem; border-radius: var(--radius-sm);
               cursor: pointer; font-family: var(--font-ui); font-size: 0.85rem;
               box-shadow: 0 4px 15px rgba(255, 215, 0, 0.45);
               transition: transform 0.2s, box-shadow 0.2s;
               display: flex; align-items: center; gap: 0.4rem;
             ">
               🔓 Desbloquear Reproductor
             </button>
           `;
 
           const unlockBtn = document.getElementById('unlock-player-btn');
           unlockBtn?.addEventListener('click', () => {
             showToast("¡Reproductor desbloqueado!", "success");
             this.renderActualPlayer(playerRoot, vimeusURL);
           });
         } else {
           this.renderActualPlayer(playerRoot, vimeusURL);
         }
       }
     }, 1000);
  }

  // Barra de selección de temporada/episodio para series
    // Barra de selección de temporada/episodio para series
  buildEpisodeBar() {
    const seasons = this.mediaDetails.seasons
      ? this.mediaDetails.seasons.filter(s => s.season_number > 0)
      : [];

    if (seasons.length === 0) return '';

    const currentSeason  = this.season  || 1;
    const currentEpisode = this.episode || 1;
    const currentSeasonData = seasons.find(s => s.season_number === currentSeason) || seasons[0];
    const episodeCount = currentSeasonData ? currentSeasonData.episode_count : 24;

    const playIconSvg = '<svg class="iconly-icon" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>';
    const gridIconSvg = '<svg class="iconly-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>';

    return [
      '<div class="episode-bar" style="',
        'margin-top:1.25rem;',
        'background:rgba(255,255,255,0.035);',
        'border:none !important;',
        'outline:none !important;',
        'border-radius:var(--radius-lg);',
        'padding:clamp(0.75rem,2vw,1.25rem) clamp(1rem,3vw,1.5rem);',
        'box-shadow:0 12px 35px rgba(0,0,0,0.5);',
        'display:flex;flex-wrap:wrap;gap:0.75rem;align-items:center;">',

        '<span style="',
          'color:var(--accent-red);font-weight:800;',
          'font-size:clamp(0.75rem,1.5vw,0.88rem);',
          'text-transform:uppercase;letter-spacing:0.1em;',
          'white-space:nowrap;">EPISODIO</span>',

        /* Custom Dropdown Temporada */
        '<div class="cine-select-container" id="season-dropdown">',
          '<input type="hidden" id="season-select" value="' + currentSeason + '">',
          '<div class="cine-select-trigger active-press" id="season-trigger">',
            '<span id="season-display">Temporada ' + currentSeason + '</span>',
            '<span class="cine-select-arrow"></span>',
          '</div>',
          '<div class="cine-select-menu" id="season-menu">',
            seasons.map(function(s) {
              return '<div class="cine-select-option ' + (s.season_number === currentSeason ? 'selected' : '') + '" data-value="' + s.season_number + '">Temporada ' + s.season_number + '</div>';
            }).join(''),
          '</div>',
        '</div>',

        /* Custom Dropdown Episodio */
        '<div class="cine-select-container" id="episode-dropdown">',
          '<input type="hidden" id="episode-select" value="' + currentEpisode + '">',
          '<div class="cine-select-trigger active-press" id="episode-trigger">',
            '<span id="episode-display">Episodio ' + currentEpisode + '</span>',
            '<span class="cine-select-arrow"></span>',
          '</div>',
          '<div class="cine-select-menu" id="episode-menu">',
            Array.from({ length: episodeCount }, function(_, i) { return i + 1; }).map(function(ep) {
              return '<div class="cine-select-option ' + (ep === currentEpisode ? 'selected' : '') + '" data-value="' + ep + '">Episodio ' + ep + '</div>';
            }).join(''),
          '</div>',
        '</div>',

        /* Botón Abrir Selector Completo (Drawer) */
        '<button id="open-ep-drawer-btn" class="btn active-press" tabindex="0" aria-label="Ver todos los capítulos" style="',
          'background:rgba(255,255,255,0.06);color:#fff;border:none !important;',
          'border-radius:var(--radius-full);padding:0.65rem 1.15rem;',
          'font-family:var(--font-ui);font-size:0.85rem;font-weight:600;',
          'min-height:44px;display:inline-flex;align-items:center;gap:0.45rem;',
          'cursor:pointer;">',
          gridIconSvg + ' <span>Explorar Capítulos</span>',
        '</button>',

        /* Botón reproducir con microinteracción */
        '<button id="play-episode-btn" class="btn btn--primary active-press" tabindex="0" aria-label="Reproducir episodio" style="',
          'padding:clamp(0.55rem,1.5vw,0.75rem) clamp(1rem,3vw,1.75rem);',
          'font-size:clamp(0.85rem,1.5vw,0.95rem);',
          'border:none !important;border-radius:var(--radius-full);',
          'min-height:44px;',
          'display:inline-flex;align-items:center;gap:0.5rem;',
          'flex-shrink:0;">',
          playIconSvg + ' <span>Reproducir</span>',
        '</button>',
        '<button id="next-episode-btn" class="btn btn--secondary" style="',
          'background:rgba(255,255,255,0.08);color:#fff;border:1px solid rgba(255,255,255,0.15);',
          'padding:0.65rem 1rem;font-size:0.83rem;font-weight:700;border-radius:var(--radius-sm);',
          'display:inline-flex;align-items:center;gap:0.4rem;cursor:pointer;transition:all 0.2s;">',
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19" stroke="currentColor" stroke-width="2"/></svg> <span>Siguiente</span>',
        '</button>',

      '</div>'
    ].join('');
  }

  
  bindEpisodeBarEvents() {
    const seasonDrop   = document.getElementById('season-dropdown');
    const seasonTrig   = document.getElementById('season-trigger');
    const seasonMenu   = document.getElementById('season-menu');
    const seasonInput  = document.getElementById('season-select');
    const seasonDisp   = document.getElementById('season-display');

    const epDrop       = document.getElementById('episode-dropdown');
    const epTrig       = document.getElementById('episode-trigger');
    const epMenu       = document.getElementById('episode-menu');
    const epInput      = document.getElementById('episode-select');
    const epDisp       = document.getElementById('episode-display');

    const playBtn      = document.getElementById('play-episode-btn');
    const openDrawerBtn= document.getElementById('open-ep-drawer-btn');
    const modal        = document.getElementById('episode-picker-modal');
    const modalClose   = document.getElementById('ep-modal-close-btn');
    const modalTabs    = document.getElementById('ep-modal-season-tabs');
    const modalGrid    = document.getElementById('ep-modal-grid');
    const modalTitle   = document.getElementById('ep-modal-series-title');

    if (!seasonDrop || !epDrop || !playBtn) return;

    const nextBtn = document.getElementById('next-episode-btn');
    nextBtn?.addEventListener('click', () => {
      const currentEp = parseInt(this.episode || 1, 10);
      const currentSe = parseInt(this.season || 1, 10);
      const seasons = this.mediaDetails.seasons || [];
      const currentSeasonData = seasons.find(s => s.season_number === currentSe);
      const maxEp = currentSeasonData ? currentSeasonData.episode_count : 50;

      if (currentEp < maxEp) {
        selectAndPlay(currentSe, currentEp + 1);
        showToast(`Cargando Episodio ${currentEp + 1}...`, 'info');
      } else {
        // Siguiente temporada
        const nextSe = currentSe + 1;
        const nextSeData = seasons.find(s => s.season_number === nextSe);
        if (nextSeData) {
          selectAndPlay(nextSe, 1);
          showToast(`Cargando Temporada ${nextSe} Episodio 1...`, 'info');
        } else {
          showToast('¡Has llegado al último episodio disponible!', 'info');
        }
      }
    });

    const seasons = this.mediaDetails.seasons
      ? this.mediaDetails.seasons.filter(s => s.season_number > 0)
      : [];

    // Helper: switch to season & episode and play immediately
    const selectAndPlay = (seasonNum, epNum) => {
      this.season = seasonNum;
      this.episode = epNum;
      seasonInput.value = seasonNum;
      epInput.value = epNum;
      seasonDisp.textContent = 'Temporada ' + seasonNum;
      epDisp.textContent = 'Episodio ' + epNum;

      // Update active highlight in inline menus
      seasonMenu.querySelectorAll('.cine-select-option').forEach(o => {
        o.classList.toggle('selected', parseInt(o.dataset.value) === seasonNum);
      });
      epMenu.querySelectorAll('.cine-select-option').forEach(o => {
        o.classList.toggle('selected', parseInt(o.dataset.value) === epNum);
      });

      const iframe = document.getElementById('vimeus-iframe');
      if (iframe) {
        const nextUrl = this.getServerURL(this.currentServer);
        // Flush limpio con about:blank antes de cargar nuevo episodio (evita lag y bloqueo GPU en TV)
        iframe.src = 'about:blank';
        setTimeout(() => {
          iframe.src = nextUrl;
          // Evitar que el nuevo reproductor robe el foco del D-Pad en modo TV
          if (document.documentElement.classList.contains('tv-mode') && !window.__cvPointerActive) {
            setTimeout(() => {
              if (!window.__cvPointerActive && document.activeElement === iframe) {
                iframe.blur();
                (window.__cvLastFocusedEl || document.getElementById('player-play-tap-btn'))?.focus({ preventScroll: true });
              }
            }, 350);
          }
        }, 30);
        showToast(`T${seasonNum} E${epNum} cargando...`, 'info');
        this.saveToWatchHistory();
      }
    };

    // Render Drawer content
    const renderDrawer = (activeSeasonNum) => {
      if (!modalTabs || !modalGrid) return;
      if (modalTitle) modalTitle.textContent = this.mediaDetails.name || 'Episodios';

      // Render Season Tabs
      modalTabs.innerHTML = seasons.map(s => `
        <button class="ep-season-pill active-press ${s.season_number === activeSeasonNum ? 'active' : ''}" data-season="${s.season_number}">
          Temporada ${s.season_number}
        </button>
      `).join('');

      // Render Episodes Grid for activeSeasonNum
      const sData = seasons.find(s => s.season_number === activeSeasonNum) || seasons[0];
      const count = sData ? sData.episode_count : 24;

      modalGrid.innerHTML = Array.from({ length: count }, (_, i) => i + 1).map(ep => {
        const isCurrent = (activeSeasonNum === this.season && ep === this.episode);
        return `
          <div class="ep-card active-press ${isCurrent ? 'active' : ''}" data-season="${activeSeasonNum}" data-episode="${ep}">
            <div class="ep-card-num">${ep < 10 ? '0' + ep : ep}</div>
            <div class="ep-card-label">${isCurrent ? 'Reproduciendo' : 'Episodio ' + ep}</div>
          </div>
        `;
      }).join('');

      // Animate cards with anime.js
      if (window.anime) {
        window.anime({
          targets: '.ep-card',
          opacity: [0, 1],
          translateY: [16, 0],
          scale: [0.94, 1],
          delay: window.anime.stagger(20),
          easing: 'cubicBezier(0.25, 0.46, 0.45, 0.94)',
          duration: 300
        });
      }
    };

    // Drawer Event Listeners
    if (openDrawerBtn && modal) {
      openDrawerBtn.addEventListener('click', () => {
        renderDrawer(this.season || 1);
        modal.classList.add('open');
        modal.setAttribute('aria-hidden', 'false');
      });
    }

    if (modalClose && modal) {
      modalClose.addEventListener('click', () => {
        modal.classList.remove('open');
        modal.setAttribute('aria-hidden', 'true');
      });
    }

    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          modal.classList.remove('open');
          modal.setAttribute('aria-hidden', 'true');
        }
      });
    }

    if (modalTabs) {
      modalTabs.addEventListener('click', (e) => {
        const pill = e.target.closest('.ep-season-pill');
        if (!pill) return;
        const sNum = parseInt(pill.dataset.season);
        renderDrawer(sNum);
      });
    }

    if (modalGrid) {
      modalGrid.addEventListener('click', (e) => {
        const card = e.target.closest('.ep-card');
        if (!card) return;
        const sNum = parseInt(card.dataset.season);
        const epNum = parseInt(card.dataset.episode);
        selectAndPlay(sNum, epNum);
        if (modal) modal.classList.remove('open');
      });
    }

    // Toggle season dropdown
    seasonTrig.addEventListener('click', (e) => {
      e.stopPropagation();
      epDrop.classList.remove('open');
      seasonDrop.classList.toggle('open');
    });

    // Toggle episode dropdown
    epTrig.addEventListener('click', (e) => {
      e.stopPropagation();
      seasonDrop.classList.remove('open');
      epDrop.classList.toggle('open');
    });

    // Close on outside click
    document.addEventListener('click', () => {
      seasonDrop.classList.remove('open');
      epDrop.classList.remove('open');
    });

    // Handle Season selection
    seasonMenu.addEventListener('click', (e) => {
      const option = e.target.closest('.cine-select-option');
      if (!option) return;
      const val = parseInt(option.dataset.value);
      seasonInput.value = val;
      seasonDisp.textContent = option.textContent.replace('✓', '').trim();
      seasonMenu.querySelectorAll('.cine-select-option').forEach(o => o.classList.remove('selected'));
      option.classList.add('selected');
      seasonDrop.classList.remove('open');

      // Update episodes menu
      const seasonData = seasons.find(s => s.season_number === val);
      const episodeCount = seasonData ? seasonData.episode_count : 24;

      epInput.value = 1;
      epDisp.textContent = 'Episodio 1';
      epMenu.innerHTML = Array.from({ length: episodeCount }, (_, i) => i + 1)
        .map(ep => `<div class="cine-select-option ${ep === 1 ? 'selected' : ''}" data-value="${ep}">Episodio ${ep}</div>`)
        .join('');
    });

    // Handle Episode selection
    epMenu.addEventListener('click', (e) => {
      const option = e.target.closest('.cine-select-option');
      if (!option) return;
      const val = parseInt(option.dataset.value);
      epInput.value = val;
      epDisp.textContent = option.textContent.replace('✓', '').trim();
      epMenu.querySelectorAll('.cine-select-option').forEach(o => o.classList.remove('selected'));
      option.classList.add('selected');
      epDrop.classList.remove('open');
    });

    // Play action
    playBtn.addEventListener('click', () => {
      const season  = parseInt(seasonInput.value);
      const episode = parseInt(epInput.value);
      selectAndPlay(season, episode);
    });

    // ── TV: use native overlay panel instead of dropdowns ─────────────────────
    if (document.documentElement.classList.contains('tv-mode')) {
      this._bindEpisodeBarTV({
        seasonTrig, seasonDrop, seasonInput, seasonDisp,
        epTrig, epDrop, epInput, epDisp,
        modal, modalTabs,
        seasons, selectAndPlay, renderDrawer
      });
    }
  }

  /**
   * TV D-Pad episode/season selector.
   *
   * Strategy: bypass the custom dropdowns entirely in TV mode.
   * Instead, inject a full-screen overlay panel with native <button> elements
   * for each season/episode. tv.js handles OK→click natively on <button>,
   * so no keydown conflicts. The overlay closes on Back/Escape.
   */
  _bindEpisodeBarTV({ seasonTrig, seasonDrop, seasonInput, seasonDisp,
                      epTrig, epDrop, epInput, epDisp,
                      modal, modalTabs,
                      seasons, selectAndPlay, renderDrawer }) {

    // ── Helpers ───────────────────────────────────────────────────────────────

    const currentSeason  = () => parseInt(seasonInput.value)  || 1;
    const currentEpisode = () => parseInt(epInput.value) || 1;

    /** Close any open dropdown (keep puntero-TV clicks working) */
    const closeDropdowns = () => {
      seasonDrop?.classList.remove('open');
      epDrop?.classList.remove('open');
    };

    // Shared overlay element (created once, reused — display:none evita capas compositoras sobre el video)
    let _tvOverlay = null;
    const getOverlay = () => {
      if (_tvOverlay) return _tvOverlay;
      _tvOverlay = document.createElement('div');
      _tvOverlay.id = 'tv-ep-overlay';
      _tvOverlay.setAttribute('role', 'dialog');
      _tvOverlay.setAttribute('aria-modal', 'true');
      _tvOverlay.style.cssText = [
        'position:fixed;inset:0;z-index:99999;',
        'background:rgba(7,7,10,0.92);',
        'display:none;flex-direction:column;',
        'align-items:center;justify-content:center;',
        'gap:1.25rem;padding:2rem;',
        'pointer-events:none;'
      ].join('');
      document.body.appendChild(_tvOverlay);
      return _tvOverlay;
    };

    /**
     * Show the TV overlay with a title and an array of {label, value, selected} items.
     * onSelect(value) is called when the user confirms a choice.
     */
    const showTVOverlay = (title, items, onSelect) => {
      closeDropdowns();
      const overlay = getOverlay();
      overlay.innerHTML = '';

      // Title
      const h = document.createElement('div');
      h.textContent = title;
      h.style.cssText = 'color:#fff;font-size:1.5rem;font-weight:800;letter-spacing:0.04em;margin-bottom:0.25rem;';
      overlay.appendChild(h);

      // Scroll container for buttons
      const grid = document.createElement('div');
      grid.id = 'tv-ep-grid';
      grid.style.cssText = [
        'display:flex;flex-wrap:wrap;gap:0.65rem;',
        'justify-content:center;align-content:flex-start;',
        'max-height:70vh;max-width:960px;overflow-y:auto;',
        'padding:0.75rem 1rem;',
        'scrollbar-width:thin;'
      ].join('');
      overlay.appendChild(grid);

      let firstSelected = null;
      const frag = document.createDocumentFragment();
      items.forEach(({ label, value, selected }) => {
        const btn = document.createElement('button');
        btn.textContent = label;
        btn.dataset.value = value;
        if (selected) btn.dataset.selected = 'true';
        btn.style.cssText = [
          'min-width:110px;padding:0.65rem 1.1rem;',
          'border-radius:999px;border:2px solid ',
          selected ? 'var(--accent-red)' : 'rgba(255,255,255,0.2)',
          ';background:',
          selected ? 'rgba(229,9,20,0.28)' : 'rgba(255,255,255,0.08)',
          ';color:#fff;font-size:0.95rem;font-weight:',
          selected ? '800' : '500',
          ';cursor:pointer;outline:none;'
        ].join('');

        // Click handler — tv.js triggers this via OK button
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          hideTVOverlay();
          onSelect(parseInt(btn.dataset.value));
        });

        frag.appendChild(btn);
        if (selected && !firstSelected) firstSelected = btn;
      });
      grid.appendChild(frag);

      // Show overlay immediately (sin opacity transition que provoca lag sobre video)
      overlay.style.display = 'flex';
      overlay.style.pointerEvents = 'all';
      const targetBtn = firstSelected || grid.querySelector('button');
      if (targetBtn) {
        targetBtn.focus({ preventScroll: true });
        targetBtn.scrollIntoView({ block: 'nearest', behavior: 'auto' });
      }

      // Close on Escape / Back (keyCode 4)
      const onKey = (e) => {
        if (e.keyCode === 4 || e.key === 'Escape' || e.key === 'Backspace') {
          e.preventDefault();
          e.stopPropagation();
          hideTVOverlay();
        }
      };
      document.addEventListener('keydown', onKey, true);
      overlay._closeKeyHandler = onKey;
    };

    const hideTVOverlay = () => {
      const overlay = _tvOverlay;
      if (!overlay) return;
      overlay.style.display = 'none';
      overlay.style.pointerEvents = 'none';
      if (overlay._closeKeyHandler) {
        document.removeEventListener('keydown', overlay._closeKeyHandler, true);
        overlay._closeKeyHandler = null;
      }
      if (overlay._returnFocusEl) {
        overlay._returnFocusEl.focus({ preventScroll: true });
        overlay._returnFocusEl = null;
      }
    };
    window.__cvHideEpOverlay = hideTVOverlay;

    // ── Wire season trigger ───────────────────────────────────────────────────
    seasonTrig.setAttribute('tabindex', '0');
    seasonTrig.setAttribute('role', 'button');

    seasonTrig.addEventListener('click', (e) => {
      // Only intercept in TV mode (puntero clicks still allowed)
      e.stopPropagation();
      const items = seasons.map(s => ({
        label: `Temporada ${s.season_number}`,
        value: s.season_number,
        selected: s.season_number === currentSeason()
      }));
      getOverlay()._returnFocusEl = seasonTrig;
      showTVOverlay('Selecciona Temporada', items, (val) => {
        // Update hidden input + display
        seasonInput.value = val;
        seasonDisp.textContent = `Temporada ${val}`;
        // Rebuild episode list for the new season
        const sData = seasons.find(s => s.season_number === val);
        const epCount = sData ? sData.episode_count : 24;
        epInput.value = 1;
        epDisp.textContent = 'Episodio 1';
        // Reflect in the existing menu (for puntero mode)
        const epMenu = document.getElementById('episode-menu');
        if (epMenu) {
          epMenu.innerHTML = Array.from({ length: epCount }, (_, i) => i + 1)
            .map(ep => `<div class="cine-select-option${ep === 1 ? ' selected' : ''}" data-value="${ep}">Episodio ${ep}</div>`)
            .join('');
        }
        const seasonMenu = document.getElementById('season-menu');
        seasonMenu?.querySelectorAll('.cine-select-option').forEach(o => {
          o.classList.toggle('selected', parseInt(o.dataset.value) === val);
        });
        showToast(`Temporada ${val} seleccionada — elige el episodio`, 'info');
        // Mover foco al selector de episodio para agilizar en TV
        requestAnimationFrame(() => epTrig.focus({ preventScroll: true }));
      });
    });

    // ── Wire episode trigger ──────────────────────────────────────────────────
    epTrig.setAttribute('tabindex', '0');
    epTrig.setAttribute('role', 'button');

    epTrig.addEventListener('click', (e) => {
      e.stopPropagation();
      const sData = seasons.find(s => s.season_number === currentSeason());
      const epCount = sData ? sData.episode_count : 24;
      const curEp = currentEpisode();
      const items = Array.from({ length: epCount }, (_, i) => ({
        label: `Episodio ${i + 1}`,
        value: i + 1,
        selected: (i + 1) === curEp
      }));
      getOverlay()._returnFocusEl = epTrig;
      showTVOverlay('Selecciona Episodio', items, (val) => {
        selectAndPlay(currentSeason(), val);
        showToast(`Cargando Temporada ${currentSeason()} · Episodio ${val}`, 'info');
        requestAnimationFrame(() => epTrig.focus({ preventScroll: true }));
      });
    });

    // ── Episode Picker Modal (Explorar Capítulos) — TV D-Pad ─────────────────
    if (!modal) return;

    const makeModalNavigable = () => {
      const pills = Array.from(modal.querySelectorAll('.ep-season-pill'));
      const cards = Array.from(modal.querySelectorAll('.ep-card'));
      const cols  = Math.max(Math.round((modal.querySelector('#ep-modal-grid')?.offsetWidth || 600) / 130), 2);

      pills.forEach(p => { if (!p.hasAttribute('tabindex')) p.setAttribute('tabindex', '0'); });
      cards.forEach(c => { if (!c.hasAttribute('tabindex')) c.setAttribute('tabindex', '0'); });

      // Keydown on pills (tv.js handles OK→click, we only handle arrows + down)
      pills.forEach((pill, i) => {
        if (pill._tvModal) return;
        pill._tvModal = true;
        pill.addEventListener('keydown', (e) => {
          if (e.keyCode === 22 || e.key === 'ArrowRight') { e.preventDefault(); pills[i+1]?.focus(); }
          else if (e.keyCode === 21 || e.key === 'ArrowLeft') { e.preventDefault(); pills[i-1]?.focus(); }
          else if (e.keyCode === 20 || e.key === 'ArrowDown') { e.preventDefault(); cards[0]?.focus(); }
        });
        pill.addEventListener('click', () => {
          setTimeout(() => { makeModalNavigable(); cards[0]?.focus(); }, 120);
        });
      });

      // Keydown on ep-cards
      cards.forEach((card, i) => {
        if (card._tvModal) return;
        card._tvModal = true;
        card.addEventListener('keydown', (e) => {
          if (e.keyCode === 22 || e.key === 'ArrowRight')     { e.preventDefault(); cards[i+1]?.focus(); }
          else if (e.keyCode === 21 || e.key === 'ArrowLeft') { e.preventDefault(); cards[i-1]?.focus(); }
          else if (e.keyCode === 20 || e.key === 'ArrowDown') { e.preventDefault(); cards[i+cols]?.focus(); }
          else if (e.keyCode === 19 || e.key === 'ArrowUp') {
            e.preventDefault();
            if (i < cols) pills[0]?.focus();
            else cards[i-cols]?.focus();
          } else if (e.keyCode === 4 || e.key === 'Escape') {
            e.preventDefault();
            modal.classList.remove('open');
            modal.setAttribute('aria-hidden', 'true');
            document.getElementById('open-ep-drawer-btn')?.focus();
          }
        });
      });
    };

    const openBtn = document.getElementById('open-ep-drawer-btn');
    openBtn?.addEventListener('click', () => {
      setTimeout(() => {
        makeModalNavigable();
        (modal.querySelector('.ep-season-pill.active') || modal.querySelector('.ep-season-pill'))?.focus();
      }, 180);
    });

    if (modalTabs) {
      modalTabs.addEventListener('click', () => {
        setTimeout(() => { makeModalNavigable(); modal.querySelector('.ep-card')?.focus(); }, 120);
      });
    }
  }

  renderMeta() {
    const title    = this.mediaDetails.title || this.mediaDetails.name;
    const year     = formatYear(this.mediaDetails.release_date || this.mediaDetails.first_air_date);
    const rating   = formatRating(this.mediaDetails.vote_average);
    const overview = this.mediaDetails.overview || 'Sin sinopsis disponible.';

    const elTitle    = document.getElementById('watch-meta-title');
    const elYear     = document.getElementById('watch-meta-year');
    const elRating   = document.getElementById('watch-meta-rating');
    const elOverview = document.getElementById('watch-meta-overview');
    const elMoreInfo = document.getElementById('watch-more-info-link');

    if (elTitle)    elTitle.textContent    = title;
    if (elYear)     elYear.textContent     = year;
    if (elRating)   elRating.textContent   = `★ ${rating}`;
    if (elOverview) elOverview.textContent = overview;
    if (elMoreInfo) {
      elMoreInfo.setAttribute('href', `info.html?id=${this.mediaId}&type=${this.mediaType}`);
    }
  }

  // ── Sidebar ────────────────────────────────────────────────────────────────
  renderSidebar() {
    // Eliminar el panel de "Clips y Trailers"
    const videosPanel = document.getElementById('watch-videos-list');
    if (videosPanel) {
      const parentCard = videosPanel.closest('div[style]');
      if (parentCard) parentCard.style.display = 'none';
    }

    // Cargar proveedores y reparto
    this.loadWatchProviders();
    this.loadTopCast();
  }

  async loadWatchProviders() {
    const container = document.getElementById('watch-providers-container');
    if (!container) return;

    try {
      const providers = await (this.mediaType === 'movie'
        ? api.getMovieWatchProviders(this.mediaId)
        : api.getTVWatchProviders(this.mediaId));

      const es = providers && providers.ES ? providers.ES : null;

      if (!es || (!es.flatrate && !es.buy && !es.rent)) {
        container.innerHTML = `<p style="font-size:0.85rem;color:var(--text-muted);">No hay proveedores disponibles para tu región.</p>`;
        return;
      }

      const renderGroup = (label, list) => {
        if (!list || list.length === 0) return '';
        return `
          <div style="margin-bottom:0.75rem">
            <span style="font-size:0.72rem;text-transform:uppercase;color:var(--text-muted);font-weight:700;display:block;margin-bottom:0.35rem;">${label}</span>
            <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
              ${list.map(p => `
                <div style="display:flex;align-items:center;gap:0.4rem;background:rgba(255,255,255,0.04);padding:0.25rem 0.6rem;border-radius:var(--radius-sm);border:1px solid var(--border-subtle);">
                  <img src="${buildTMDBImageURL(p.logo_path, 'w92')}" alt="${p.provider_name}" loading="lazy" style="width:18px;height:18px;border-radius:3px;">
                  <span style="font-size:0.78rem;font-weight:600;">${p.provider_name}</span>
                </div>
              `).join('')}
            </div>
          </div>
        `;
      };

      container.innerHTML =
        renderGroup('Suscripción', es.flatrate) +
        renderGroup('Alquiler', es.rent) +
        renderGroup('Compra', es.buy);

    } catch (err) {
      container.innerHTML = `<p style="font-size:0.85rem;color:var(--text-muted);">Error al cargar proveedores.</p>`;
    }
  }

  async loadTopCast() {
    const list = document.getElementById('watch-cast-list');
    if (!list) return;

    try {
      const credits = await (this.mediaType === 'movie'
        ? api.getMovieCredits(this.mediaId)
        : api.getTVCredits(this.mediaId));

      if (!credits.cast || credits.cast.length === 0) {
        list.innerHTML = `<span style="color:var(--text-muted);font-size:0.85rem;">Información no disponible</span>`;
        return;
      }

      list.innerHTML = credits.cast.slice(0, 6).map(c => `
        <div style="display:flex;align-items:center;gap:0.75rem;margin-bottom:0.6rem;">
          <img src="${c.profile_path ? buildTMDBImageURL(c.profile_path, 'w92') : `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(c.name)}`}"
               alt="${c.name}"
               loading="lazy"
               style="width:32px;height:32px;border-radius:50%;object-fit:cover;flex-shrink:0;">
          <div style="line-height:1.2;overflow:hidden;">
            <p style="font-size:0.85rem;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${c.name}</p>
            <span style="font-size:0.72rem;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;">${c.character}</span>
          </div>
        </div>
      `).join('');

    } catch (err) {
      console.error(err);
    }
  }

  // ── Gestos y Picture-in-Picture (#53, #59) ─────────────────────────────────
  bindPiPAndGestures() {
    const wrapper = document.getElementById('vimeus-player-wrapper');
    const pipToggle = document.getElementById('pip-toggle-btn');
    const pipControls = document.getElementById('player-pip-controls');
    const pipRestore = document.getElementById('pip-restore');
    const pipClose = document.getElementById('pip-close');

    if (wrapper && pipToggle && pipControls && pipRestore && pipClose) {
      pipToggle.onclick = () => {
        wrapper.style.position = 'fixed';
        wrapper.style.bottom = '2rem';
        wrapper.style.right = '2rem';
        wrapper.style.width = '320px';
        wrapper.style.height = '180px';
        wrapper.style.zIndex = '9999';
        wrapper.style.boxShadow = '0 20px 50px rgba(0,0,0,0.9), 0 0 0 2px var(--accent-red)';
        pipControls.style.display = 'flex';
        showToast('Minimizando reproductor...', 'info');
      };

      const restorePlayer = () => {
        wrapper.style.position = '';
        wrapper.style.bottom = '';
        wrapper.style.right = '';
        wrapper.style.width = '';
        wrapper.style.height = '';
        wrapper.style.zIndex = '';
        wrapper.style.boxShadow = '';
        pipControls.style.display = 'none';
      };

      pipRestore.onclick = restorePlayer;
      pipClose.onclick = () => {
        restorePlayer();
        const iframe = document.getElementById('vimeus-iframe');
        if (iframe) iframe.src = 'about:blank';
        wrapper.parentNode.innerHTML = `<div style="aspect-ratio:16/9;width:100%;background:var(--bg-secondary);border-radius:var(--radius-lg);display:flex;align-items:center;justify-content:center;border:1px solid var(--border-subtle);"><p style="color:var(--text-secondary);">Reproducción cerrada.</p></div>`;
      };
    }


  }

  // ── Historial ──────────────────────────────────────────────────────────────
  async saveToWatchHistory() {
    if (!isSupabaseConfigured || !this.currentUser) return;
    try {
      const supabase = await getSupabase();
      if (!supabase) return;

      const userId = this.currentUser.id;
      const today  = new Date(); today.setHours(0,0,0,0);

      const { data: existing } = await supabase
        .from('watch_history')
        .select('id')
        .eq('user_id', userId)
        .eq('tmdb_id', this.mediaId)
        .eq('media_type', this.mediaType)
        .gte('watched_at', today.toISOString())
        .maybeSingle();

      if (existing) return;

      await supabase.from('watch_history').insert({
        user_id:    userId,
        tmdb_id:    this.mediaId,
        media_type: this.mediaType,
        title:      this.mediaDetails.title || this.mediaDetails.name,
        poster_path: this.mediaDetails.poster_path
      });
    } catch (err) {
      console.error('Error al registrar historial:', err);
    }
  }
}

// Inicializar
export const watchPageController = new WatchPageController();
const initWatch = async () => { await watchPageController.init(); };
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initWatch);
} else {
  initWatch();
}



