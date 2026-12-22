import '../security.js';
import '../tv.js';
import { initGamepad } from '../gamepad.js';

if (typeof window !== 'undefined') {
  try { initGamepad(); } catch (_) {}
}

// Carga asíncrona y segura del aviso de privacidad (si un bloqueador como Brave Shields lo bloquea, jamás afectará la app)
if (typeof window !== 'undefined') {
  import('./privacyNotice.js').then(m => m.initPrivacyNotice?.()).catch(() => {});
}

// ── Iconly Precision Icons ──────────────────────────────────────────────────
const ICONLY = {
  home: `<svg class="iconly-icon" width="18" height="18" viewBox="0 0 24 24"><path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5h-4v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5z"/></svg>`,
  movie: `<svg class="iconly-icon" width="18" height="18" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M7 4v16M17 4v16M2 12h20M2 8h5M2 16h5M17 8h5M17 16h5"/></svg>`,
  tv: `<svg class="iconly-icon" width="18" height="18" viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="14" rx="3"/><path d="M17 3l-5 4-5-4"/></svg>`,
  anime: `<svg class="iconly-icon" width="18" height="18" viewBox="0 0 24 24"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`,
  upcoming: `<svg class="iconly-icon" width="18" height="18" viewBox="0 0 24 24"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>`,
  download: `<svg class="iconly-icon" width="18" height="18" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>`,
  profile: `<svg class="iconly-icon" width="18" height="18" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  search: `<svg class="iconly-icon" width="18" height="18" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>`
};

import { api } from '../api.js';
import { navigateTo, buildTMDBImageURL, formatYear, debounce, applyUserTheme, protectWebCode, getThemeMode, cycleThemeMode } from '../utils.js';

// Aplicar tema guardado inmediatamente en la carga de la página
let savedTheme = 'red';
try {
  savedTheme = localStorage.getItem('cineverse_theme_color') || 'red';
} catch (_) {}
try {
  applyUserTheme(savedTheme);
} catch (_) {}

// Ejecutar protección de código de forma segura
try {
  protectWebCode();
} catch (_) {}

// Detectar si se está ejecutando dentro de una aplicación instalada (Android APK, Windows .exe, Linux, Electron, PWA instalada)
function checkIsInstalledApp() {
  if (typeof window === 'undefined') return false;
  if (window.location.protocol === 'file:') return true;
  if (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') return true;
  if (Boolean(window.isCineverseDesktop || window.isNativeApp)) return true;
  try {
    if (sessionStorage.getItem('cv_is_installed_app') || localStorage.getItem('cv_is_installed_app')) return true;
  } catch(e) {}
  if (Boolean(window.Capacitor?.isNativePlatform?.())) return true;
  const ua = navigator.userAgent || '';
  if (ua.includes('Capacitor') || ua.includes('Electron') || ua.includes('CineVerseDesktop')) return true;
  if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
  if (window.navigator.standalone === true) return true;
  return false;
}
const isNativeApp = checkIsInstalledApp();


export function renderNavbar() {
  // Navbar minimalista para el reproductor
  const isPlayerPage = window.location.pathname.includes('watch.html');

  const header = document.createElement('header');
  header.className = 'navbar';

  if (isPlayerPage) {
    header.innerHTML = `
      <div class="container navbar__container">
        <a href="index.html" class="navbar__logo">CINE<span>VERSE</span></a>
        <button class="btn btn--secondary btn--icon" id="player-back-btn" data-tooltip="Volver">
          ← Volver
        </button>
      </div>
    `;
    document.body.prepend(header);

    setTimeout(() => {
      const backBtn = document.getElementById('player-back-btn');
      if (backBtn) {
        backBtn.addEventListener('click', () => {
          // Liberar el iframe inmediatamente para evitar lag/congelamiento al salir
          const iframe = document.getElementById('vimeus-iframe');
          if (iframe) {
            try { iframe.src = 'about:blank'; } catch (_) {}
          }
          // Evitar window.history.back() porque los cambios de src del iframe ensucian el historial en Android WebView
          const ref = document.referrer || '';
          if (ref && ref.startsWith(window.location.origin) && !ref.includes('watch.html')) {
            window.location.replace(ref);
            return;
          }
          const params = new URLSearchParams(window.location.search);
          const prevId = params.get('id');
          const prevType = params.get('type') || 'movie';
          if (prevId) {
            navigateTo('info.html', { id: prevId, type: prevType });
          } else {
            navigateTo('index.html');
          }
        });
      }
    }, 100);
    return;
  }

  // El link de "Descargar App" no tiene sentido dentro de la APK
  const downloadLink = isNativeApp ? '' : `
    <a href="descargar.html" class="navbar__link active-press" data-link="download">${ICONLY.download} <span>Descargar App</span></a>
  `;
  const downloadLinkMobile = isNativeApp ? '' : `
    <a href="descargar.html" class="navbar__mobile-link active-press" data-link="download">${ICONLY.download} <span>Descargar App</span></a>
  `;

  // Estructura de la navbar sin el menú móvil dentro
  header.innerHTML = `
    <div class="container navbar__container">
      <div class="tv-nav-left" style="display:none;">
        <a href="perfil.html" class="tv-nav-user" aria-label="Perfil">
          <span class="tv-nav-avatar" id="tv-nav-avatar">C</span>
          <span class="tv-nav-greeting"><small>¡Hola!</small><strong id="tv-nav-username">CineVerse</strong></span>
        </a>
        <a href="buscar.html" class="tv-nav-icon" aria-label="Buscar">${ICONLY.search}</a>
        <a href="perfil.html?tab=watchlist" class="tv-nav-icon" aria-label="Mi Lista">
          <svg class="iconly-icon" width="16" height="16" viewBox="0 0 24 24"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
        </a>
      </div>

      <a href="index.html" class="navbar__logo">CINE<span>VERSE</span></a>

      <nav class="navbar__menu">
        <a href="index.html"      class="navbar__link active-press" data-link="home">${ICONLY.home} <span>Inicio</span></a>
        <a href="peliculas.html"  class="navbar__link active-press" data-link="movie">${ICONLY.movie} <span>Películas</span></a>
        <a href="series.html"     class="navbar__link active-press" data-link="tv">${ICONLY.tv} <span>Series</span></a>
        <a href="anime.html"      class="navbar__link active-press" data-link="anime">${ICONLY.anime} <span>Anime</span></a>
        <a href="estrenos.html"   class="navbar__link active-press" data-link="upcoming">${ICONLY.upcoming} <span>Estrenos</span></a>
        ${downloadLink}
        <a href="perfil.html"     class="navbar__link active-press" data-link="profile">${ICONLY.profile} <span>Perfil</span></a>
      </nav>

      <div class="navbar__actions">
        <button class="navbar__theme-toggle-btn active-press" aria-label="Cambiar tema" id="navbar-theme-btn" title="Cambiar modo de tema (Oscuro / Claro / AMOLED)" style="background:transparent;border:none;cursor:pointer;font-size:1.15rem;display:flex;align-items:center;justify-content:center;padding:0.4rem;border-radius:50%;color:var(--text-secondary);transition:transform 0.2s;">🌙</button>
        <a href="buscar.html" class="navbar__search-btn active-press" aria-label="Buscar" id="navbar-search-btn">${ICONLY.search}</a>
        <button class="navbar__hamburger" aria-label="Abrir menú">
          <span></span>
          <span></span>
          <span></span>
        </button>
      </div>
    </div>
  `;

  // Eliminar menú móvil anterior si existe para evitar duplicados al recargar
  document.getElementById('navbar-mobile-menu')?.remove();

  // Crear el menú móvil como un elemento independiente fuera de la navbar
  const mobileMenu = document.createElement('div');
  mobileMenu.id = 'navbar-mobile-menu';
  mobileMenu.className = 'navbar__mobile-menu';
  mobileMenu.innerHTML = `
    <a href="index.html"     class="navbar__mobile-link active-press" data-link="home">${ICONLY.home} <span>Inicio</span></a>
    <a href="peliculas.html" class="navbar__mobile-link active-press" data-link="movie">${ICONLY.movie} <span>Películas</span></a>
    <a href="series.html"    class="navbar__mobile-link active-press" data-link="tv">${ICONLY.tv} <span>Series</span></a>
    <a href="anime.html"     class="navbar__mobile-link active-press" data-link="anime">${ICONLY.anime} <span>Anime</span></a>
    <a href="estrenos.html"  class="navbar__mobile-link active-press" data-link="upcoming">${ICONLY.upcoming} <span>Estrenos</span></a>
    ${downloadLinkMobile}
    <a href="perfil.html"    class="navbar__mobile-link active-press" data-link="profile">${ICONLY.profile} <span>Perfil</span></a>
  `;

  // Agregar la navbar y el menú móvil al body
  document.body.prepend(header);
  document.body.appendChild(mobileMenu);

  // ── Barra de navegación inferior nativa para celulares (Bottom Tab Bar) ──
  document.getElementById('cv-bottom-nav')?.remove();
  if (!isPlayerPage && !window.location.pathname.includes('login.html') && !window.location.pathname.includes('admin.html')) {
    const path = window.location.pathname;
    const isHome    = path === '/' || path.endsWith('index.html') || path === '';
    const isMovies  = path.includes('peliculas.html') || path.includes('movie.html');
    const isSeries  = path.includes('series.html') || path.includes('serie.html');
    const isAnime   = path.includes('anime.html');
    const isSearch  = path.includes('buscar.html');

    const bottomNav = document.createElement('nav');
    bottomNav.id = 'cv-bottom-nav';
    bottomNav.className = 'bottom-nav';
    bottomNav.setAttribute('aria-label', 'Navegación principal móvil');
    bottomNav.innerHTML = `
      <a href="index.html" class="bottom-nav__item active-press ${isHome ? 'active' : ''}" data-link="home">
        ${ICONLY.home}
        <span>Inicio</span>
      </a>
      <a href="peliculas.html" class="bottom-nav__item active-press ${isMovies ? 'active' : ''}" data-link="movie">
        ${ICONLY.movie}
        <span>Películas</span>
      </a>
      <a href="series.html" class="bottom-nav__item active-press ${isSeries ? 'active' : ''}" data-link="tv">
        ${ICONLY.tv}
        <span>Series</span>
      </a>
      <a href="anime.html" class="bottom-nav__item active-press ${isAnime ? 'active' : ''}" data-link="anime">
        ${ICONLY.anime}
        <span>Anime</span>
      </a>
      <a href="buscar.html" class="bottom-nav__item active-press ${isSearch ? 'active' : ''}" data-link="search">
        ${ICONLY.search}
        <span>Buscar</span>
      </a>
    `;
    document.body.appendChild(bottomNav);
    document.body.classList.add('has-bottom-nav');
  }

  // Botón de Modo Negocio / Kiosko dentro del menú móvil para el dueño del local
  const bizBtn = document.createElement('button');
  bizBtn.id = 'cv-business-toggle-btn';
  bizBtn.type = 'button';
  bizBtn.className = 'navbar__mobile-link active-press';
  bizBtn.style.cssText = 'background:rgba(229,9,20,0.12);border:1px solid rgba(229,9,20,0.35);border-radius:12px;padding:0.55rem 1.2rem;font-size:1.05rem;cursor:pointer;margin-top:0.5rem;display:inline-flex;align-items:center;gap:0.5rem;';
  const updateBizLabel = () => {
    const active = localStorage.getItem('cineverse_business_mode') === 'true';
    bizBtn.innerHTML = active
      ? '🏢 Modo Negocio: <strong style="color:#22c55e;">ACTIVO</strong>'
      : '🏢 Activar Modo Negocio';
  };
  updateBizLabel();
  bizBtn.addEventListener('click', () => {
    if (typeof window.toggleBusinessMode === 'function') {
      window.toggleBusinessMode();
    } else {
      const next = localStorage.getItem('cineverse_business_mode') !== 'true';
      localStorage.setItem('cineverse_business_mode', next ? 'true' : 'false');
      document.body.classList.toggle('business-mode', next);
    }
    updateBizLabel();
  });
  mobileMenu.appendChild(bizBtn);

  // ── Limpiar cualquier estado residual de navegación anterior ──
  // Evita que el menú quede "open" y muestre "Perfil" por encima de la página
  document.body.classList.remove('menu-open');
  document.body.style.overflow = '';
  document.body.style.touchAction = '';
  // Inyectar footer legal global si no existe en la página
  if (!isPlayerPage && !window.location.pathname.includes('admin.html') && !document.getElementById('cv-global-footer')) {
    const footer = document.createElement('footer');
    footer.id = 'cv-global-footer';
    footer.style.cssText = 'background:var(--bg-void,#07070a);border-top:1px solid rgba(255,255,255,0.06);padding:3.5rem 1.5rem 2.5rem;margin-top:5rem;color:var(--text-muted,#888);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;text-align:center;font-size:0.82rem;position:relative;z-index:10;';
    footer.innerHTML = `
      <div style="max-width:860px;margin:0 auto;display:flex;flex-direction:column;align-items:center;gap:1.25rem;">
        <div style="display:flex;align-items:center;gap:0.25rem;font-weight:800;font-size:1.15rem;color:#fff;letter-spacing:1px;">
          CINE<span style="color:#e50914;">VERSE</span>
        </div>
        <p style="margin:0;max-width:620px;line-height:1.5;color:var(--text-secondary,#aaa);font-size:0.78rem;">
          Plataforma de descubrimiento e indexación cinematográfica. CineVerse no aloja, almacena ni sube archivos de vídeo en sus propios servidores; todos los enlaces provienen de plataformas y servidores de terceros independientes.
        </p>
        <div style="display:flex;gap:1.25rem;flex-wrap:wrap;justify-content:center;font-size:0.82rem;color:var(--text-muted,#888);">
          <a href="terminos.html" style="color:var(--text-muted,#888);text-decoration:none;">Términos de Uso</a>
          <span>•</span>
          <a href="privacidad.html" style="color:var(--text-muted,#888);text-decoration:none;">Privacidad & Cookies</a>
          <span>•</span>
          <a href="dmca.html" style="color:var(--text-muted,#888);text-decoration:none;">Aviso Legal DMCA</a>
          <span>•</span>
          <a href="descargar.html" style="color:var(--text-muted,#888);text-decoration:none;">Descargar App</a>
        </div>
        <div style="font-size:0.75rem;color:rgba(255,255,255,0.3);margin-top:0.5rem;">
          © 2026 CineVerse Global. Todos los derechos reservados.
        </div>
      </div>
    `;
    document.body.appendChild(footer);
  }


  // ── 1. Control de scroll ──
  const handleScroll = () => {
    header.classList.toggle('navbar--scrolled', window.scrollY > 60);
  };
  window.addEventListener('scroll', handleScroll, { passive: true });
  handleScroll();

  // ── 2. Destacar enlace activo ──
  highlightActiveLink();

  // ── 3. Menú móvil ──
  const hamburger = header.querySelector('.navbar__hamburger');
  hamburger.addEventListener('click', () => {
    const isActive = hamburger.classList.toggle('active');
    mobileMenu.classList.toggle('active', isActive);
    
    // Bloquear scroll de la página en móvil
    if (isActive) {
      document.body.classList.add('menu-open');
      document.body.style.overflow = 'hidden';
    } else {
      document.body.classList.remove('menu-open');
      document.body.style.overflow = '';
    }
  });



  // Cerrar menú al hacer click en un link móvil
  mobileMenu.querySelectorAll('.navbar__mobile-link').forEach(link => {
    link.addEventListener('click', () => {
      hamburger.classList.remove('active');
      mobileMenu.classList.remove('active');
      document.body.classList.remove('menu-open');
      document.body.style.overflow = '';
    });
  });

  // ── 4. Botón de tema (oscuro / claro / AMOLED) ──────────────────────────────
  const _syncThemeEmoji = () => {
    const themeBtn = document.getElementById('navbar-theme-btn');
    if (!themeBtn) return;
    const mode = getThemeMode();
    const emoji = mode === 'light' ? '☀️' : mode === 'amoled' ? '⬛' : '🌙';
    themeBtn.textContent = emoji;
    themeBtn.title = mode === 'light'
      ? 'Modo Claro — Cambiar a AMOLED'
      : mode === 'amoled'
        ? 'Modo AMOLED — Cambiar a Oscuro'
        : 'Modo Oscuro — Cambiar a Claro';
  };

  // Sincronizar emoji al cargar
  setTimeout(_syncThemeEmoji, 0);

  header.addEventListener('click', (e) => {
    const themeBtn = e.target.closest('#navbar-theme-btn');
    if (!themeBtn) return;
    cycleThemeMode();
    _syncThemeEmoji();
  });
}

function highlightActiveLink() {
  const currentPath = window.location.pathname;
  const searchParams = new URLSearchParams(window.location.search);
  const type   = searchParams.get('type');
  const filter = searchParams.get('filter');

  let activeTab = 'home';

  if      (currentPath.includes('peliculas.html'))  activeTab = 'movie';
  else if (currentPath.includes('series.html'))     activeTab = 'tv';
  else if (currentPath.includes('anime.html'))      activeTab = 'anime';
  else if (currentPath.includes('estrenos.html'))   activeTab = 'upcoming';
  else if (currentPath.includes('movie.html'))      activeTab = 'movie';
  else if (currentPath.includes('serie.html'))      activeTab = 'tv';
  else if (currentPath.includes('perfil.html'))     activeTab = 'profile';
  else if (currentPath.includes('descargar.html'))  activeTab = 'download';
  else if (currentPath.includes('login.html'))      activeTab = 'login';
  else if (
    currentPath.includes('search.html')  ||
    currentPath.includes('buscar.html')  ||
    currentPath.includes('info.html')    ||
    currentPath.includes('watch.html')
  ) {
    if      (type === 'movie')          activeTab = 'movie';
    else if (type === 'tv')             activeTab = 'tv';
    else if (filter === 'upcoming')     activeTab = 'upcoming';
  }

  document.querySelectorAll('.navbar__link, .navbar__mobile-link').forEach(link => {
    const isActive = link.getAttribute('data-link') === activeTab;
    link.classList.toggle('navbar__link--active',        isActive);
    link.classList.toggle('navbar__mobile-link--active', isActive);
  });
}

// ══════════════════════════════════════════════════════════════
// PANEL FLOTANTE PREMIUM DE COMPARTIR (lateral derecho)
// ══════════════════════════════════════════════════════════════

const PROMO_PANEL_ID      = 'cv-share-panel';
const PROMO_STYLE_ID      = 'cv-share-panel-styles';
const PROMO_RESHOW_MS     = 5 * 60 * 1000; // 5 minutos
const PROMO_DISMISS_KEY   = 'cv_promo_dismissed_at';

function _injectPromoPanelStyles() {
  if (document.getElementById(PROMO_STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = PROMO_STYLE_ID;
  s.textContent = `
    /* ─── Panel flotante de compartir ─── */
    @keyframes cvPromoSlideIn {
      from { opacity: 0; transform: translateX(110%); }
      to   { opacity: 1; transform: translateX(0); }
    }
    @keyframes cvPromoSlideOut {
      from { opacity: 1; transform: translateX(0); }
      to   { opacity: 0; transform: translateX(110%); }
    }
    @keyframes cvPromoPulse {
      0%,100% { box-shadow: 0 8px 32px rgba(229,9,20,0.25), 0 0 0 0 rgba(229,9,20,0.15); }
      50%     { box-shadow: 0 12px 40px rgba(229,9,20,0.4),  0 0 0 8px rgba(229,9,20,0); }
    }
    @keyframes cvGoldShimmer {
      0%   { background-position: -200% center; }
      100% { background-position: 200% center; }
    }
    @keyframes cvFloatBadge {
      0%,100% { transform: translateY(0) rotate(-2deg); }
      50%     { transform: translateY(-4px) rotate(2deg); }
    }

    #${PROMO_PANEL_ID} {
      position: fixed;
      bottom: 24px;
      right: 20px;
      width: 310px;
      z-index: 99998;
      font-family: var(--font-ui, 'Outfit', sans-serif);
      animation: cvPromoSlideIn 0.5s cubic-bezier(0.16,1,0.3,1) forwards;
    }

    #${PROMO_PANEL_ID}.closing {
      animation: cvPromoSlideOut 0.4s cubic-bezier(0.4,0,1,1) forwards;
    }

    .cv-promo-card {
      background: linear-gradient(145deg, #0f0f0f 0%, #1a0a0a 100%);
      border: 1px solid rgba(229,9,20,0.3);
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 8px 32px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.04);
      animation: cvPromoPulse 3.5s ease-in-out infinite;
    }

    .cv-promo-header {
      background: linear-gradient(135deg, rgba(229,9,20,0.18) 0%, rgba(124,10,10,0.12) 100%);
      padding: 13px 14px 11px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid rgba(229,9,20,0.15);
    }

    .cv-promo-header-left {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .cv-promo-fire {
      font-size: 1.15rem;
      animation: cvFloatBadge 2.5s ease-in-out infinite;
    }

    .cv-promo-title {
      font-size: 0.78rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 1px;
      background: linear-gradient(90deg, #FFD700, #FF6B35, #FFD700);
      background-size: 200% auto;
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
      animation: cvGoldShimmer 3s linear infinite;
    }

    .cv-promo-badge {
      background: linear-gradient(135deg, #e50914, #900a0a);
      color: #fff;
      font-size: 0.6rem;
      font-weight: 800;
      padding: 2px 7px;
      border-radius: 99px;
      letter-spacing: 0.8px;
      text-transform: uppercase;
    }

    .cv-promo-close {
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.1);
      color: rgba(255,255,255,0.5);
      width: 26px;
      height: 26px;
      border-radius: 50%;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 0.85rem;
      transition: all 0.2s ease;
      flex-shrink: 0;
    }
    .cv-promo-close:hover {
      background: rgba(229,9,20,0.2);
      border-color: rgba(229,9,20,0.4);
      color: #fff;
    }

    .cv-promo-body {
      padding: 14px 16px 16px;
    }

    .cv-promo-emoji-row {
      display: flex;
      justify-content: center;
      gap: 10px;
      font-size: 1.5rem;
      margin-bottom: 10px;
    }

    .cv-promo-headline {
      color: #fff;
      font-size: 0.95rem;
      font-weight: 800;
      line-height: 1.35;
      margin-bottom: 7px;
      text-align: center;
    }

    .cv-promo-headline span {
      color: #FFD700;
    }

    .cv-promo-desc {
      color: rgba(255,255,255,0.65);
      font-size: 0.78rem;
      line-height: 1.55;
      text-align: center;
      margin-bottom: 12px;
    }

    .cv-promo-steps {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: 13px;
    }

    .cv-promo-step {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      font-size: 0.76rem;
      color: rgba(255,255,255,0.75);
      line-height: 1.4;
    }

    .cv-promo-step-num {
      background: rgba(229,9,20,0.2);
      border: 1px solid rgba(229,9,20,0.3);
      color: #e50914;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 0.65rem;
      font-weight: 800;
      flex-shrink: 0;
      margin-top: 1px;
    }

    .cv-promo-divider {
      height: 1px;
      background: linear-gradient(90deg, transparent, rgba(229,9,20,0.2), transparent);
      margin-bottom: 12px;
    }

    .cv-promo-email-row {
      background: rgba(255,255,255,0.04);
      border: 1px solid rgba(255,255,255,0.07);
      border-radius: 8px;
      padding: 8px 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 11px;
      gap: 6px;
    }

    .cv-promo-email {
      font-family: monospace;
      font-size: 0.72rem;
      color: rgba(255,255,255,0.8);
      word-break: break-all;
    }

    .cv-promo-copy-btn {
      background: rgba(229,9,20,0.12);
      border: 1px solid rgba(229,9,20,0.25);
      color: #e50914;
      font-size: 0.65rem;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 6px;
      cursor: pointer;
      white-space: nowrap;
      transition: all 0.2s ease;
      flex-shrink: 0;
    }
    .cv-promo-copy-btn:hover {
      background: rgba(229,9,20,0.25);
      color: #fff;
    }

    .cv-promo-share-btns {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 7px;
      margin-bottom: 10px;
    }

    .cv-share-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 6px;
      border-radius: 9px;
      border: none;
      cursor: pointer;
      font-size: 0.73rem;
      font-weight: 700;
      font-family: var(--font-ui, 'Outfit', sans-serif);
      text-decoration: none;
      transition: all 0.25s cubic-bezier(0.16,1,0.3,1);
    }
    .cv-share-btn:hover { transform: translateY(-2px) scale(1.03); }
    .cv-share-btn:active { transform: scale(0.97); }

    .cv-share-btn--wa {
      background: linear-gradient(135deg, #25D366, #128C7E);
      color: #fff;
      grid-column: 1/-1;
    }
    .cv-share-btn--tiktok  { background: #000; color: #fff; border: 1px solid rgba(255,255,255,0.1); }
    .cv-share-btn--ig      { background: linear-gradient(135deg, #833AB4, #E1306C, #F77737); color: #fff; }

    .cv-promo-footer {
      text-align: center;
      font-size: 0.67rem;
      color: rgba(255,255,255,0.3);
    }

    /* Responsive: más pequeño en pantallas angostas */
    @media (max-width: 380px) {
      #${PROMO_PANEL_ID} { width: calc(100vw - 28px); right: 14px; }
    }
  `;
  document.head.appendChild(s);
}

function _buildPromoPanel() {
  const shareText = encodeURIComponent('🎬 ¡Descubrí CineVerse! La mejor app para ver películas y series gratis. Únete aquí 👇');
  const shareUrl  = encodeURIComponent('https://cineverse-7u5.pages.dev');
  const email     = 'rimuruweb02@gmail.com';

  const waLink  = `https://wa.me/?text=${shareText}%20${shareUrl}`;
  const tikLink = `https://www.tiktok.com/upload?lang=es`;
  const igLink  = `https://www.instagram.com/`;

  const panel = document.createElement('div');
  panel.id = PROMO_PANEL_ID;
  panel.setAttribute('role', 'complementary');
  panel.setAttribute('aria-label', 'Gana Premium gratis compartiendo CineVerse');

  panel.innerHTML = `
    <div class="cv-promo-card">

      <!-- Cabecera -->
      <div class="cv-promo-header">
        <div class="cv-promo-header-left">
          <span class="cv-promo-fire">🔥</span>
          <span class="cv-promo-title">Premium Gratis</span>
          <span class="cv-promo-badge">Oferta</span>
        </div>
        <button class="cv-promo-close" id="cv-promo-close-btn" aria-label="Cerrar panel">✕</button>
      </div>

      <!-- Cuerpo -->
      <div class="cv-promo-body">

        <div class="cv-promo-emoji-row">🚀 🎁 👑</div>

        <div class="cv-promo-headline">
          ¡Consigue <span>Premium GRATIS</span><br>compartiendo CineVerse!
        </div>

        <p class="cv-promo-desc">
          Ayúdanos a crecer y te recompensamos con días de Premium sin publicidad. ¡Es muy fácil!
        </p>

        <!-- Pasos -->
        <div class="cv-promo-steps">
          <div class="cv-promo-step">
            <div class="cv-promo-step-num">1</div>
            <div>Comparte nuestra app en tus <strong style="color:#fff">estados de WhatsApp</strong> o haz un <strong style="color:#fff">video en TikTok / Instagram</strong> recomendando CineVerse.</div>
          </div>
          <div class="cv-promo-step">
            <div class="cv-promo-step-num">2</div>
            <div>Envíanos la captura o el link del video al correo de abajo con el asunto <strong style="color:#FFD700">"Premium gratis"</strong>.</div>
          </div>
          <div class="cv-promo-step">
            <div class="cv-promo-step-num">3</div>
            <div>¡Recibe tu código Premium en menos de 24h! 🎉</div>
          </div>
        </div>

        <div class="cv-promo-divider"></div>

        <!-- Email copiable -->
        <div class="cv-promo-email-row">
          <span class="cv-promo-email">${email}</span>
          <button class="cv-promo-copy-btn" id="cv-promo-copy-email" aria-label="Copiar correo">Copiar</button>
        </div>

        <!-- Botones de compartir -->
        <div class="cv-promo-share-btns">
          <a class="cv-share-btn cv-share-btn--wa" href="${waLink}" target="_blank" rel="noopener" aria-label="Compartir en WhatsApp">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="#fff"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
            WhatsApp
          </a>
          <a class="cv-share-btn cv-share-btn--tiktok" href="${tikLink}" target="_blank" rel="noopener" aria-label="Subir video en TikTok">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="#fff"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.73a8.21 8.21 0 004.79 1.52V6.79a4.85 4.85 0 01-1.02-.1z"/></svg>
            TikTok
          </a>
          <a class="cv-share-btn cv-share-btn--ig" href="${igLink}" target="_blank" rel="noopener" aria-label="Subir story en Instagram">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="#fff"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>
            Instagram
          </a>
        </div>

        <div class="cv-promo-footer">Reaparece cada 5 min · Solo para usuarios Free</div>
      </div>
    </div>
  `;

  return panel;
}

function _showPromoPanel() {
  return; // Promociones desactivadas

  if (document.getElementById(PROMO_PANEL_ID)) return;

  _injectPromoPanelStyles();
  const panel = _buildPromoPanel();
  document.body.appendChild(panel);

  // Botón cerrar
  document.getElementById('cv-promo-close-btn')?.addEventListener('click', () => {
    _closePromoPanel(panel);
  });

  // Copiar email
  document.getElementById('cv-promo-copy-email')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    navigator.clipboard.writeText('rimuruweb02@gmail.com').then(() => {
      btn.textContent = '✓ Copiado';
      btn.style.background = 'rgba(34,197,94,0.2)';
      btn.style.color = '#4ade80';
      btn.style.borderColor = 'rgba(34,197,94,0.3)';
      setTimeout(() => {
        btn.textContent = 'Copiar';
        btn.style.background = '';
        btn.style.color = '';
        btn.style.borderColor = '';
      }, 2000);
    }).catch(() => {});
  });

  // Guardar timestamp de cuando fue cerrado/mostrado para la lógica de reaparición
  localStorage.setItem(PROMO_DISMISS_KEY, Date.now().toString());
}

function _closePromoPanel(panel) {
  panel.classList.add('closing');
  panel.addEventListener('animationend', () => panel.remove(), { once: true });
  // Guardar timestamp de cierre
  localStorage.setItem(PROMO_DISMISS_KEY, Date.now().toString());

  // Programar reaparición en 5 minutos
  setTimeout(_showPromoPanel, PROMO_RESHOW_MS);
}

/**
 * Punto de entrada principal del panel promocional.
 * Reemplaza al antiguo injectGlobalPromoBanner().
 */
export function injectGlobalPromoBanner() {
  const path = window.location.pathname.toLowerCase();
  const excludes = ['watch', 'login', 'admin', 'perfil'];
  if (excludes.some(ex => path.includes(ex))) return;

  // No mostrar a usuarios Premium
  try {
    const profile = JSON.parse(localStorage.getItem('cineverse_profile') || '{}');
    if (profile.is_premium) return;
  } catch(e) {}

  // Mostrar con un retraso de 3 segundos para no interrumpir la carga inicial
  setTimeout(() => {
    _showPromoPanel();
  }, 3000);
}

// ══════════════════════════════════════════════════════════════
// NOTIFICACIÓN DE ACTUALIZACIÓN DE APK
// ══════════════════════════════════════════════════════════════

const CURRENT_APP_VER    = '1.3.2';   // ← Actualiza este valor con cada release
const UPDATE_NOTIF_ID    = 'cv-update-notif';
const UPDATE_STYLE_ID    = 'cv-update-notif-styles';
const DISMISSED_VER_KEY  = 'cv_update_dismissed_ver'; // Versión que el usuario ya descargó/descartó

function _injectUpdateNotifStyles() {
  if (document.getElementById(UPDATE_STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = UPDATE_STYLE_ID;
  s.textContent = `
    @keyframes cvUpdateSlideDown {
      from { opacity: 0; transform: translateY(-110%); }
      to   { opacity: 1; transform: translateY(0); }
    }
    @keyframes cvUpdateSlideUp {
      from { opacity: 1; transform: translateY(0); }
      to   { opacity: 0; transform: translateY(-110%); }
    }
    @keyframes cvUpdateGlow {
      0%,100% { box-shadow: 0 4px 20px rgba(59,130,246,0.3); }
      50%     { box-shadow: 0 6px 28px rgba(59,130,246,0.55); }
    }

    #${UPDATE_NOTIF_ID} {
      position: fixed;
      top: 80px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 99999;
      max-width: 460px;
      width: calc(100% - 32px);
      font-family: var(--font-ui, 'Outfit', sans-serif);
      animation: cvUpdateSlideDown 0.45s cubic-bezier(0.16,1,0.3,1) forwards;
    }

    #${UPDATE_NOTIF_ID}.closing {
      animation: cvUpdateSlideUp 0.35s ease forwards;
    }

    .cv-update-card {
      background: linear-gradient(135deg, #0a1628 0%, #0f1f3d 100%);
      border: 1px solid rgba(59,130,246,0.35);
      border-radius: 14px;
      padding: 14px 16px;
      display: flex;
      align-items: center;
      gap: 13px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.6);
      animation: cvUpdateGlow 2.5s ease-in-out infinite;
    }

    .cv-update-icon {
      width: 44px;
      height: 44px;
      background: linear-gradient(135deg, #3b82f6, #1d4ed8);
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.3rem;
      flex-shrink: 0;
      box-shadow: 0 4px 12px rgba(59,130,246,0.4);
    }

    .cv-update-content {
      flex: 1;
      min-width: 0;
    }

    .cv-update-title {
      color: #fff;
      font-size: 0.88rem;
      font-weight: 800;
      margin-bottom: 2px;
    }

    .cv-update-desc {
      color: rgba(255,255,255,0.55);
      font-size: 0.73rem;
      line-height: 1.4;
    }

    .cv-update-actions {
      display: flex;
      flex-direction: column;
      gap: 5px;
      flex-shrink: 0;
    }

    .cv-update-btn-primary {
      background: linear-gradient(135deg, #3b82f6, #1d4ed8);
      color: #fff;
      border: none;
      font-size: 0.72rem;
      font-weight: 700;
      padding: 6px 12px;
      border-radius: 8px;
      cursor: pointer;
      white-space: nowrap;
      text-decoration: none;
      display: block;
      text-align: center;
      transition: all 0.2s ease;
      font-family: var(--font-ui, 'Outfit', sans-serif);
    }
    .cv-update-btn-primary:hover {
      background: linear-gradient(135deg, #60a5fa, #2563eb);
      transform: scale(1.04);
    }

    .cv-update-btn-dismiss {
      background: transparent;
      color: rgba(255,255,255,0.35);
      border: none;
      font-size: 0.67rem;
      cursor: pointer;
      text-align: center;
      padding: 2px;
      transition: color 0.2s;
      font-family: var(--font-ui, 'Outfit', sans-serif);
    }
    .cv-update-btn-dismiss:hover { color: rgba(255,255,255,0.7); }

    @media (max-width: 480px) {
      .cv-update-card { flex-wrap: wrap; }
      .cv-update-actions { flex-direction: row; align-items: center; width: 100%; }
      .cv-update-btn-primary { flex: 1; }
    }
  `;
  document.head.appendChild(s);
}

function _closeUpdateNotif(el) {
  el.classList.add('closing');
  el.addEventListener('animationend', () => el.remove(), { once: true });
}

export function checkForAppUpdate() {
  // Desactivado para experiencia limpia sin interrupciones
  return;
}

/**
 * Retorna true si remoteVersion es MAYOR que localVersion (semver).
 */
function _isNewerThan(localVersion, remoteVersion) {
  if (!remoteVersion || remoteVersion === localVersion) return false;
  const local  = localVersion.split('.').map(Number);
  const remote = remoteVersion.split('.').map(Number);
  for (let i = 0; i < Math.max(local.length, remote.length); i++) {
    const l = local[i]  ?? 0;
    const r = remote[i] ?? 0;
    if (r > l) return true;
    if (r < l) return false;
  }
  return false;
}

// Auto-mount
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    renderNavbar();
    setTimeout(injectGlobalPromoBanner, 50);
    setTimeout(checkForAppUpdate, 1500);
    // Verificar alertas de estrenos in-app (silencioso, solo premium)
    import('../alerts.js').then(m => m.checkUpcomingAlerts()).catch(() => {});
    // #81 Centro de notificaciones + #84 Online status
    _initNotificationsAndOnline();
  });
} else {
  renderNavbar();
  setTimeout(injectGlobalPromoBanner, 50);
  setTimeout(checkForAppUpdate, 1500);
  import('../alerts.js').then(m => m.checkUpcomingAlerts()).catch(() => {});
  _initNotificationsAndOnline();
}

async function _initNotificationsAndOnline() {
  try {
    const { getSupabase } = await import('../supabase.js');
    const { getCurrentUser } = await import('../auth.js');
    const { NotificationCenter } = await import('../notifications.js');
    const { SocialManager } = await import('../social.js');

    const supabase = await getSupabase();
    if (!supabase) return;

    const userObj = await getCurrentUser().catch(() => null);
    if (!userObj) return;

    const userId = userObj.id;
    const profile = userObj.profile || {};

    // Iniciar centro de notificaciones
    const notifCenter = new NotificationCenter(userId);
    await notifCenter.init();

    // 1. Marcar usuario como online inmediatamente en BD
    await SocialManager.updateOnlineStatus(userId, true);

    // 2. Conectar al canal Realtime de Presencia para exactitud instantánea en admin
    let presenceChannel = null;
    try {
      presenceChannel = supabase.channel('cv-online-presence', {
        config: { presence: { key: userId } }
      });

      presenceChannel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await presenceChannel.track({
            id: userId,
            username: profile.username || userObj.email.split('@')[0],
            display_name: profile.display_name || profile.username || 'Usuario',
            avatar_url: profile.avatar_url || '',
            is_premium: !!profile.is_premium,
            is_admin: !!profile.is_admin,
            page: window.location.pathname.split('/').pop() || 'inicio',
            last_seen: new Date().toISOString()
          });
        }
      });
    } catch (e) {
      console.warn('[Presence] Fallback a DB heartbeat:', e);
    }

    // 3. Heartbeat regular cada 20s (mantiene frescura de last_seen)
    const heartbeatInterval = setInterval(() => {
      if (!document.hidden) {
        SocialManager.updateOnlineStatus(userId, true);
        if (presenceChannel) {
          presenceChannel.track({
            id: userId,
            username: profile.username || userObj.email.split('@')[0],
            display_name: profile.display_name || profile.username || 'Usuario',
            avatar_url: profile.avatar_url || '',
            is_premium: !!profile.is_premium,
            is_admin: !!profile.is_admin,
            page: window.location.pathname.split('/').pop() || 'inicio',
            last_seen: new Date().toISOString()
          }).catch(() => {});
        }
      }
    }, 20000);

    // 4. Salida limpia al cerrar o cambiar visibilidad
    const goOffline = () => {
      clearInterval(heartbeatInterval);
      if (presenceChannel) {
        try { presenceChannel.untrack(); } catch (_) {}
      }

      // Enviar PATCH con keepalive para garantizar actualización atómica al cerrar pestaña
      const supabaseUrl = supabase.supabaseUrl;
      const supabaseKey = supabase.supabaseKey;
      if (supabaseUrl && supabaseKey) {
        try {
          const body = JSON.stringify({ is_online: false, last_seen: new Date().toISOString() });
          fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${userId}`, {
            method: 'PATCH',
            keepalive: true,
            headers: {
              'Content-Type': 'application/json',
              'apikey': supabaseKey,
              'Authorization': `Bearer ${supabaseKey}`,
              'Prefer': 'return=minimal'
            },
            body: body
          }).catch(() => {});
        } catch (_) {}
      }
    };

    window.addEventListener('beforeunload', goOffline);

    let hiddenTimeout = null;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        // Si pasa más de 45 segundos oculta, marcar offline
        hiddenTimeout = setTimeout(() => {
          SocialManager.updateOnlineStatus(userId, false);
          if (presenceChannel) {
            try { presenceChannel.untrack(); } catch (_) {}
          }
        }, 45000);
      } else {
        if (hiddenTimeout) clearTimeout(hiddenTimeout);
        SocialManager.updateOnlineStatus(userId, true);
        if (presenceChannel) {
          presenceChannel.track({
            id: userId,
            username: profile.username || userObj.email.split('@')[0],
            display_name: profile.display_name || profile.username || 'Usuario',
            avatar_url: profile.avatar_url || '',
            is_premium: !!profile.is_premium,
            is_admin: !!profile.is_admin,
            page: window.location.pathname.split('/').pop() || 'inicio',
            last_seen: new Date().toISOString()
          }).catch(() => {});
        }
      }
    });

  } catch (e) {
    console.warn('[Navbar] Error inicializando notificaciones y presencia:', e);
  }
}