/* ═══ cineverse/js/tv.js ═══ */

/**
 * Optimización y Navegación Espacial (D-Pad / TV) para Smart TVs, Android TV y Móviles
 * Versión 5.0 — Foco automático, scroll horizontal en carruseles, Back nativo y Modo Negocio
 */

// ── Sonido de navegación Web Audio API (D-Pad) ──────────────────────────────
let _audioCtx = null;
function playNavSound(type = 'move') {
  try {
    // En TV desactivamos sonidos sintetizados por defecto para evitar bloqueos de AAudio/CPU en cada tecla
    if (document.documentElement.classList.contains('tv-mode')) return;
    if (localStorage.getItem('cineverse_tv_sounds') === 'false') return;
    if (!_audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) _audioCtx = new AudioCtx();
    }
    if (!_audioCtx) return;

    if (_audioCtx.state === 'suspended') {
      _audioCtx.resume().catch(() => {});
    }

    const osc = _audioCtx.createOscillator();
    const gain = _audioCtx.createGain();
    osc.connect(gain);
    gain.connect(_audioCtx.destination);

    if (type === 'move') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, _audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(760, _audioCtx.currentTime + 0.035);
      gain.gain.setValueAtTime(0.035, _audioCtx.currentTime);
      gain.gain.linearRampToValueAtTime(0.001, _audioCtx.currentTime + 0.04);
      osc.start();
      osc.stop(_audioCtx.currentTime + 0.045);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(580, _audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1120, _audioCtx.currentTime + 0.07);
      gain.gain.setValueAtTime(0.055, _audioCtx.currentTime);
      gain.gain.linearRampToValueAtTime(0.001, _audioCtx.currentTime + 0.075);
      osc.start();
      osc.stop(_audioCtx.currentTime + 0.08);
    }
  } catch (e) {}
}

// ── Screensaver para TV (Inactividad 5 min) ───────────────────────────────────
let _screensaverTimer = null;
let _screensaverEl = null;

function resetScreensaverTimer() {
  clearTimeout(_screensaverTimer);
  if (_screensaverEl) {
    _screensaverEl.style.opacity = '0';
    setTimeout(() => {
      if (_screensaverEl) {
        _screensaverEl.remove();
        _screensaverEl = null;
      }
    }, 400);
  }

  // En watch.html no activamos screensaver mientras se reproduce video
  if (window.location.pathname.includes('watch.html')) return;

  if (document.body && document.body.classList.contains('tv-mode')) {
    _screensaverTimer = setTimeout(showScreensaver, 300000);
  }
}

function showScreensaver() {
  if (_screensaverEl || window.location.pathname.includes('watch.html')) return;

  _screensaverEl = document.createElement('div');
  _screensaverEl.id = 'cv-tv-screensaver';
  _screensaverEl.style.cssText = `
    position: fixed; inset: 0; z-index: 999999;
    background: radial-gradient(circle at center, #14070a 0%, #000 75%);
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    color: #fff; font-family: var(--font-display, sans-serif);
    opacity: 0; transition: opacity 0.6s ease;
    cursor: auto; user-select: none;
  `;
  _screensaverEl.innerHTML = `
    <div style="text-align: center; animation: pulseScreensaver 4s infinite alternate ease-in-out;">
      <div style="font-size: 4rem; color: #E50914; font-weight: 900; letter-spacing: 0.15em; text-shadow: 0 0 35px rgba(229,9,20,0.65);">
        CINEVERSE
      </div>
      <p style="font-size: 1rem; color: #aaa; margin-top: 1rem; font-family: var(--font-ui, sans-serif); letter-spacing: 0.05em;">
        Presiona cualquier botón en el control para reanudar
      </p>
    </div>
  `;

  document.body.appendChild(_screensaverEl);
  requestAnimationFrame(() => {
    if (_screensaverEl) _screensaverEl.style.opacity = '1';
  });
}

['keydown', 'mousemove', 'click', 'touchstart'].forEach(evt => {
  window.addEventListener(evt, resetScreensaverTimer, { passive: true });
});

// ── Manejador universal de Botón Atrás (Android APK + TV Remote) ─────────────
window.__cvHandleNativeBack = function() {
  // 0. Si el Puntero TV está activo, cerrarlo primero
  if (window.__cvPointerActive && typeof window.__cvStopPointer === 'function') {
    window.__cvStopPointer();
    return true;
  }
  // 0.5 Si el selector TV de temporada/episodio o el modal de capítulos está abierto, cerrarlo
  const tvEpOverlay = document.getElementById('tv-ep-overlay');
  if (tvEpOverlay && tvEpOverlay.style.display === 'flex') {
    if (typeof window.__cvHideEpOverlay === 'function') window.__cvHideEpOverlay();
    return true;
  }
  const epPickerModal = document.getElementById('episode-picker-modal');
  if (epPickerModal && epPickerModal.classList.contains('open')) {
    epPickerModal.classList.remove('open');
    epPickerModal.setAttribute('aria-hidden', 'true');
    document.getElementById('open-ep-drawer-btn')?.focus({ preventScroll: true });
    return true;
  }
  // 1. Si hay salvapantallas, quitarlo
  if (_screensaverEl) {
    resetScreensaverTimer();
    return true;
  }
  // 2. Si está el menú móvil abierto, cerrarlo
  const mobileMenu = document.querySelector('.navbar__mobile-menu.active');
  if (mobileMenu) {
    mobileMenu.classList.remove('active');
    document.querySelector('.navbar__hamburger')?.classList.remove('active');
    document.body.classList.remove('menu-open');
    return true;
  }
  // 3. Si está activo el Modo Cine o Fullscreen TV del reproductor, salir y restaurar foco
  if (document.body.classList.contains('tv-player-fullscreen')) {
    document.body.classList.remove('tv-player-fullscreen');
    document.getElementById('player-fullscreen-btn')?.focus({ preventScroll: true });
    return true;
  }
  if (document.body.classList.contains('theater-mode')) {
    document.getElementById('theater-exit-btn')?.click();
    return true;
  }
  // 4. Si hay cualquier modal abierto, cerrarlo
  const openModal = document.querySelector('.modal.active, #cv-netflix-quick-modal, #cv-quick-modal, #cv-levelup-modal, #cv-update-modal, #cv-business-modal, .trailer-modal.active');
  if (openModal) {
    if (openModal.classList.contains('active')) {
      openModal.classList.remove('active');
    } else {
      openModal.remove();
    }
    return true;
  }
  // 5. En watch.html, salir limpio usando #player-back-btn para no quedar atrapado en el historial del iframe
  if (window.location.pathname.includes('watch.html')) {
    const backBtn = document.getElementById('player-back-btn');
    if (backBtn) {
      backBtn.click();
      return true;
    }
  }
  return false;
};

// ── Modal Rápido Estilo Netflix para TV (Play directo + Descripción opcional) ─
window.openNetflixQuickModal = function(item) {
  if (!item) return;
  document.getElementById('cv-netflix-quick-modal')?.remove();

  const type = item.media_type === 'tv' || item.first_air_date ? 'tv' : 'movie';
  const title = item.title || item.name || 'Título';
  const date = item.release_date || item.first_air_date || '';
  const year = date ? date.slice(0, 4) : '';
  const rating = item.vote_average ? Number(item.vote_average).toFixed(1) : 'N/A';
  const backdrop = item.backdrop_path
    ? `https://image.tmdb.org/t/p/w780${item.backdrop_path}`
    : (item.poster_path ? `https://image.tmdb.org/t/p/w342${item.poster_path}` : '');

  const watchUrl = type === 'tv'
    ? `watch.html?id=${item.id}&type=tv&season=1&episode=1`
    : `watch.html?id=${item.id}&type=movie`;
  const detailUrl = `${type === 'tv' ? 'serie' : 'movie'}.html?id=${item.id}`;

  const modal = document.createElement('div');
  modal.id = 'cv-netflix-quick-modal';
  modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,0.88);display:flex;align-items:center;justify-content:center;padding:1.5rem;';
  modal.innerHTML = `
    <div style="position:relative;width:100%;max-width:620px;background:#121218;border:1px solid rgba(255,255,255,0.14);border-radius:14px;overflow:hidden;">
      ${backdrop ? `<div style="height:220px;width:100%;background:#07070a url('${backdrop}') center/cover no-repeat;position:relative;"><div style="position:absolute;inset:0;background:linear-gradient(to top,#121218 5%,transparent 85%);"></div></div>` : ''}
      <div style="padding:1.25rem 1.5rem 1.5rem;">
        <div style="display:flex;align-items:center;gap:0.65rem;margin-bottom:0.4rem;font-size:0.85rem;color:#aaa;">
          <span style="background:#e50914;color:#fff;padding:2px 8px;border-radius:4px;font-weight:700;font-size:0.75rem;">${type === 'tv' ? 'SERIE' : 'PELÍCULA'}</span>
          ${year ? `<span>${year}</span>` : ''}
          <span style="color:#fbbf24;font-weight:700;">★ ${rating}</span>
        </div>
        <h2 style="margin:0 0 1.15rem;font-size:1.75rem;color:#fff;font-weight:800;line-height:1.15;">${title}</h2>
        <div style="display:flex;gap:0.75rem;flex-wrap:wrap;">
          <button id="cv-qm-play" style="flex:1;min-width:170px;background:#e50914;color:#fff;border:none;border-radius:8px;padding:0.85rem 1.25rem;font-size:1rem;font-weight:800;cursor:pointer;">
            ▶ Reproducir Ahora
          </button>
          <button id="cv-qm-info" style="flex:1;min-width:170px;background:rgba(255,255,255,0.12);color:#fff;border:1px solid rgba(255,255,255,0.2);border-radius:8px;padding:0.85rem 1.25rem;font-size:0.95rem;font-weight:600;cursor:pointer;">
            ℹ Ver Descripción
          </button>
          <button id="cv-qm-close" style="background:rgba(255,255,255,0.06);color:#ccc;border:1px solid rgba(255,255,255,0.12);border-radius:8px;padding:0.85rem 1rem;font-size:0.95rem;cursor:pointer;">
            ✕
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const playBtn = modal.querySelector('#cv-qm-play');
  const infoBtn = modal.querySelector('#cv-qm-info');
  const closeBtn = modal.querySelector('#cv-qm-close');

  playBtn.onclick = () => { window.location.href = watchUrl; };
  infoBtn.onclick = () => { window.location.href = detailUrl; };
  closeBtn.onclick = () => modal.remove();
  modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

  setTimeout(() => playBtn.focus(), 40);
};

// ── Detección de Televisión / TV Box ──────────────────────────────────────────
export function isTVDevice() {
  if (typeof window === 'undefined') return false;
  const ua = (navigator.userAgent || '').toLowerCase();

  if (ua.includes('electron')) return false;
  if (ua.includes('cineversemobile')) return false;
  if (ua.includes('cineversetv') || ua.includes('leanback') || ua.includes('googletv')) return true;

  const tvUAPatterns = [
    'smarttv', 'smart-tv', 'hbbtv', 'opera tv', 'tv safari',
    'tizen', 'webos', 'web0s', 'viera', 'netrangemmh',
    'google tv', 'androidtv', 'android tv',
    'appletv', 'apple tv', 'roku',
    'playstation', 'xbox', 'nintendo',
    'aftb', 'aftm', 'aftt', 'afts', 'aftba', 'aftk',
    'mibox', 'mi box', 'shield', 'nexus player', 'chromecast',
    'bravia', 'aquos', 'hisense', 'tcl'
  ];
  if (tvUAPatterns.some(p => ua.includes(p))) return true;

  if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
    return false;
  }

  const isLandscape = window.innerWidth > window.innerHeight;
  if (window.screen.width >= 1280 && window.screen.height >= 720 && isLandscape) {
    if (window.matchMedia && (window.matchMedia('(pointer: none)').matches || window.matchMedia('(hover: hover) and (pointer: coarse)').matches)) {
      return true;
    }
  }

  return false;
}

// ── Modo Negocio / Sala de Espera (Kiosko Limpio) ────────────────────────────
export function isBusinessModeEnabled() {
  try {
    return localStorage.getItem('cineverse_business_mode') === 'true';
  } catch {
    return false;
  }
}

export function applyBusinessMode() {
  const enabled = isBusinessModeEnabled();
  if (enabled) {
    document.documentElement.classList.add('business-mode');
    document.body.classList.add('business-mode');
    requestWakeLock();
  } else {
    document.documentElement.classList.remove('business-mode');
    document.body.classList.remove('business-mode');
  }
}

window.toggleBusinessMode = function() {
  const next = !isBusinessModeEnabled();
  try {
    localStorage.setItem('cineverse_business_mode', next ? 'true' : 'false');
  } catch {}
  applyBusinessMode();
  return next;
};

async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator && navigator.wakeLock?.request) {
      await navigator.wakeLock.request('screen');
    }
  } catch {}
}

// ── Activar modo TV ──────────────────────────────────────────────────────────
export function initTVMode() {
  const isTV = isTVDevice();

  if (isTV) {
    document.documentElement.classList.add('tv-mode');
    document.body.classList.add('tv-mode');
    console.log('[CineVerse TV] Modo TV y optimizaciones 60FPS activadas.');
    applyTVPerformanceOptimizations();
    requestWakeLock();
  }

  applyBusinessMode();
  setupFocusableElements();
  setupSpatialNavigation(isTV);

  if (isTV) {
    setTimeout(focusInitialElement, 450);
    setTimeout(focusInitialElement, 1500);
  }
}

function focusInitialElement() {
  if (document.activeElement && document.activeElement !== document.body && document.activeElement.tagName !== 'BODY') return;
  const preferred = document.querySelector(
    '#player-play-tap-btn, #btn-watch-action, .hero__slide.active .hero__actions .btn--primary, .detail-actions .btn--primary, #watch-btn, .server-tab.active, .movie-card, .navbar__link--active, .navbar__link'
  );
  if (preferred && typeof preferred.focus === 'function') {
    preferred.focus({ preventScroll: true });
  }
}

function applyTVPerformanceOptimizations() {
  if (document.getElementById('tv-perf-overrides')) return;

  const style = document.createElement('style');
  style.id = 'tv-perf-overrides';
  style.textContent = `
    html.tv-mode, .tv-mode * {
      scroll-behavior: auto !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
    }

    /* Desactivar animaciones infinitas, shimmer, grain y sombras pesadas que ahogan la GPU de Fire TV */
    .tv-mode .hero__grain,
    .tv-mode .page-transition-overlay {
      display: none !important;
    }

    .tv-mode .movie-card,
    .tv-mode .carousel-section__track,
    .tv-mode .hero,
    .tv-mode .navbar,
    .tv-mode .btn,
    .tv-mode .shimmer,
    .tv-mode .animate-pulse-glow,
    .tv-mode .animate-float {
      box-shadow: none !important;
      animation: none !important;
      filter: none !important;
    }

    /* Ocultar capa compleja de hover en tarjetas (cientos de nodos invisibles en TV) */
    .tv-mode .movie-card__hover-content {
      display: none !important;
    }

    .tv-mode *, .tv-mode *::before, .tv-mode *::after {
      transition-duration: 0ms !important;
    }

    .tv-mode .movie-card {
      contain: layout style paint;
      transition: none !important;
    }

    /* Hero Inicio (Foto 1 Netflix): Sin descripción ni tagline; botón Reproducir blanco + Más info gris */
    .tv-mode .hero__overview,
    .tv-mode .hero__tagline {
      display: none !important;
    }
    .tv-mode .hero__actions .btn--primary {
      background: #ffffff !important;
      color: #000000 !important;
      font-weight: 800 !important;
      border-radius: 999px !important;
      padding: 0.65rem 1.75rem !important;
    }
    .tv-mode .hero__actions .btn--outline {
      background: rgba(109, 109, 110, 0.72) !important;
      color: #ffffff !important;
      border: none !important;
      border-radius: 999px !important;
      padding: 0.65rem 1.5rem !important;
    }

    /* ══ DETAIL PAGE — Estilo Netflix "Más Info" (Foto 2) ══
       Layout: backdrop ocupa TODA la pantalla de fondo, panel de info pegado
       a la izquierda: título grande, año·género·duración·badges, 3-líneas sinopsis,
       iconos de acción pequeños, botón ▶ Reproducir ancho blanco, lista de opciones */

    /* Fondo / Hero: ocupa la pantalla entera */
    .tv-mode .detail-hero {
      position: fixed !important;
      inset: 0 !important;
      height: 100vh !important;
      min-height: 100vh !important;
      max-height: 100vh !important;
      z-index: 0 !important;
      border-radius: 0 !important;
    }
    .tv-mode .detail-hero::after {
      content: '' !important;
      position: absolute !important;
      inset: 0 !important;
      background: linear-gradient(to right, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.75) 50%, rgba(0,0,0,0.25) 100%) !important;
      z-index: 1 !important;
    }

    /* Contenedor raíz ocupa toda la pantalla, sin scroll */
    .tv-mode .detail-root-container {
      position: relative !important;
      z-index: 2 !important;
      margin-top: 0 !important;
      padding: 0 !important;
      height: 100vh !important;
      max-height: 100vh !important;
      overflow: hidden !important;
      display: flex !important;
      flex-direction: column !important;
      justify-content: center !important;
    }

    /* Layout interior: panel izquierdo estrecho con toda la info */
    .tv-mode .grid--details {
      display: flex !important;
      flex-direction: row !important;
      align-items: flex-start !important;
      gap: 0 !important;
      padding: 0 3.5rem !important;
      max-width: 55% !important;
    }

    /* Columna derecha (poster) desaparece — backdrop ya es el fondo */
    .tv-mode .grid--details > div:first-child {
      display: none !important;
    }

    /* Columna izquierda (info) ocupa todo el ancho del panel */
    .tv-mode .grid--details > div:last-child {
      flex: 1 !important;
      display: flex !important;
      flex-direction: column !important;
      gap: 0.4rem !important;
    }

    /* Ocultar elementos que Netflix no muestra en "Más info" */
    .tv-mode .detail-poster,
    .tv-mode #rating-ring-container,
    .tv-mode #streaming-providers,
    .tv-mode #cast-section,
    .tv-mode #crew-section,
    .tv-mode .detail-tagline,
    .tv-mode .premium-expiry-banner {
      display: none !important;
    }

    /* Título grande — estilo Netflix */
    .tv-mode .detail-title {
      font-size: 2.6rem !important;
      font-weight: 900 !important;
      line-height: 1.1 !important;
      margin: 0 0 0.3rem !important;
      color: #fff !important;
      text-shadow: 0 2px 8px rgba(0,0,0,0.6) !important;
    }

    /* Meta: año · género · duración · badges — fila horizontal */
    .tv-mode .detail-root-container .flex--wrap {
      flex-wrap: nowrap !important;
      gap: 0.4rem !important;
      font-size: 0.82rem !important;
      color: #ccc !important;
      margin-bottom: 0.5rem !important;
      align-items: center !important;
    }

    /* Ocultar header de sinopsis h3 en detalle — TV no lo necesita */
    .tv-mode .detail-root-container h3 {
      display: none !important;
    }
    /* Mantener el texto de sinopsis pero sin h3 */
    .tv-mode .detail-overview {
      -webkit-line-clamp: 3 !important;
      display: -webkit-box !important;
      -webkit-box-orient: vertical !important;
      overflow: hidden !important;
      font-size: 0.88rem !important;
      line-height: 1.4 !important;
      color: #ddd !important;
      margin: 0 0 0.75rem !important;
      max-width: 100% !important;
    }

    /* Bloque de acciones: botón Reproducir grande + opciones como lista Netflix */
    .tv-mode #user-actions-container {
      display: flex !important;
      flex-direction: column !important;
      gap: 0.4rem !important;
      flex-wrap: nowrap !important;
    }

    /* Botón ▶ Reproducir — ancho, blanco, como Netflix */
    .tv-mode #user-actions-container .btn--primary,
    .tv-mode #btn-watch-movie,
    .tv-mode #btn-watch-serie {
      background: #ffffff !important;
      color: #000000 !important;
      font-weight: 800 !important;
      font-size: 1rem !important;
      padding: 0.7rem 1.2rem !important;
      border-radius: 4px !important;
      width: 100% !important;
      text-align: left !important;
      border: none !important;
      display: flex !important;
      align-items: center !important;
      gap: 0.5rem !important;
    }

    /* Botón trailer/secundario — fila oscura semitransparente */
    .tv-mode #user-actions-container .btn--secondary,
    .tv-mode #btn-watch-trailer {
      background: rgba(109,109,110,0.6) !important;
      color: #fff !important;
      font-size: 0.88rem !important;
      padding: 0.6rem 1.2rem !important;
      border-radius: 4px !important;
      width: 100% !important;
      text-align: left !important;
      border: none !important;
      display: flex !important;
      align-items: center !important;
      gap: 0.5rem !important;
    }

    /* Ocultar botones de favoritos/watchlist/rating en TV (como Netflix) */
    .tv-mode #btn-fav,
    .tv-mode #btn-watchlist,
    .tv-mode #btn-history,
    .tv-mode #btn-rate,
    .tv-mode #user-actions-container .grid--2 {
      display: none !important;
    }

    /* ══ WATCH.HTML — Reproductor ancho completo y controles compactos en TV (960x540) ══ */
    body.tv-mode:has(.watch-container) {
      padding-top: 52px !important;
    }
    .tv-mode #player-back-btn {
      width: auto !important;
      height: auto !important;
      min-width: auto !important;
      padding: 0.3rem 0.85rem !important;
      border-radius: 999px !important;
      font-size: 0.78rem !important;
      font-weight: 700 !important;
      white-space: nowrap !important;
      overflow: visible !important;
    }
    .tv-mode .watch-container {
      padding: 0.25rem 0.85rem 0.4rem !important;
      max-width: 100% !important;
      margin-top: 0 !important;
      box-sizing: border-box !important;
    }
    .tv-mode .watch-layout {
      grid-template-columns: 1fr !important;
      gap: 0.4rem !important;
    }
    .tv-mode .watch-sidebar,
    .tv-mode #wvc-cast-bar {
      display: none !important;
    }
    .tv-mode .player-servers-header {
      padding: 0 !important;
      gap: 0 !important;
      margin-bottom: 0.3rem !important;
      flex-direction: column !important;
      align-items: stretch !important;
      overflow: visible !important;
      box-shadow: none !important;
      background: #111116 !important;
    }
    .tv-mode .player-servers-list,
    .tv-mode .player-quick-actions {
      gap: 0.25rem !important;
      flex-wrap: nowrap !important;
      padding: 0.25rem 0.4rem !important;
    }
    .tv-mode .servers-label,
    .tv-mode .server-tab__badge {
      display: none !important;
    }
    .tv-mode .server-tab {
      padding: 0.22rem 0.48rem !important;
      font-size: 0.68rem !important;
      min-height: 1.75rem !important;
      white-space: nowrap !important;
      transition: none !important;
      box-shadow: none !important;
    }
    .tv-mode .vimeus-player-wrap,
    .tv-mode #vimeus-player-wrapper {
      height: calc(100vh - 130px) !important;
      max-height: calc(100vh - 130px) !important;
      aspect-ratio: auto !important;
      border-radius: 0 !important;
      overflow: visible !important;
      border: none !important;
      box-shadow: none !important;
      transition: none !important;
    }

    /* Pantalla completa TV real SIN position:fixed (evita que WebView destruya el SurfaceView y ponga pantalla negra) */
    body.tv-player-fullscreen {
      padding: 0 !important;
      margin: 0 !important;
      overflow: hidden !important;
    }
    body.tv-player-fullscreen .navbar,
    body.tv-player-fullscreen .player-servers-header,
    body.tv-player-fullscreen .watch-meta-box,
    body.tv-player-fullscreen .watch-sidebar,
    body.tv-player-fullscreen .watch-layout > *:not(.watch-main),
    body.tv-player-fullscreen #wvc-cast-bar,
    body.tv-player-fullscreen #episode-bar-root {
      display: none !important;
    }
    body.tv-player-fullscreen .watch-container,
    body.tv-player-fullscreen .watch-layout,
    body.tv-player-fullscreen .watch-main,
    body.tv-player-fullscreen #player-area-root {
      padding: 0 !important;
      margin: 0 !important;
      width: 100vw !important;
      max-width: 100vw !important;
    }
    body.tv-player-fullscreen .vimeus-player-wrap,
    body.tv-player-fullscreen #vimeus-player-wrapper {
      position: relative !important;
      width: 100vw !important;
      height: 100vh !important;
      max-height: 100vh !important;
      aspect-ratio: auto !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      transition: none !important;
    }
    /* El cursor dot siempre encima del wrapper fullscreen */
    #cv-tv-pointer-dot {
      z-index: 2147483647 !important;
      pointer-events: none !important;
    }
    /* Acelerar grillas de Películas / Series / Anime / Estrenos en TV */
    .tv-mode .movies-grid,
    .tv-mode .catalog-grid,
    .tv-mode .search-results-grid {
      contain: layout style;
    }

    /* Carruseles ultra fluidos en Fire TV (sin mask-image ni hover-content ni scale pesado) */
    .tv-mode .carousel-section {
      margin-bottom: 2rem !important;
      content-visibility: auto !important;
      contain-intrinsic-size: 260px !important;
    }
    .tv-mode .carousel-section__viewport {
      -webkit-mask-image: none !important;
      mask-image: none !important;
      scroll-behavior: auto !important;
      overflow-x: scroll !important;
      overflow-y: hidden !important;
      /* Aceleración GPU para el scroll del carrusel */
      -webkit-overflow-scrolling: touch !important;
      will-change: scroll-position !important;
      transform: translateZ(0) !important;
    }
    .tv-mode .carousel-section__item {
      transition: none !important;
    }
    .tv-mode .movie-card__hover-content,
    .tv-mode .movie-card__rating,
    .tv-mode .carousel-section__nav {
      display: none !important;
    }

    /* Scroll de página TV ultrafluid — sin momentum iOS que causa lag */
    .tv-mode body {
      overscroll-behavior: none !important;
    }
    .tv-mode main {
      overscroll-behavior: none !important;
    }

    /* ══ INFO.HTML — Estilo Netflix "Más Info" (Foto 2) ══ */
    .tv-mode .info-hero {
      position: fixed !important;
      inset: 0 !important;
      height: 100vh !important;
      min-height: 100vh !important;
      z-index: 0 !important;
    }
    .tv-mode .info-hero__overlay {
      background: linear-gradient(to right, rgba(0,0,0,0.94) 0%, rgba(0,0,0,0.78) 48%, rgba(0,0,0,0.22) 100%) !important;
    }
    .tv-mode main.container {
      margin-top: 0 !important;
      padding: 68px 3rem 1.5rem !important;
      position: relative !important;
      z-index: 2 !important;
      max-width: 100% !important;
    }
    .tv-mode .back-btn,
    .tv-mode .info-poster-wrap,
    .tv-mode .info-rating-block,
    .tv-mode .info-tagline,
    .tv-mode .info-section-title,
    .tv-mode #info-cast-grid,
    .tv-mode #info-crew-table,
    .tv-mode #info-providers,
    .tv-mode #info-trailer-section,
    .tv-mode .info-sidebar-actions > div,
    .tv-mode .info-sidebar-actions > a,
    .tv-mode #btn-fav,
    .tv-mode #btn-watchlist,
    .tv-mode #btn-history,
    .tv-mode #btn-rate,
    .tv-mode #btn-share,
    .tv-mode .adsterra-banner,
    .tv-mode footer,
    .tv-mode .footer {
      display: none !important;
    }
    .tv-mode .info-card {
      background: transparent !important;
      border: none !important;
      margin: 0 !important;
      max-width: 58% !important;
      overflow: visible !important;
    }
    .tv-mode .info-layout {
      display: flex !important;
      flex-direction: column-reverse !important;
      gap: 0.75rem !important;
    }
    .tv-mode .info-sidebar {
      background: transparent !important;
      border: none !important;
      padding: 0 !important;
      width: 100% !important;
    }
    .tv-mode .info-sidebar-actions {
      margin-top: 0 !important;
      gap: 0.5rem !important;
      max-width: 340px !important;
    }
    .tv-mode .info-main {
      padding: 0 !important;
      gap: 0.55rem !important;
    }
    .tv-mode .info-main > div:nth-child(n+3) {
      display: none !important;
    }
    .tv-mode .info-title {
      font-size: 2.3rem !important;
      font-weight: 900 !important;
      line-height: 1.08 !important;
      margin: 0 !important;
      color: #fff !important;
    }
    .tv-mode .info-meta-row {
      margin-top: 0.35rem !important;
      font-size: 0.84rem !important;
      color: #ccc !important;
    }
    .tv-mode .info-genres {
      margin-top: 0.45rem !important;
      gap: 0.35rem !important;
    }
    .tv-mode .info-genres .pill {
      font-size: 0.72rem !important;
      padding: 0.2rem 0.6rem !important;
    }
    .tv-mode .info-overview {
      -webkit-line-clamp: 3 !important;
      display: -webkit-box !important;
      -webkit-box-orient: vertical !important;
      overflow: hidden !important;
      font-size: 0.88rem !important;
      line-height: 1.4 !important;
      color: #e2e2e2 !important;
      margin: 0.25rem 0 0 !important;
    }
    .tv-mode .action-btn-primary {
      background: #ffffff !important;
      color: #000000 !important;
      font-weight: 800 !important;
      font-size: 0.98rem !important;
      padding: 0.7rem 1.25rem !important;
      border-radius: 6px !important;
      justify-content: flex-start !important;
      box-shadow: none !important;
    }
    .tv-mode .action-btn-trailer {
      background: rgba(109, 109, 110, 0.55) !important;
      color: #ffffff !important;
      border: none !important;
      font-size: 0.88rem !important;
      padding: 0.6rem 1.25rem !important;
      border-radius: 6px !important;
      justify-content: flex-start !important;
    }

    .tv-mode .movie-card:hover {
      transform: none !important;
    }

    /* Foco nítido sin box-shadow gaussiano costoso */
    .tv-mode :focus,
    .tv-mode :focus-visible,
    .tv-mode .dpad-focused {
      outline: 3.5px solid #e50914 !important;
      outline-offset: 3px !important;
      border-radius: 8px !important;
    }

    .tv-mode .movie-card:focus,
    .tv-mode .movie-card:focus-visible {
      z-index: 20 !important;
    }

    .tv-mode .navbar {
      height: 52px !important;
      background: linear-gradient(to bottom, rgba(7,7,10,0.88) 0%, rgba(7,7,10,0.4) 70%, transparent 100%) !important;
      border-bottom: none !important;
    }
    .tv-mode .navbar__container {
      padding: 0 1.35rem !important;
      gap: 0.75rem !important;
    }
    .tv-mode .tv-nav-left {
      display: flex !important;
      align-items: center !important;
      gap: 0.45rem !important;
      order: 1 !important;
      flex-shrink: 0 !important;
    }
    .tv-mode .tv-nav-user {
      display: inline-flex !important;
      align-items: center !important;
      gap: 0.4rem !important;
      text-decoration: none !important;
      color: #fff !important;
      padding: 2px 6px 2px 2px !important;
      border-radius: 999px !important;
    }
    .tv-mode .tv-nav-avatar {
      width: 28px !important;
      height: 28px !important;
      border-radius: 50% !important;
      background: linear-gradient(135deg, #e50914 0%, #991b1b 100%) !important;
      color: #fff !important;
      font-weight: 800 !important;
      font-size: 0.8rem !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      border: 1.5px solid rgba(255,255,255,0.45) !important;
    }
    .tv-mode .tv-nav-greeting {
      display: flex !important;
      flex-direction: column !important;
      line-height: 1.05 !important;
    }
    .tv-mode .tv-nav-greeting small {
      font-size: 0.58rem !important;
      color: rgba(255,255,255,0.68) !important;
    }
    .tv-mode .tv-nav-greeting strong {
      font-size: 0.72rem !important;
      font-weight: 700 !important;
      color: #fff !important;
    }
    .tv-mode .tv-nav-icon {
      width: 28px !important;
      height: 28px !important;
      border-radius: 50% !important;
      background: rgba(18,18,24,0.82) !important;
      border: 1px solid rgba(255,255,255,0.16) !important;
      color: #fff !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      text-decoration: none !important;
    }
    .tv-mode .navbar__menu {
      display: flex !important;
      order: 2 !important;
      margin: 0 auto !important;
      gap: 0.15rem !important;
      background: rgba(16,16,22,0.88) !important;
      border: 1px solid rgba(255,255,255,0.15) !important;
      border-radius: 999px !important;
      padding: 3px 5px !important;
    }
    .tv-mode .navbar__link {
      font-size: 0.72rem !important;
      padding: 0.28rem 0.65rem !important;
      border-radius: 999px !important;
      color: rgba(255,255,255,0.82) !important;
      gap: 0.3rem !important;
      white-space: nowrap !important;
    }
    .tv-mode .navbar__link svg {
      width: 13px !important;
      height: 13px !important;
    }
    .tv-mode .navbar__link::after {
      display: none !important;
    }
    .tv-mode .navbar__link--active {
      background: #ffffff !important;
      color: #09090d !important;
      font-weight: 800 !important;
    }
    .tv-mode .navbar__link--active svg {
      stroke: #09090d !important;
      color: #09090d !important;
    }
    .tv-mode .navbar__logo {
      order: 3 !important;
      font-size: 1.35rem !important;
      flex-shrink: 0 !important;
    }
    .tv-mode .navbar__actions {
      display: none !important;
    }
    .tv-mode .navbar__hamburger { display: none !important; }
    .tv-mode .btn, .tv-mode button { min-height: 2rem !important; }
    .tv-mode .bottom-nav { display: none !important; }

    /* En watch.html restauramos el botón Volver en navbar */
    body.tv-mode .navbar__container:has(#player-back-btn) .tv-nav-left,
    body.tv-mode .navbar__container:has(#player-back-btn) .navbar__actions {
      display: flex !important;
    }

    /* ══ HERO (Inicio) — Compacto arriba con Widget "Para ti hoy" y Top 10 visible abajo ══ */
    .tv-mode .hero {
      height: 315px !important;
      min-height: 315px !important;
      max-height: 315px !important;
      position: relative !important;
    }
    .tv-mode .hero__slide:not(.active) {
      display: none !important;
    }
    .tv-mode .hero__backdrop {
      height: 100% !important;
      transform: none !important;
      filter: brightness(0.82) !important;
      object-position: center 20% !important;
    }
    .tv-mode .hero__overlay {
      background:
        linear-gradient(to top, #07070a 0%, rgba(7,7,10,0.45) 38%, rgba(7,7,10,0.08) 100%),
        linear-gradient(to right, rgba(7,7,10,0.92) 0%, rgba(7,7,10,0.55) 42%, rgba(7,7,10,0.08) 100%) !important;
    }
    .tv-mode .hero__container {
      padding: 0 1.4rem !important;
      max-width: 100% !important;
    }
    .tv-mode .hero__content {
      position: absolute !important;
      top: 66px !important;
      bottom: auto !important;
      left: 0 !important;
      padding: 0 1.4rem !important;
      max-width: 56% !important;
    }
    .tv-mode .hero__badge,
    .tv-mode .hero__title,
    .tv-mode .hero__tagline,
    .tv-mode .hero__meta,
    .tv-mode .hero__overview,
    .tv-mode .hero__actions {
      opacity: 1 !important;
      visibility: visible !important;
      transform: none !important;
    }
    .tv-mode .hero__badge,
    .tv-mode .hero__tagline {
      display: none !important;
    }
    .tv-mode .hero__title {
      font-size: 1.85rem !important;
      font-weight: 900 !important;
      margin: 0 0 0.2rem !important;
      line-height: 1.04 !important;
      text-transform: uppercase !important;
      max-width: 100% !important;
      white-space: nowrap !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
    }
    .tv-mode .hero__meta {
      font-size: 0.72rem !important;
      color: #d4d4d8 !important;
      margin-bottom: 0.35rem !important;
      display: flex !important;
      gap: 0.35rem !important;
      align-items: center !important;
    }
    .tv-mode .hero__meta-rating {
      background: transparent !important;
      border: none !important;
      padding: 0 !important;
      color: #facc15 !important;
      font-weight: 800 !important;
    }
    .tv-mode .hero__overview {
      display: -webkit-box !important;
      -webkit-line-clamp: 2 !important;
      -webkit-box-orient: vertical !important;
      overflow: hidden !important;
      font-size: 0.72rem !important;
      line-height: 1.32 !important;
      color: rgba(255,255,255,0.82) !important;
      margin: 0 0 0.6rem !important;
      max-width: 440px !important;
    }
    .tv-mode .hero__actions {
      display: flex !important;
      flex-direction: row !important;
      gap: 0.5rem !important;
      align-items: center !important;
    }
    .tv-mode .hero__actions .btn--primary {
      background: #ffffff !important;
      color: #09090d !important;
      font-weight: 800 !important;
      font-size: 0.78rem !important;
      border-radius: 999px !important;
      padding: 0.4rem 1.05rem !important;
      border: none !important;
      min-height: 2rem !important;
    }
    .tv-mode .hero__actions .btn--outline {
      background: rgba(24,24,32,0.85) !important;
      color: #ffffff !important;
      border: 1px solid rgba(255,255,255,0.22) !important;
      border-radius: 999px !important;
      padding: 0.4rem 0.95rem !important;
      font-size: 0.76rem !important;
      font-weight: 700 !important;
      min-height: 2rem !important;
    }
    .tv-mode .hero__indicators {
      bottom: 24px !important;
      left: 50% !important;
      right: auto !important;
      transform: translateX(-50%) !important;
    }

    /* ══ Widget derecho "Para ti hoy" ══ */
    .tv-mode .tv-for-you-widget {
      position: absolute !important;
      top: 60px !important;
      right: 1.4rem !important;
      width: 268px !important;
      background: rgba(14,14,20,0.9) !important;
      border: 1px solid rgba(255,255,255,0.16) !important;
      border-radius: 12px !important;
      padding: 0.5rem 0.55rem !important;
      z-index: 12 !important;
    }
    .tv-mode .tv-for-you-widget__header {
      display: flex !important;
      align-items: center !important;
      gap: 0.45rem !important;
      margin-bottom: 0.4rem !important;
      padding: 0 0.2rem !important;
    }
    .tv-mode .tv-for-you-widget__icon {
      width: 24px !important;
      height: 24px !important;
      border-radius: 50% !important;
      background: rgba(255,255,255,0.1) !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      font-size: 0.75rem !important;
      color: #facc15 !important;
    }
    .tv-mode .tv-for-you-widget__header strong {
      display: block !important;
      font-size: 0.76rem !important;
      color: #fff !important;
      line-height: 1.1 !important;
    }
    .tv-mode .tv-for-you-widget__header small {
      display: block !important;
      font-size: 0.6rem !important;
      color: rgba(255,255,255,0.6) !important;
    }
    .tv-mode .tv-for-you-widget__list {
      display: flex !important;
      flex-direction: column !important;
      gap: 0.28rem !important;
    }
    .tv-mode .tv-reco-row {
      display: flex !important;
      align-items: center !important;
      gap: 0.45rem !important;
      width: 100% !important;
      background: rgba(255,255,255,0.05) !important;
      border: 1px solid rgba(255,255,255,0.08) !important;
      border-radius: 8px !important;
      padding: 0.25rem 0.4rem !important;
      color: #fff !important;
      text-align: left !important;
      cursor: pointer !important;
      min-height: 36px !important;
    }
    .tv-mode .tv-reco-row__num {
      width: 18px !important;
      height: 18px !important;
      border-radius: 50% !important;
      background: rgba(255,255,255,0.08) !important;
      font-size: 0.65rem !important;
      font-weight: 800 !important;
      color: rgba(255,255,255,0.75) !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      flex-shrink: 0 !important;
    }
    .tv-mode .tv-reco-row__thumb {
      width: 44px !important;
      height: 26px !important;
      border-radius: 4px !important;
      object-fit: cover !important;
      flex-shrink: 0 !important;
      background: #14141c !important;
    }
    .tv-mode .tv-reco-row__info {
      flex: 1 !important;
      min-width: 0 !important;
      display: flex !important;
      flex-direction: column !important;
    }
    .tv-mode .tv-reco-row__title {
      font-size: 0.68rem !important;
      font-weight: 700 !important;
      color: #fff !important;
      white-space: nowrap !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
    }
    .tv-mode .tv-reco-row__sub {
      font-size: 0.58rem !important;
      color: rgba(255,255,255,0.58) !important;
    }
    .tv-mode .tv-reco-row__arrow {
      font-size: 0.9rem !important;
      color: rgba(255,255,255,0.55) !important;
    }

    /* ══ Contenido principal TV (Top 10 asomado directo debajo del Hero) ══ */
    .tv-mode .hero + main.container {
      margin-top: -22px !important;
      padding: 0 1.4rem 2.5rem !important;
      max-width: 100% !important;
      position: relative !important;
      z-index: 15 !important;
    }
    .tv-mode .tv-row-header {
      display: flex !important;
      align-items: center !important;
      margin-bottom: 0.45rem !important;
    }
    .tv-mode .tv-row-title {
      font-size: 1rem !important;
      font-weight: 800 !important;
      color: #fff !important;
      display: flex !important;
      align-items: center !important;
      gap: 0.4rem !important;
      margin: 0 !important;
    }
    .tv-mode .tv-top10-section {
      margin-bottom: 1.15rem !important;
    }
    .tv-mode .tv-top10-track {
      gap: 0.65rem !important;
      padding: 0.2rem 0.2rem 0.5rem !important;
    }
    .tv-mode .tv-top10-card {
      position: relative !important;
      display: flex !important;
      align-items: flex-end !important;
      flex: 0 0 128px !important;
      width: 128px !important;
      padding: 0 !important;
      background: transparent !important;
      border: none !important;
      cursor: pointer !important;
      text-align: left !important;
    }
    .tv-mode .tv-top10-card__num {
      font-size: 4.1rem !important;
      font-weight: 900 !important;
      line-height: 0.85 !important;
      color: rgba(10,10,14,0.65) !important;
      -webkit-text-stroke: 1.5px rgba(255,255,255,0.58) !important;
      margin-right: -14px !important;
      margin-bottom: 18px !important;
      z-index: 1 !important;
      user-select: none !important;
      font-family: var(--font-display, sans-serif) !important;
    }
    .tv-mode .tv-top10-card__poster-wrap {
      position: relative !important;
      width: 88px !important;
      flex-shrink: 0 !important;
      z-index: 2 !important;
    }
    .tv-mode .tv-top10-card__img {
      width: 88px !important;
      height: 124px !important;
      border-radius: 8px !important;
      object-fit: cover !important;
      display: block !important;
      background: #14141c !important;
      border: 1px solid rgba(255,255,255,0.12) !important;
    }
    .tv-mode .tv-top10-card__badge {
      position: absolute !important;
      top: 4px !important;
      right: 4px !important;
      background: rgba(18,18,24,0.88) !important;
      color: #fff !important;
      font-size: 0.48rem !important;
      font-weight: 800 !important;
      padding: 2px 5px !important;
      border-radius: 999px !important;
      letter-spacing: 0.4px !important;
    }
    .tv-mode .tv-top10-card__badge.is-new {
      background: #15803d !important;
    }
    .tv-mode .tv-top10-card__title {
      font-size: 0.68rem !important;
      font-weight: 700 !important;
      color: #fff !important;
      margin-top: 0.25rem !important;
      white-space: nowrap !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      width: 88px !important;
    }

    /* ══ Fila Categorías TV ══ */
    .tv-mode .tv-categories-section {
      margin-bottom: 1.25rem !important;
    }
    .tv-mode .tv-categories-track {
      gap: 0.55rem !important;
      padding: 0.2rem 0.1rem 0.4rem !important;
    }
    .tv-mode .tv-category-card {
      position: relative !important;
      flex: 0 0 132px !important;
      width: 132px !important;
      height: 64px !important;
      border-radius: 9px !important;
      overflow: hidden !important;
      border: 1px solid rgba(255,255,255,0.18) !important;
      background: #14141c !important;
      display: flex !important;
      align-items: flex-end !important;
      justify-content: center !important;
      padding-bottom: 6px !important;
      text-decoration: none !important;
      color: #fff !important;
    }
    .tv-mode .tv-category-card__bg {
      position: absolute !important;
      inset: 0 !important;
      width: 100% !important;
      height: 100% !important;
      object-fit: cover !important;
      opacity: 0.55 !important;
    }
    .tv-mode .tv-category-card__shade {
      position: absolute !important;
      inset: 0 !important;
      background: linear-gradient(to top, rgba(7,7,10,0.92) 10%, rgba(7,7,10,0.2) 100%) !important;
    }
    .tv-mode .tv-category-card__label {
      position: relative !important;
      z-index: 2 !important;
      font-size: 0.68rem !important;
      font-weight: 700 !important;
      color: #fff !important;
      display: flex !important;
      align-items: center !important;
      gap: 0.25rem !important;
    }

    /* Carruseles estándar TV compactos */
    .tv-mode .carousel-section__header {
      margin-bottom: 0.55rem !important;
    }
    .tv-mode .carousel-section__title {
      font-size: 1rem !important;
      font-weight: 800 !important;
    }
    .tv-mode .carousel-section__item {
      flex: 0 0 112px !important;
      min-width: 112px !important;
    }
    .tv-mode .movie-card {
      border-radius: 8px !important;
    }

    /* ══ Optimización Global para TODAS las páginas (Películas, Series, Anime, Estrenos, Buscar, Perfil) ══ */
    .tv-mode button,
    .tv-mode a,
    .tv-mode .movie-card {
      touch-action: manipulation !important;
    }
    .tv-mode main.container:not(:has(#info-root)):not(:has(.watch-container)):not(.watch-container),
    .tv-mode .search-page,
    .tv-mode .profile-page {
      padding-top: 66px !important;
    }
    .tv-mode .hero + main.container {
      padding-top: 0 !important;
    }
    .tv-mode .grid--4,
    .tv-mode .grid--5 {
      grid-template-columns: repeat(5, 1fr) !important;
      gap: 0.7rem !important;
      content-visibility: auto !important;
      contain-intrinsic-size: 400px !important;
    }
    .tv-mode .catalog-header,
    .tv-mode .page-header {
      margin-bottom: 0.9rem !important;
    }
    .tv-mode .episode-bar,
    .tv-mode .episodes-grid {
      content-visibility: auto !important;
    }
    .tv-mode .perfil-section--achievements,
    .tv-mode .perfil-section--stats-table,
    .tv-mode #perfil-activity-log,
    .tv-mode .search-sidebar,
    .tv-mode #filter-sidebar {
      display: none !important;
    }

    /* Modo Negocio: Oculta elementos de cuenta personal para pantallas de clientes */
    .business-mode .navbar__link[data-link="profile"],
    .business-mode .navbar__mobile-link[data-link="profile"],
    .business-mode .navbar__link[data-link="chat"],
    .business-mode .xp-badge,
    .business-mode .profile-xp-bar {
      display: none !important;
    }

    /* ── TV Episode/Season overlay panel ──────────────────────────────── */
    #tv-ep-overlay {
      -webkit-overflow-scrolling: touch;
    }
    #tv-ep-overlay button:focus {
      outline: 3px solid #fff !important;
      outline-offset: 2px !important;
      background: var(--accent-red) !important;
      border-color: #fff !important;
    }
    #tv-ep-overlay > div:last-child::-webkit-scrollbar {
      width: 6px;
    }
    #tv-ep-overlay > div:last-child::-webkit-scrollbar-thumb {
      background: rgba(255,255,255,0.3);
      border-radius: 3px;
    }

    /* Make triggers look interactive in TV mode */
    .tv-mode .cine-select-trigger:focus {
      outline: 3.5px solid #e50914 !important;
      outline-offset: 3px !important;
      border-radius: 8px !important;
    }
  `;
  document.head.appendChild(style);
}

// ── Cache de elementos enfocables ─────────────────────────────────────────────
let _focusablesCache = null;
let _focusablesDirty = true;
let _cacheTimeout = null;

function invalidateFocusCache() {
  _focusablesDirty = true;
  clearTimeout(_cacheTimeout);
  _cacheTimeout = setTimeout(() => { _focusablesCache = null; }, 150);
}

function getFocusablesInViewport() {
  // Si el overlay TV de episodios está abierto, limitar el foco exclusivamente a sus botones
  const tvEpOverlay = document.getElementById('tv-ep-overlay');
  if (tvEpOverlay && tvEpOverlay.style.display === 'flex') {
    const btns = tvEpOverlay.querySelectorAll('button:not([disabled])');
    const list = [];
    for (let i = 0; i < btns.length; i++) {
      const rect = btns[i].getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) list.push({ el: btns[i], rect });
    }
    return list;
  }

  if (!_focusablesDirty && _focusablesCache) return _focusablesCache;

  const all = document.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]'
  );

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const marginX = 500;
  const marginY = 950; // Incluye botones del Hero y primer carrusel aunque estén más abajo

  const visible = [];
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (el === document.body) continue;
    // Ignorar botones/enlaces dentro de slides inactivos del hero
    const slide = el.closest && el.closest('.hero__slide');
    if (slide && !slide.classList.contains('active')) continue;
    // offsetParent === null detecta display:none sin forzar reflow de getComputedStyle
    if (el.offsetParent === null && el.tagName !== 'HEADER' && !el.closest('.navbar')) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (rect.bottom < -marginY || rect.top > vh + marginY) continue;
    if (rect.right < -marginX || rect.left > vw + marginX) continue;
    visible.push({ el, rect });
  }

  _focusablesCache = visible;
  _focusablesDirty = false;
  return visible;
}

window.addEventListener('scroll', () => { _focusablesDirty = true; }, { passive: true });
window.addEventListener('resize', () => { _focusablesDirty = true; }, { passive: true });

function setupFocusableElements() {
  const selectors = [
    '.movie-card', '.pill', '.suggestion-tag',
    '.genre-checkbox', '.suggestion-genre-btn',
    '.carousel-section__btn', '.tab-btn', '.server-tab',
    '.episode-card',
    // Episode bar / modal focusables
    '.cine-select-trigger', '.ep-season-pill', '.ep-card'
  ];

  const makeFocusable = () => {
    invalidateFocusCache();
    document.querySelectorAll(selectors.join(',')).forEach(el => {
      if (el.closest && el.closest('.hero__meta-genres')) return;
      const tag = el.tagName.toLowerCase();
      const needsTabindex = !['a','button','input','select','textarea'].includes(tag);
      if (needsTabindex && !el.hasAttribute('tabindex')) {
        el.setAttribute('tabindex', '0');
      }
    });
  };

  makeFocusable();

  const observer = new MutationObserver(debounce(() => {
    makeFocusable();
  }, 250));

  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }
}

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

// ── Motor de Navegación D-Pad ─────────────────────────────────────────────────
let isNavigating = false;
let lastNavTime = 0;
const NAV_THROTTLE_MS = 45;

function setupSpatialNavigation(isTV) {
  // Recordar último elemento enfocado válido y evitar que un iframe robe el foco del D-Pad
  document.addEventListener('focusin', (e) => {
    const t = e.target;
    if (!t || t === document.body || t === document.documentElement) return;
    if (t.tagName === 'IFRAME') {
      if (!window.__cvPointerActive) {
        t.blur();
        const fallback = (window.__cvLastFocusedEl && window.__cvLastFocusedEl.isConnected)
          ? window.__cvLastFocusedEl
          : document.getElementById('player-play-tap-btn');
        if (fallback) fallback.focus({ preventScroll: true });
      }
      return;
    }
    window.__cvLastFocusedEl = t;
  }, { capture: true, passive: true });

  window.addEventListener('keydown', (e) => {
    // Si el Puntero TV está activo, cederle el control exclusivo de flechas/OK/Atrás
    if (window.__cvPointerActive) return;
    // 1. Manejo de botón Atrás en Control Remoto (Android TV, Tizen, WebOS)
    const backKeys = ['Escape', 'GoBack', 'BrowserBack'];
    const isBackCode = [4, 461, 10009].includes(e.keyCode);
    const currentEl = document.activeElement;
    const isTextInput = currentEl && (currentEl.tagName === 'INPUT' || currentEl.tagName === 'TEXTAREA');

    if (backKeys.includes(e.key) || isBackCode || (e.key === 'Backspace' && !isTextInput)) {
      if (document.body.classList.contains('tv-player-fullscreen')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        document.body.classList.remove('tv-player-fullscreen');
        return;
      }
      if (window.__cvHandleNativeBack && window.__cvHandleNativeBack()) {
        e.preventDefault();
        return;
      }
      if (isTV && window.history.length > 1) {
        e.preventDefault();
        window.history.back();
        return;
      }
    }

    // 2. Selección con Enter / DPAD_CENTER (keyCode 23)
    if (e.key === 'Enter' || e.keyCode === 13 || e.keyCode === 23) {
      if (currentEl && currentEl !== document.body && !isTextInput) {
        const tag = currentEl.tagName.toLowerCase();
        if (tag !== 'a' && tag !== 'button') {
          e.preventDefault();
          playNavSound('select');
          currentEl.click();
          return;
        }
      }
    }

    // 3. Flechas direccionales D-Pad (soporte PC Arrow* + Android keyCodes 19..22 y 37..40)
    const dpadKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    const isDPad = dpadKeys.includes(e.key) || [19, 20, 21, 22, 37, 38, 39, 40, 29460, 29461].includes(e.keyCode);
    if (!isDPad) return;
    // En inputs de texto permitir Arriba/Abajo para salir hacia resultados o navbar
    if (isTextInput) {
      const isVertical = e.key === 'ArrowUp' || e.key === 'ArrowDown' || [19, 20, 38, 40].includes(e.keyCode);
      if (!isVertical || currentEl.tagName === 'TEXTAREA') return;
    }

    const dirLeft  = e.key === 'ArrowLeft'  || e.keyCode === 37 || e.keyCode === 21;
    const dirRight = e.key === 'ArrowRight' || e.keyCode === 39 || e.keyCode === 22;
    const dirUp    = e.key === 'ArrowUp'    || e.keyCode === 38 || e.keyCode === 19;
    const dirDown  = e.key === 'ArrowDown'  || e.keyCode === 40 || e.keyCode === 20;

    e.preventDefault();
    e.stopPropagation();

    const now = Date.now();
    if (now - lastNavTime < NAV_THROTTLE_MS) return;
    lastNavTime = now;

    if (isNavigating) return;
    isNavigating = true;
    requestAnimationFrame(() => { isNavigating = false; });

    const candidates = getFocusablesInViewport();
    if (candidates.length === 0) return;

    // Si estamos en la barra superior (.navbar) y pulsamos Abajo, saltar directo al contenido principal
    if (dirDown && currentEl && currentEl.closest && currentEl.closest('.navbar')) {
      const heroPlay = document.querySelector('.hero__slide.active .hero-play-btn');
      const contentTarget = (heroPlay && candidates.find(c => c.el === heroPlay)) || candidates.find(c => !c.el.closest('.navbar'));
      if (contentTarget) {
        contentTarget.el.focus({ preventScroll: true });
        playNavSound('move');
        scrollToElement(contentTarget.el);
        return;
      }
    }

    const currentIdx = candidates.findIndex(c => c.el === currentEl);
    if (currentIdx === -1) {
      const preferred = (window.__cvLastFocusedEl && window.__cvLastFocusedEl.isConnected && candidates.some(c => c.el === window.__cvLastFocusedEl)
          ? window.__cvLastFocusedEl : null)
        || document.getElementById('player-play-tap-btn')
        || candidates.find(c => !c.el.closest('.navbar'))?.el
        || candidates[0].el;
      preferred.focus({ preventScroll: true });
      scrollToElement(preferred);
      return;
    }

    const { rect: curRect } = candidates[currentIdx];
    const curCX = curRect.left + curRect.width / 2;
    const curCY = curRect.top + curRect.height / 2;

    let bestEl = null;
    let bestScore = Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const { el, rect } = candidates[i];
      if (el === currentEl) continue;

      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = cx - curCX;
      const dy = cy - curCY;

      let inDir = false;
      if (dirLeft  && dx < -5) inDir = true;
      if (dirRight && dx >  5) inDir = true;
      if (dirUp    && dy < -5) inDir = true;
      if (dirDown  && dy >  5) inDir = true;
      if (!inDir) continue;

      let score;
      if (dirLeft || dirRight) {
        // Penalizar fuertemente saltos a otra fila (ej. de fila de acciones a fila de servidores)
        const sameRow = Math.abs(dy) <= Math.max(curRect.height, rect.height) * 0.75;
        score = Math.abs(dx) + Math.abs(dy) * (sameRow ? 2.0 : 12.0) + (sameRow ? 0 : 1000);
      } else {
        score = Math.abs(dy) + Math.abs(dx) * 1.8;
      }

      if (score < bestScore) {
        bestScore = score;
        bestEl = el;
      }
    }

    if (bestEl) {
      bestEl.focus({ preventScroll: true });
      playNavSound('move');
      scrollToElement(bestEl);
    }
  }, { capture: true });
}

function scrollToElement(el) {
  // Si el elemento está dentro del grid scrollable del selector TV de episodios, hacer scroll interno
  if (el.closest && el.closest('#tv-ep-grid')) {
    el.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    return;
  }

  const track = el.closest?.('.carousel-section__track');
  if (track) {
    const vp = track.parentElement;
    if (vp) {
      // Usar requestAnimationFrame para no bloquear el hilo principal
      requestAnimationFrame(() => {
        const targetLeft = el.offsetLeft - (vp.clientWidth / 2) + (el.offsetWidth / 2);
        vp.scrollLeft = Math.max(0, targetLeft);
      });
    }
  }

  const rect = el.getBoundingClientRect();
  const topThreshold = 80;
  const bottomThreshold = 80;
  if (rect.bottom > window.innerHeight - bottomThreshold) {
    window.scrollBy({ top: rect.bottom - window.innerHeight + bottomThreshold, behavior: 'auto' });
    _focusablesDirty = true;
  } else if (rect.top < topThreshold) {
    window.scrollBy({ top: rect.top - topThreshold, behavior: 'auto' });
    _focusablesDirty = true;
  }
}

// Auto-ejecución inmediata
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initTVMode);
} else {
  initTVMode();
}

// Asegurar que el puntero del mouse del sistema esté visible cuando se use mouse físico
if (typeof window !== 'undefined') {
  window.addEventListener('mousemove', () => {
    if (document.body) document.body.style.cursor = 'auto';
  }, { passive: true });
}
