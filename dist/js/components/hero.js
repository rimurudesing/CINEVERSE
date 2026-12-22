/* ═══ cineverse/js/components/hero.js ═══ */

import { api } from '../api.js';
import { 
  buildTMDBImageURL, 
  formatYear, 
  formatRuntime, 
  formatRating, 
  truncateText, 
  getMediaType, 
  navigateTo 
} from '../utils.js';

export class HeroSpotlight {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.items = [];
    this.randomPool = [];
    this.forYouItems = [];
    this.currentSlide = 0;
    this.autoplayInterval = null;
    this.slideDuration = 7000; // 7 segundos
  }

  /**
   * Inicializa y renderiza el Hero rotativo.
   * @param {Array} trendingItems - Lista de 5 películas/series populares para destacar
   */
  async init(trendingItems) {
    if (!this.container || !trendingItems || trendingItems.length === 0) return;

    this.container.innerHTML = `<div class="spinner" style="margin: auto;"></div>`;

    const isTV = document.documentElement.classList.contains('tv-mode');
    const slideCount = isTV ? 3 : 5;

    // Cargar detalles extendidos para cada elemento de forma concurrente
    const detailPromises = trendingItems.slice(0, slideCount).map(async item => {
      const type = getMediaType(item);
      let details = null;
      if (type === 'movie') {
        details = await api.getMovieDetails(item.id);
      } else {
        details = await api.getTVDetails(item.id);
      }
      return {
        ...item,
        details: details || {}
      };
    });

    this.items = await Promise.all(detailPromises);
    if (this.randomPool.length === 0) {
      this.randomPool = trendingItems;
    }
    if (this.forYouItems.length === 0) {
      this.forYouItems = trendingItems.slice(0, 3).map((it, idx) => ({
        item: it,
        label: idx === 0 ? 'Top del momento' : idx === 1 ? 'Recomendación para ti' : 'Tendencia de hoy',
        badge: String(idx + 1)
      }));
    }
    this.render();
    this.startAutoplay();
    if (!isTV) {
      this.setupParallax();
    }
  }

  setTVEnhancements(forYouItems, randomPool) {
    if (Array.isArray(randomPool) && randomPool.length > 0) {
      this.randomPool = randomPool;
    }
    if (Array.isArray(forYouItems) && forYouItems.length > 0) {
      this.forYouItems = forYouItems;
      this.updateForYouWidgetDOM();
    }
  }

  buildForYouWidgetHTML() {
    const rows = (this.forYouItems || []).slice(0, 3).map((entry, idx) => {
      const it = entry.item;
      if (!it) return '';
      const type = getMediaType(it);
      const title = it.title || it.name || 'Destacado';
      const thumb = buildTMDBImageURL(it.backdrop_path || it.poster_path, 'w185');
      const iconText = entry.badge || (idx === 0 ? '1' : idx === 1 ? '✦' : '▶');
      return `
        <button class="tv-reco-row" data-id="${it.id}" data-type="${type}" type="button">
          <span class="tv-reco-row__num">${iconText}</span>
          <img class="tv-reco-row__thumb" src="${thumb}" alt="${title}" loading="lazy">
          <span class="tv-reco-row__info">
            <strong class="tv-reco-row__title">${title}</strong>
            <small class="tv-reco-row__sub">${entry.label || 'Para ti'}</small>
          </span>
          <span class="tv-reco-row__arrow">›</span>
        </button>
      `;
    }).join('');

    return `
      <div class="tv-for-you-widget" id="tv-for-you-widget">
        <div class="tv-for-you-widget__header">
          <span class="tv-for-you-widget__icon">⚡</span>
          <div>
            <strong>Para ti hoy</strong>
            <small>Recomendaciones personalizadas</small>
          </div>
        </div>
        <div class="tv-for-you-widget__list">
          ${rows}
        </div>
      </div>
    `;
  }

  updateForYouWidgetDOM() {
    const existing = this.container?.querySelector('#tv-for-you-widget');
    if (!existing) return;
    const temp = document.createElement('div');
    temp.innerHTML = this.buildForYouWidgetHTML();
    const fresh = temp.firstElementChild;
    if (fresh) {
      existing.replaceWith(fresh);
      this.bindForYouEvents();
    }
  }

  bindForYouEvents() {
    this.container?.querySelectorAll('.tv-reco-row').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.getAttribute('data-id');
        const type = e.currentTarget.getAttribute('data-type');
        if (!id) return;
        navigateTo('watch.html', type === 'tv' ? { id, type: 'tv', season: 1, episode: 1 } : { id, type: 'movie' });
      });
    });
  }

  render() {
    if (this.items.length === 0) return;

    let slidesHTML = '';
    let dotsHTML = '';

    this.items.forEach((item, index) => {
      const type = getMediaType(item);
      const title = item.title || item.name;
      const rating = formatRating(item.vote_average);
      const year = formatYear(item.release_date || item.first_air_date);
      const overview = truncateText(item.overview, 220);
      const isTV = document.documentElement.classList.contains('tv-mode');
      const backdrop = buildTMDBImageURL(item.backdrop_path, isTV ? 'w780' : 'original');
      const tagline = item.details.tagline ? `"${item.details.tagline}"` : '';

      // Determinar info de duración
      let durationStr = '';
      if (type === 'movie') {
        durationStr = formatRuntime(item.details.runtime);
      } else {
        const seasons = item.details.number_of_seasons || 1;
        durationStr = `${seasons} ${seasons === 1 ? 'Temporada' : 'Temporadas'}`;
      }

      // Generar pills de géneros
      let genrePills = '';
      let tvGenreLine = '';
      if (item.details.genres) {
        genrePills = item.details.genres.slice(0, 3).map(g => 
          `<span class="pill" style="padding: 0.15rem 0.6rem; font-size: 0.75rem; border-color: rgba(225,225,225,0.1); pointer-events: none;">${g.name}</span>`
        ).join('');
        tvGenreLine = item.details.genres.slice(0, 2).map(g => g.name).join(' • ');
      }

      const activeClass = index === 0 ? 'active' : '';
      const tvOverview = truncateText(item.overview, 145);

      slidesHTML += `
        <div class="hero__slide ${activeClass}" data-slide-index="${index}">
          <img class="hero__backdrop" src="${backdrop}" alt="${title}" decoding="async">
          <div class="hero__overlay"></div>
          ${isTV ? '' : '<div class="hero__grain"></div>'}
          <div class="container hero__container">
            <div class="hero__content">
              <span class="badge badge--red hero__badge">${type === 'movie' ? 'Película' : 'Serie'}</span>
              <h1 class="hero__title">${title}</h1>
              ${tagline ? `<p class="hero__tagline">${tagline}</p>` : ''}
              <div class="hero__meta">
                ${isTV ? `
                  <span class="hero__meta-item">${tvGenreLine || (type === 'movie' ? 'Película' : 'Serie')}</span>
                  <span class="hero__meta-item">•</span>
                  <span class="hero__meta-item">${year}</span>
                  <span class="hero__meta-item">•</span>
                  <span class="hero__meta-item hero__meta-rating">★ ${rating}</span>
                ` : `
                  <span class="hero__meta-item hero__meta-rating">★ ${rating}</span>
                  <span class="hero__meta-item" style="color: var(--text-secondary)">|</span>
                  <span class="hero__meta-item">${year}</span>
                  <span class="hero__meta-item" style="color: var(--text-secondary)">|</span>
                  <span class="hero__meta-item">${durationStr}</span>
                  <div class="hero__meta-genres" style="margin-left: 0.5rem;">
                    ${genrePills}
                  </div>
                `}
              </div>
              <p class="hero__overview">${isTV ? tvOverview : overview}</p>
              <div class="hero__actions">
                <button class="btn btn--primary hero-play-btn" data-id="${item.id}" data-type="${type}">
                  ${isTV ? '▶ Ver ahora' : '▶ Ver Trailer'}
                </button>
                <button class="btn btn--outline hero-info-btn" data-id="${item.id}" data-type="${type}">
                  ${isTV ? '+ Más info' : 'ℹ Más Info'}
                </button>
                ${isTV ? `<button class="btn btn--outline hero-random-btn" type="button">🔀 Aleatorio</button>` : ''}
              </div>
            </div>
          </div>
        </div>
      `;

      dotsHTML += `
        <div class="hero__dot ${activeClass}" data-dot-index="${index}"></div>
      `;
    });

    const isTVRender = document.documentElement.classList.contains('tv-mode');

    this.container.innerHTML = `
      <div class="hero__slides-container" style="height: 100%; width: 100%;">
        ${slidesHTML}
      </div>
      ${isTVRender ? this.buildForYouWidgetHTML() : ''}
      <div class="hero__indicators hero__slide-timer">
        ${dotsHTML}
      </div>
    `;

    this.bindEvents();
  }

  bindEvents() {
    // Escuchar clicks en indicadores/dots
    const dots = this.container.querySelectorAll('.hero__dot');
    dots.forEach(dot => {
      dot.addEventListener('click', (e) => {
        const index = parseInt(e.target.getAttribute('data-dot-index'));
        this.goToSlide(index);
      });
    });

    // Control de botones de acción
    this.container.querySelectorAll('.hero-play-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.getAttribute('data-id');
        const type = e.currentTarget.getAttribute('data-type');
        if (document.documentElement.classList.contains('tv-mode')) {
          if (type === 'tv') {
            navigateTo('watch.html', { id, type: 'tv', season: 1, episode: 1 });
          } else {
            navigateTo('watch.html', { id, type: 'movie' });
          }
          return;
        }
        navigateTo('info.html', { id, type, playTrailer: 'true' });
      });
    });

    this.container.querySelectorAll('.hero-info-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.getAttribute('data-id');
        const type = e.currentTarget.getAttribute('data-type');
        navigateTo('info.html', { id, type });
      });
    });

    this.container.querySelectorAll('.hero-random-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const pool = (this.randomPool && this.randomPool.length > 0) ? this.randomPool : this.items;
        if (!pool || pool.length === 0) return;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        const type = getMediaType(pick);
        navigateTo('watch.html', type === 'tv' ? { id: pick.id, type: 'tv', season: 1, episode: 1 } : { id: pick.id, type: 'movie' });
      });
    });

    this.bindForYouEvents();
  }

  goToSlide(index) {
    if (index === this.currentSlide) return;

    const slides = this.container.querySelectorAll('.hero__slide');
    const dots = this.container.querySelectorAll('.hero__dot');

    // Quitar activas de actual
    slides[this.currentSlide].classList.remove('active');
    dots[this.currentSlide].classList.remove('active');

    // Poner activas a la nueva
    this.currentSlide = index;
    slides[this.currentSlide].classList.add('active');
    dots[this.currentSlide].classList.add('active');

    // Reiniciar autoplay para reiniciar timer visual
    this.startAutoplay();
  }

  startAutoplay() {
    clearInterval(this.autoplayInterval);
    if (document.documentElement.classList.contains('tv-mode')) return;
    this.autoplayInterval = setInterval(() => {
      const nextSlide = (this.currentSlide + 1) % this.items.length;
      this.goToSlide(nextSlide);
    }, this.slideDuration);
  }

  setupParallax() {
    window.addEventListener('scroll', () => {
      const scrollOffset = window.scrollY;
      const backdrops = this.container.querySelectorAll('.hero__backdrop');
      backdrops.forEach(img => {
        // Desplazamiento suave para efecto parallax
        img.style.transform = `translateY(${scrollOffset * 0.4}px)`;
      });
    });
  }
}
export default HeroSpotlight;
