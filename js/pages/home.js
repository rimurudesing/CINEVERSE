/* ═══ cineverse/js/pages/home.js ═══ */

import { api } from '../api.js';
import { HeroSpotlight } from '../components/hero.js';
import { Carousel } from '../components/carousel.js';
import { createMovieCard } from '../components/movieCard.js';
import { GenreFilter } from '../components/genreFilter.js';
import { initPageTransition, buildTMDBImageURL, navigateTo, getMediaType } from '../utils.js';
import { initCustomCursor } from '../cursor.js';
import '../components/navbar.js';
import { skeleton } from '../components/skeleton.js';
import { getHistory } from '../history.js';

class HomePageController {
  constructor() {
    this.heroSpotlight = new HeroSpotlight('hero-spotlight-root');
    this.topRatedMoviesPage = 1;
    this.topRatedTVPage = 1;
    this.activeGenreId = 'all';
  }

  async init() {
    // 1. Inicializar animación de entrada y cursor
    initPageTransition();
    initCustomCursor();

    // 2. Mostrar loaders iniciales en las secciones
    this.showInitialLoaders();

    try {
      const isTV = document.documentElement.classList.contains('tv-mode');

      // En TV cargamos solo las filas esenciales para máxima fluidez tipo Netflix (sin 140 tarjetas en RAM)
      const [trendingRes, secondaryResults] = await Promise.all([
        api.getTrending('all', 'week').catch(() => []),
        Promise.allSettled([
          api.getNowPlaying(1),
          api.getOnAir(1),
          isTV ? Promise.resolve(null) : api.getUpcoming(1),
          isTV ? Promise.resolve(null) : api.getTopRated('movie', 1),
          isTV ? Promise.resolve(null) : api.getTopRated('tv', 1),
          api.discoverAnime({ page: 1 })
        ])
      ]);

      const trendingList = Array.isArray(trendingRes) ? trendingRes : (trendingRes?.results || []);
      if (trendingList.length > 0) {
        this.heroSpotlight.init(trendingList.slice(0, isTV ? 3 : 5));
        if (!isTV) {
          new Carousel('#trending-carousel', trendingList, 'Tendencias', 'Esta Semana');
        }
      }

      const [nowPlayingList, onAirTVList, upcomingList, topMovies, topTV, animeData] =
        secondaryResults.map(r => r.status === 'fulfilled' ? r.value : null);

      const animeItems = animeData ? (Array.isArray(animeData) ? animeData : (animeData.results || [])) : [];

      if (isTV) {
        // Pool para botón Aleatorio y Widget "Para ti hoy"
        const randomPool = [...trendingList, ...(nowPlayingList || []), ...(onAirTVList || [])].filter(Boolean);
        let historyTop = null;
        try {
          const hist = await getHistory(1);
          if (Array.isArray(hist) && hist.length > 0) historyTop = hist[0];
        } catch (_) {}

        const forYouItems = [
          trendingList[1] || trendingList[0] ? { item: trendingList[1] || trendingList[0], label: 'Top del momento', badge: '1' } : null,
          (nowPlayingList && nowPlayingList[0]) ? { item: nowPlayingList[0], label: 'Recomendación para ti', badge: '✦' } : null,
          historyTop ? { item: historyTop, label: 'Continúa donde lo dejaste', badge: '▶' }
            : (animeItems[0] ? { item: animeItems[0], label: 'Destacado Anime', badge: '▶' } : null)
        ].filter(Boolean);

        this.heroSpotlight.setTVEnhancements(forYouItems, randomPool);

        // Fila 1: Top 10 del momento con números grandes
        this.renderTVTop10(trendingList.slice(0, 10));

        // Fila 2: Categorías horizontales con mini-backdrops
        this.renderTVCategories(randomPool);

        // Fila 3+: Carruseles compactos (Lo Mejor Del 2026, Series, Anime)
        const trendEl = document.querySelector('#trending-carousel');
        if (trendEl) trendEl.style.display = 'none';
        if (nowPlayingList) new Carousel('#nowplaying-carousel', nowPlayingList, 'Lo Mejor Del 2026', 'En Cines');
        if (onAirTVList)    new Carousel('#onair-carousel',     onAirTVList,    'Series en Emisión', 'En Emisión');
        if (animeItems.length > 0) new Carousel('#anime-carousel', animeItems, 'Anime Popular 🎌', 'Japón');

        // Ocultar grids pesados inferiores en TV para evitar lag y consumo de RAM
        ['#top-movies-grid', '#top-tv-grid', '#genre-explore-grid', '#upcoming-carousel'].forEach(sel => {
          const el = document.querySelector(sel);
          const sec = el ? el.closest('section') : null;
          if (sec) sec.style.display = 'none';
          else if (el) el.style.display = 'none';
        });
        return;
      }

      if (nowPlayingList) new Carousel('#nowplaying-carousel', nowPlayingList, 'En Cartelera Ahora', 'En Cines');
      if (onAirTVList)    new Carousel('#onair-carousel',     onAirTVList,    'Series en Emisión',  'En Emisión');
      if (upcomingList)   new Carousel('#upcoming-carousel',  upcomingList,   'Próximos Estrenos',  'Próximamente');
      if (animeItems.length > 0) new Carousel('#anime-carousel', animeItems, 'Anime Popular 🎌', 'Japón');

      // RENDER INMEDIATO DE GRIDS PRINCIPALES — Cero demoras, cero skeletons atascados
      if (topMovies) this.renderTopRatedGrid('movie', topMovies);
      if (topTV)     this.renderTopRatedGrid('tv',    topTV);
      this.initGenreExplorer();

      // Cargas secundarias asíncronas en segundo plano (no bloquean)
      (async () => {
        let historyItems = [];
        try {
          historyItems = (await getHistory(12)) || [];
          if (historyItems.length > 0) {
            const rootCont = document.querySelector('#continue-watching-root');
            if (rootCont) {
              rootCont.style.display = 'block';
              new Carousel('#continue-watching-carousel', historyItems, 'Continuar Viendo', 'Tu Historial');
            }
          }
        } catch (e) {
          console.warn('Error cargando historial:', e);
        }

        try {
          const lastWatched = (Array.isArray(historyItems) && historyItems.length > 0) ? historyItems[0] : null;
          const recGenre = (lastWatched?.genre_ids?.[0]) || 28;
          const recommended = await api.discoverByGenre(recGenre, 'movie', 1);
          if (recommended && recommended.length > 0) {
            const recRoot = document.querySelector('#recommended-root');
            if (recRoot) {
              recRoot.style.display = 'block';
              new Carousel('#recommended-carousel', recommended, '⭐ Recomendado para Ti', 'Personalizado');
            }
          }
        } catch (e) {
          console.warn('Error cargando recomendados:', e);
        }
      })();

      (async () => {
        try {
          const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
          let userRegion = 'MX';
          if (tz.includes('Europe') || tz.includes('Madrid')) userRegion = 'ES';
          else if (tz.includes('Buenos_Aires')) userRegion = 'AR';
          else if (tz.includes('Bogota')) userRegion = 'CO';
          else if (tz.includes('Santiago')) userRegion = 'CL';
          else if (tz.includes('Lima')) userRegion = 'PE';

          const regionMovies = await api.getTrendingByRegion('movie', userRegion);
          if (regionMovies && regionMovies.length > 0) {
            const regionRoot = document.querySelector('#region-trending-root');
            if (regionRoot) {
              regionRoot.style.display = 'block';
              new Carousel('#region-trending-carousel', regionMovies, `Tendencias en tu País (${userRegion})`, 'Populares');
            }
          }
        } catch (e) {
          console.warn('Error cargando tendencias de región:', e);
        }
      })();

    } catch (error) {
      console.error('Error al inicializar la página de inicio:', error);
    }
  }

  renderTVTop10(items) {
    const sec = document.getElementById('tv-top10-section');
    if (!sec || !items || items.length === 0) return;
    sec.style.display = 'block';
    sec.className = 'carousel-section tv-top10-section';

    const cardsHTML = items.map((item, idx) => {
      const num = idx + 1;
      const title = item.title || item.name || 'Título';
      const poster = buildTMDBImageURL(item.poster_path, 'w185');
      const badgeText = idx < 3 ? 'RECIENTE' : 'TOP';
      return `
        <button class="tv-top10-card" data-idx="${idx}" type="button">
          <span class="tv-top10-card__num" aria-hidden="true">${num}</span>
          <div class="tv-top10-card__poster-wrap">
            <span class="tv-top10-card__badge ${idx < 3 ? 'is-new' : ''}">${badgeText}</span>
            <img class="tv-top10-card__img" src="${poster}" alt="${title}" loading="lazy">
            <div class="tv-top10-card__title">${title}</div>
          </div>
        </button>
      `;
    }).join('');

    sec.innerHTML = `
      <div class="tv-row-header">
        <h2 class="tv-row-title"><span>🔥</span> Top 10 del momento</h2>
      </div>
      <div class="carousel-section__viewport tv-row-viewport">
        <div class="carousel-section__track tv-top10-track">
          ${cardsHTML}
        </div>
      </div>
    `;

    sec.querySelectorAll('.tv-top10-card').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-idx'), 10);
        const item = items[idx];
        if (!item) return;
        if (typeof window.openNetflixQuickModal === 'function') {
          window.openNetflixQuickModal(item);
        } else {
          const type = getMediaType(item);
          navigateTo('info.html', { id: item.id, type });
        }
      });
    });
  }

  renderTVCategories(pool) {
    const sec = document.getElementById('tv-categories-section');
    if (!sec) return;
    sec.style.display = 'block';
    sec.className = 'carousel-section tv-categories-section';

    const categories = [
      { id: 28,    name: 'Acción',          icon: '💥' },
      { id: 878,   name: 'Ciencia ficción', icon: '🚀' },
      { id: 18,    name: 'Drama',           icon: '🎭' },
      { id: 35,    name: 'Comedia',         icon: '😂' },
      { id: 53,    name: 'Thriller',        icon: '🔪' },
      { id: 12,    name: 'Aventura',        icon: '🗺️' },
      { id: 16,    name: 'Animación',       icon: '✨' },
      { id: 99,    name: 'Documentales',    icon: '🎬' },
      { id: 27,    name: 'Terror',          icon: '👻' }
    ];

    const withBackdrops = (pool || []).filter(it => it && it.backdrop_path);

    const cardsHTML = categories.map((cat, idx) => {
      const matched = withBackdrops.find(it => (it.genre_ids || []).includes(cat.id)) || withBackdrops[idx % Math.max(1, withBackdrops.length)];
      const bgUrl = matched ? buildTMDBImageURL(matched.backdrop_path, 'w300') : '';
      return `
        <a href="peliculas.html?genre=${cat.id}" class="tv-category-card">
          ${bgUrl ? `<img class="tv-category-card__bg" src="${bgUrl}" alt="" loading="lazy">` : ''}
          <span class="tv-category-card__shade"></span>
          <span class="tv-category-card__label"><span>${cat.icon}</span> ${cat.name}</span>
        </a>
      `;
    }).join('');

    sec.innerHTML = `
      <div class="tv-row-header">
        <h2 class="tv-row-title"><span>⊞</span> Categorías</h2>
      </div>
      <div class="carousel-section__viewport tv-row-viewport">
        <div class="carousel-section__track tv-categories-track">
          ${cardsHTML}
        </div>
      </div>
    `;
  }

  showInitialLoaders() {
    // Inyectar skeleton loaders de las carruseles y grids
    const carouselRoots = [
      '#trending-carousel',
      '#nowplaying-carousel',
      '#onair-carousel',
      '#anime-carousel',
      '#upcoming-carousel'
    ];
    carouselRoots.forEach(selector => {
      const container = document.querySelector(selector);
      if (container) {
        container.innerHTML = `
          <div class="carousel-section__header">
            <h2 class="carousel-section__title" style="width: 150px; height: 30px; background-color: var(--bg-secondary); border-radius: var(--radius-sm);"></h2>
          </div>
          <div class="carousel-section__track" style="overflow: hidden;">
            ${skeleton.cards(6)}
          </div>
        `;
      }
    });

    const grids = ['#top-movies-grid', '#top-tv-grid', '#genre-explore-grid'];
    grids.forEach(selector => {
      const grid = document.querySelector(selector);
      if (grid) {
        grid.innerHTML = skeleton.cards(8);
      }
    });
  }

  /**
   * Renderiza el listado inicial de películas/series en su respectivo grid
   */
  renderTopRatedGrid(type, results) {
    const gridSelector = type === 'movie' ? '#top-movies-grid' : '#top-tv-grid';
    const grid = document.querySelector(gridSelector);
    if (!grid || !results) return;

    grid.innerHTML = '';
    results.slice(0, 8).forEach(item => {
      const card = createMovieCard(item, { size: 'md', showType: false });
      grid.appendChild(card);
    });

    // Configurar botón "Cargar más"
    const loadMoreBtn = document.getElementById(`load-more-${type}-btn`);
    if (loadMoreBtn) {
      loadMoreBtn.addEventListener('click', async () => {
        loadMoreBtn.disabled = true;
        loadMoreBtn.textContent = 'Cargando...';
        
        if (type === 'movie') {
          this.topRatedMoviesPage++;
          const newMovies = await api.getTopRated('movie', this.topRatedMoviesPage);
          this.appendCardsToGrid(grid, newMovies);
        } else {
          this.topRatedTVPage++;
          const newTV = await api.getTopRated('tv', this.topRatedTVPage);
          this.appendCardsToGrid(grid, newTV);
        }

        loadMoreBtn.disabled = false;
        loadMoreBtn.textContent = 'Cargar más';
      });
    }
  }

  appendCardsToGrid(grid, items) {
    if (!items || items.length === 0) return;
    items.forEach(item => {
      const card = createMovieCard(item, { size: 'md', showType: false });
      grid.appendChild(card);
    });
  }

  /**
   * Inicializa la sección interactiva "Explora por Género"
   */
  initGenreExplorer() {
    const filterContainer = document.getElementById('genre-filter-root');
    const grid = document.getElementById('genre-explore-grid');
    if (!filterContainer || !grid) return;

    // Callback ejecutado al alternar los géneros
    const handleSelectGenre = async (genreId) => {
      this.activeGenreId = genreId;
      grid.style.opacity = '0.3'; // Efecto fade transitorio
      
      try {
        let results = [];
        if (genreId === 'all') {
          results = await api.getPopular('movie', 1);
        } else {
          // Filtrar películas por el id del género
          const data = await api.discoverMovies({ with_genres: genreId, page: 1 });
          results = data.results || [];
        }

        grid.innerHTML = '';
        grid.style.opacity = '1';

        if (results.length === 0) {
          grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--text-muted); padding: 3rem;">No se encontraron películas de este género</div>`;
          return;
        }

        results.slice(0, 8).forEach(item => {
          const card = createMovieCard(item, { size: 'md', showType: true });
          grid.appendChild(card);
        });

      } catch (err) {
        console.error("Error al cargar películas del género:", err);
        grid.style.opacity = '1';
      }
    };

    // Crear píldoras de filtros de géneros
    new GenreFilter(filterContainer, handleSelectGenre);

    // Cargar género inicial ("Todos" / popular)
    handleSelectGenre('all');
  }
}

// Inicializar el controlador cuando cargue la página
const controller = new HomePageController();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => controller.init());
} else {
  controller.init();
}
