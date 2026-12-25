import { CREATOR, CATEGORIES, PIPELINE, WORKS } from './data.js';

/* ============================================================================
   State & Helpers
   ============================================================================ */
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canHoverPointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

const state = {
  activeCategory: 'All',
  activeView: 'grid',
  activeHeroSlug: 'mosasu-global-brand-film',
  heroMuted: true,
  filteredWorks: [...WORKS],
  modalSlug: null,
  lastFocused: null,
  toastTimer: null,
};

const heroWorks = WORKS
  .filter((w) => w.isHeroFeatured && w.hasLocalVideo && w.orientation === 'landscape')
  .sort((a, b) => a.heroOrder - b.heroOrder);

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function formatTC(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function showToast(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 2400);
}

/* ============================================================================
   Header, Scroll Progress & Active Section
   ============================================================================ */
function initHeader() {
  const header = $('#siteHeader');
  const progressBar = $('#scrollProgressBar');
  const mobileMenuBtn = $('#mobileMenuBtn');
  const mobileNav = $('#mobileNav');
  const navLinks = $$('.site-nav .nav-link');

  const updateScroll = () => {
    const y = window.scrollY;
    header.classList.toggle('is-scrolled', y > 24);
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, y / maxScroll));
    progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
  };

  window.addEventListener('scroll', updateScroll, { passive: true });
  updateScroll();

  if (mobileMenuBtn && mobileNav) {
    mobileMenuBtn.addEventListener('click', () => {
      const expanded = mobileMenuBtn.getAttribute('aria-expanded') === 'true';
      mobileMenuBtn.setAttribute('aria-expanded', String(!expanded));
      mobileNav.hidden = expanded;
    });

    $$('.mobile-nav-link', mobileNav).forEach((link) => {
      link.addEventListener('click', () => {
        mobileMenuBtn.setAttribute('aria-expanded', 'false');
        mobileNav.hidden = true;
      });
    });
  }

  // Highlight active nav section on scroll
  const sections = ['work', 'tools', 'about', 'contact']
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  if ('IntersectionObserver' in window && sections.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.id;
          navLinks.forEach((a) => {
            a.classList.toggle('is-active', a.getAttribute('href') === `#${id}`);
          });
        });
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: 0 }
    );
    sections.forEach((s) => observer.observe(s));
  }
}

/* ============================================================================
   Hero Screening Stage
   ============================================================================ */
function initHero() {
  const stage = $('#heroStage');
  const ambient = $('#heroAmbient');
  const poster = $('#heroPoster');
  const video = $('#heroVideo');
  const nowTitle = $('#heroNowTitle');
  const timecode = $('#heroTimecode');
  const progressFill = $('#heroProgressFill');
  const switcher = $('#heroSwitcher');
  const watchBtn = $('#heroWatchBtn');
  const muteBtn = $('#heroMuteBtn');
  const muteLabel = $('#heroMuteLabel');
  const headerSoundBtn = $('#headerSoundBtn');
  const headerSoundLabel = $('.sound-label', headerSoundBtn);

  const syncMuteUI = () => {
    const soundOn = !state.heroMuted;
    video.muted = state.heroMuted;
    muteBtn.setAttribute('aria-pressed', String(soundOn));
    muteBtn.setAttribute('aria-label', soundOn ? 'Mute hero preview' : 'Unmute hero preview');
    muteLabel.textContent = soundOn ? 'Sound On' : 'Sound Off';
    headerSoundBtn.setAttribute('aria-pressed', String(soundOn));
    headerSoundBtn.setAttribute('aria-label', soundOn ? 'Mute hero preview' : 'Unmute hero preview');
    if (headerSoundLabel) headerSoundLabel.textContent = soundOn ? 'Sound On' : 'Muted';
  };

  const portraitCard = $('#heroPortraitCard');
  const portraitFrame = $('#heroPortraitFrame');
  const portraitImg = $('#heroPortraitImg');
  const verticalVideo = $('#heroVerticalVideo');
  const backPhotosBtn = $('#heroBackPhotosBtn');

  const showPortraitReel = (work) => {
    if (!verticalVideo || !portraitFrame || !portraitCard) return;
    portraitFrame.classList.add('is-vertical-reel');
    portraitCard.classList.add('is-vertical-reel');
    verticalVideo.hidden = false;
    if (backPhotosBtn) backPhotosBtn.hidden = false;
    if (portraitImg) portraitImg.style.opacity = '0';
    verticalVideo.poster = work.poster;
    verticalVideo.src = work.localVideo;
    verticalVideo.muted = state.heroMuted;
    verticalVideo.load();
    if (!prefersReducedMotion && !state.modalSlug) {
      verticalVideo.play().catch(() => {});
    }
  };

  const restorePhotosView = () => {
    if (!verticalVideo || !portraitFrame || !portraitCard) return;
    verticalVideo.pause();
    verticalVideo.hidden = true;
    portraitFrame.classList.remove('is-vertical-reel');
    portraitCard.classList.remove('is-vertical-reel');
    if (backPhotosBtn) backPhotosBtn.hidden = true;
    if (portraitImg) portraitImg.style.opacity = '1';
  };

  if (backPhotosBtn) {
    backPhotosBtn.addEventListener('click', () => {
      restorePhotosView();
      const firstLandscape = heroWorks.find((w) => w.orientation === 'landscape');
      if (firstLandscape && state.activeHeroSlug !== firstLandscape.slug) {
        loadHeroReel(firstLandscape.slug, true);
      }
    });
  }

  const toggleHeroSound = () => {
    state.heroMuted = !state.heroMuted;
    syncMuteUI();
    if (verticalVideo && !verticalVideo.hidden) {
      verticalVideo.muted = state.heroMuted;
      if (!state.heroMuted && verticalVideo.paused && !state.modalSlug) {
        verticalVideo.play().catch(() => {});
      }
    } else if (!state.heroMuted && video.paused && !state.modalSlug) {
      video.play().catch(() => {});
    }
  };

  const loadHeroReel = (slug, autoPlay = true) => {
    const work = heroWorks.find((w) => w.slug === slug) || heroWorks[0];
    if (!work) return;
    state.activeHeroSlug = work.slug;

    // Quiet atmospheric widescreen loop in background; Sarabjeet's photo & intro stay the sole spotlight
    restorePhotosView();
    stage.classList.remove('is-portrait');
    ambient.style.backgroundImage = `url('${work.poster}')`;

    poster.src = work.poster;
    poster.alt = '';
    if (nowTitle) nowTitle.textContent = work.title;
    if (progressFill) progressFill.style.width = '0%';
    if (timecode) timecode.textContent = `00:00 / ${work.durationLabel || '00:00'}`;

    video.classList.remove('is-playing');
    video.poster = work.poster;
    if (work.localVideo) { video.src = work.localVideo; video.load(); }
    video.muted = state.heroMuted;
    video.loop = heroWorks.length <= 1;

    if (false && autoPlay) {
      const p = video.play();
      if (p && typeof p.then === 'function') {
        p.then(() => video.classList.add('is-playing')).catch(() => {});
      }
    }

    if (switcher) {
      $$('.switcher-btn', switcher).forEach((btn) => {
        const active = btn.dataset.slug === work.slug;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
    }
  };

  // Auto-advance quietly between widescreen background reels
  video.addEventListener('ended', () => {
    if (heroWorks.length > 1) {
      const idx = heroWorks.findIndex((w) => w.slug === state.activeHeroSlug);
      const next = heroWorks[(idx + 1) % heroWorks.length];
      if (next) loadHeroReel(next.slug, true);
    }
  });

  if (switcher) {
    switcher.innerHTML = heroWorks
      .map(
        (work, idx) => `
        <button
          type="button"
          role="tab"
          class="switcher-btn${idx === 0 ? ' is-active' : ''}"
          data-slug="${escapeHtml(work.slug)}"
          aria-selected="${idx === 0 ? 'true' : 'false'}"
          title="${escapeHtml(work.title)} (${work.format})"
        >
          <span class="switcher-num">0${idx + 1} · ${work.format}</span>
          <span class="switcher-label">${escapeHtml(work.shortTitle)}</span>
        </button>`
      )
      .join('');

    $$('.switcher-btn', switcher).forEach((btn) => {
      btn.addEventListener('click', () => loadHeroReel(btn.dataset.slug, true));
    });
  }

  video.addEventListener('playing', () => {
    video.classList.add('is-playing');
  });

  const onHeroTimeUpdate = (el) => {
    if (!timecode || !progressFill) return;
    const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
    const cur = el.currentTime || 0;
    timecode.textContent = `${formatTC(cur)} / ${formatTC(dur || heroWorks.find((w) => w.slug === state.activeHeroSlug)?.durationSec || 0)}`;
    if (dur > 0) {
      progressFill.style.width = `${Math.min(100, (cur / dur) * 100).toFixed(2)}%`;
    }
  };

  video.addEventListener('timeupdate', () => {
    if (!stage.classList.contains('is-portrait')) onHeroTimeUpdate(video);
  });

  if (verticalVideo) {
    verticalVideo.addEventListener('timeupdate', () => {
      if (stage.classList.contains('is-portrait') && !verticalVideo.hidden) onHeroTimeUpdate(verticalVideo);
    });
  }

  if (watchBtn) {
    watchBtn.addEventListener('click', () => {
      openModal(state.activeHeroSlug, { unmute: true });
    });
  }

  muteBtn.addEventListener('click', toggleHeroSound);
  headerSoundBtn.addEventListener('click', toggleHeroSound);

  syncMuteUI();
  loadHeroReel(state.activeHeroSlug, true);

  // Expose pause/resume for modal coordination
  return {
    pause() {
      video.pause();
    },
    resume() {
      if (!prefersReducedMotion && !state.modalSlug) {
        video.muted = state.heroMuted;
        video.play().catch(() => {});
      }
    },
  };
}

/* ============================================================================
   Static Sections Hydration (Facts, Pipeline, About)
   ============================================================================ */
function renderStaticSections() {
  const factsGrid = $('#factsGrid');
  if (factsGrid) {
    factsGrid.innerHTML = CREATOR.stats
      .map(
        (s) => `
        <div class="fact-item">
          <dt class="fact-label">${escapeHtml(s.label)}</dt>
          <dd class="fact-value">${escapeHtml(s.value)}</dd>
        </div>`
      )
      .join('');
  }

  const pipelineGrid = $('#pipelineGrid');
  if (pipelineGrid) {
    pipelineGrid.innerHTML = PIPELINE.map(
      (step) => `
      <li class="pipeline-step reveal">
        <span class="step-num mono">${escapeHtml(step.step)}</span>
        <h3 class="step-title">${escapeHtml(step.title)}</h3>
        <p class="step-summary">${escapeHtml(step.summary)}</p>
        <div class="step-tools">
          ${step.tools.map((t) => `<span class="tool-chip">${escapeHtml(t)}</span>`).join('')}
        </div>
      </li>`
    ).join('');
  }

  const aboutBio = $('#aboutBio');
  if (aboutBio) {
    aboutBio.innerHTML = CREATOR.bio.map((p) => `<p>${escapeHtml(p)}</p>`).join('');
  }

  const eduList = $('#educationList');
  if (eduList) {
    eduList.innerHTML = CREATOR.education
      .map(
        (e) => `
        <li>
          ${escapeHtml(e.degree)}
          <span>${escapeHtml(e.institution)} · ${escapeHtml(e.detail)}</span>
        </li>`
      )
      .join('');
  }

  const baseLine = $('#baseLine');
  const langLine = $('#langLine');
  if (baseLine) baseLine.textContent = 'Open for freelance & studio collaborations';
  if (langLine) langLine.textContent = CREATOR.languages.join(' · ');

  const expList = $('#experienceList');
  if (expList) {
    expList.innerHTML = CREATOR.experience
      .map(
        (exp) => `
        <article class="exp-row">
          <div class="exp-head">
            <h4 class="exp-company">${escapeHtml(exp.company)}</h4>
            <span class="exp-duration">${escapeHtml(exp.duration)} · ${escapeHtml(exp.mode)}</span>
          </div>
          <p class="exp-role">${escapeHtml(exp.role)}</p>
          <ul class="exp-highlights">
            ${exp.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}
          </ul>
        </article>`
      )
      .join('');
  }

  const toolkitGrid = $('#toolkitGrid');
  if (toolkitGrid) {
    toolkitGrid.innerHTML = CREATOR.tools
      .map(
        (t) => `
        <div class="toolkit-card">
          <span class="toolkit-name">${escapeHtml(t.name)}</span>
          <span class="toolkit-group">${escapeHtml(t.group)}</span>
        </div>`
      )
      .join('');
  }

  const avail = $('#footerAvailability');
  if (avail) avail.textContent = `${CREATOR.availability}.`;
}

/* ============================================================================
   Hover Video Preview Manager (Grid cards)
   ============================================================================ */
let activeHoverStopper = null;

function stopActiveHoverPreview() {
  if (typeof activeHoverStopper === 'function') {
    activeHoverStopper();
    activeHoverStopper = null;
  }
}

function attachHoverPreview(triggerEl, work) {
  if (!work.hasLocalVideo || !canHoverPointer || prefersReducedMotion) return;
  const video = $('.card-preview', triggerEl);
  if (!video) return;

  let timer = null;

  const stop = () => {
    clearTimeout(timer);
    timer = null;
    video.classList.remove('is-playing');
    triggerEl.classList.remove('is-previewing');
    if (video.getAttribute('src')) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    if (activeHoverStopper === stop) activeHoverStopper = null;
  };

  triggerEl.addEventListener('pointerenter', () => {
    if (state.modalSlug) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (state.modalSlug) return;
      if (activeHoverStopper && activeHoverStopper !== stop) {
        activeHoverStopper();
      }
      activeHoverStopper = stop;
      video.src = work.localVideo;
      video.muted = true;
      const p = video.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (activeHoverStopper === stop) {
            video.classList.add('is-playing');
            triggerEl.classList.add('is-previewing');
          }
        }).catch(() => {});
      }
    }, 120);
  });

  triggerEl.addEventListener('pointerleave', stop);
  triggerEl.addEventListener('blur', stop);
}

/* ============================================================================
   Work Card Templates
   ============================================================================ */
function buildMediaInner(work, extraClass = '') {
  const badgeCls = work.hasLocalVideo ? 'badge badge-local' : 'badge badge-drive';
  const durText = work.durationLabel || work.format;

  if (work.isBlankPoster) {
    return `
      <div class="card-slate-plate">
        <span class="slate-corner tl" aria-hidden="true"></span>
        <span class="slate-corner tr" aria-hidden="true"></span>
        <span class="slate-corner bl" aria-hidden="true"></span>
        <span class="slate-corner br" aria-hidden="true"></span>
        <p class="slate-kicker mono">Archive Frame · ${escapeHtml(work.format)}</p>
        <div class="slate-center">
          <p class="slate-title">${escapeHtml(work.shortTitle)}</p>
          <p class="slate-sub mono">${escapeHtml(work.client)}</p>
        </div>
        <p class="slate-foot mono">Stream on Drive ↗</p>
      </div>
      <div class="card-hud-top">
        <span class="${badgeCls}">${escapeHtml(work.sourceBadge)}</span>
        <span class="card-dur">${escapeHtml(durText)}</span>
      </div>`;
  }

  return `
    <img
      class="card-poster ${extraClass}"
      src="${escapeHtml(work.poster)}"
      alt="${escapeHtml(work.title)} — ${escapeHtml(work.client)}"
      loading="lazy"
      decoding="async"
    />
    ${work.hasLocalVideo ? '<video class="card-preview" muted loop playsinline preload="none" aria-hidden="true"></video>' : ''}
    <div class="card-scrim" aria-hidden="true"></div>
    <div class="card-hud-top">
      <span class="${badgeCls}">${escapeHtml(work.sourceBadge)}</span>
      <span class="card-dur">${escapeHtml(durText)}</span>
    </div>
    <span class="card-play-indicator" aria-hidden="true">
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <path d="M3 1.75L12 7L3 12.25V1.75Z" fill="currentColor" />
      </svg>
    </span>`;
}

function buildWorkCard(work) {
  const frameClass = `card-frame is-${work.orientation}${work.isDarkPoster ? ' is-dark-poster' : ''}`;
  return `
    <button
      type="button"
      class="work-card"
      data-slug="${escapeHtml(work.slug)}"
      aria-label="Screen ${escapeHtml(work.title)} (${work.format}, ${work.hasLocalVideo ? 'Local preview' : 'Google Drive stream'})"
    >
      <div class="${frameClass}">
        ${buildMediaInner(work)}
      </div>
      <div class="card-caption">
        <div class="card-title-row">
          <h3 class="card-title">${escapeHtml(work.title)}</h3>
          <span class="card-format-inline">${escapeHtml(work.format)}</span>
        </div>
        <p class="card-meta">${escapeHtml(work.client)} · ${escapeHtml(work.year)}${work.durationLabel ? ` · ${escapeHtml(work.durationLabel)}` : ''}</p>
      </div>
    </button>`;
}

function buildLeadCinemaCard(work) {
  return `
    <article class="cinema-lead" data-slug="${escapeHtml(work.slug)}">
      <button
        type="button"
        class="cinema-lead-media"
        data-slug="${escapeHtml(work.slug)}"
        aria-label="Screen featured film ${escapeHtml(work.title)}"
      >
        ${buildMediaInner(work)}
      </button>
      <div class="cinema-lead-body">
        <div>
          <p class="lead-kicker mono">
            <span class="tally-dot" aria-hidden="true"></span>
            <span>Featured 16:9 · ${escapeHtml(work.client)}</span>
          </p>
          <h3 class="lead-title">${escapeHtml(work.title)}</h3>
          <p class="lead-note">${escapeHtml(work.note)}</p>
        </div>

        <div>
          <div class="lead-specs">
            <div>
              <p class="lead-spec-label">Role</p>
              <p class="lead-spec-value">${escapeHtml(work.role)}</p>
            </div>
            <div>
              <p class="lead-spec-label">Format</p>
              <p class="lead-spec-value mono">${escapeHtml(work.resolution)} · 16:9</p>
            </div>
            <div>
              <p class="lead-spec-label">Duration</p>
              <p class="lead-spec-value mono">${escapeHtml(work.durationLabel || 'Drive Stream')}</p>
            </div>
            <div>
              <p class="lead-spec-label">Source</p>
              <p class="lead-spec-value mono">${work.hasLocalVideo ? `Local ${work.sourceBadge}` : 'Google Drive'}</p>
            </div>
          </div>

          <div style="margin-top: 1.15rem;">
            <button type="button" class="btn btn-primary" data-open-slug="${escapeHtml(work.slug)}">
              <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                <path d="M3 1.75L12 7L3 12.25V1.75Z" fill="currentColor" />
              </svg>
              <span>Screen Film</span>
            </button>
          </div>
        </div>
      </div>
    </article>`;
}

/* ============================================================================
   Filter Bar, Grid View & Index View
   ============================================================================ */
function renderFilterTabs() {
  const tabs = $('#filterTabs');
  if (!tabs) return;
  tabs.innerHTML = CATEGORIES.map(
    (cat) => `
    <button
      type="button"
      role="tab"
      class="filter-btn${cat.id === state.activeCategory ? ' is-active' : ''}"
      data-category="${escapeHtml(cat.id)}"
      aria-selected="${cat.id === state.activeCategory ? 'true' : 'false'}"
    >
      <span>${escapeHtml(cat.label)}</span>
    </button>`
  ).join('');

  $$('.filter-btn', tabs).forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeCategory = btn.dataset.category;
      applyFilter();
    });
  });
}

function sortWorksForGrid(list) {
  return [...list].sort((a, b) => {
    // Keep verified blank posters at the very bottom of their band
    if (a.isBlankPoster !== b.isBlankPoster) return a.isBlankPoster ? 1 : -1;
    // Prefer local playable videos slightly ahead of dark/unverified Drive items while preserving featured order
    if (a.featuredPriority !== b.featuredPriority) return a.featuredPriority - b.featuredPriority;
    return a.index - b.index;
  });
}

function applyFilter() {
  stopActiveHoverPreview();
  hideIndexPreview();

  const list =
    state.activeCategory === 'All'
      ? [...WORKS]
      : WORKS.filter((w) => w.category === state.activeCategory);

  state.filteredWorks = sortWorksForGrid(list);

  // Sync filter buttons
  $$('.filter-btn').forEach((btn) => {
    const active = btn.dataset.category === state.activeCategory;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  // Update label cleanly without revealing exact catalog totals
  const countEl = $('#workCount');
  if (countEl) {
    countEl.textContent = state.activeCategory === 'All'
      ? 'Selected Reels & Films'
      : state.activeCategory;
  }

  const emptyState = $('#emptyState');
  if (emptyState) emptyState.hidden = state.filteredWorks.length > 0;

  renderGridView();
  renderIndexView();
}

function renderGridView() {
  const landscapeBand = $('#landscapeBand');
  const portraitBand = $('#portraitBand');
  if (!landscapeBand || !portraitBand) return;

  const landscape = state.filteredWorks.filter((w) => w.orientation === 'landscape');
  const portrait = state.filteredWorks.filter((w) => w.orientation === 'portrait');

  if (landscape.length) {
    const [lead, ...rest] = landscape;
    landscapeBand.hidden = false;
    landscapeBand.innerHTML = `
      <div class="band-header">
        <span class="band-title">Landscape Cinema · 16:9</span>
        <span class="band-meta">Widescreen Cut</span>
      </div>
      ${buildLeadCinemaCard(lead)}
      ${rest.length ? `<div class="cinema-grid">${rest.map(buildWorkCard).join('')}</div>` : ''}`;
  } else {
    landscapeBand.hidden = true;
    landscapeBand.innerHTML = '';
  }

  if (portrait.length) {
    portraitBand.hidden = false;
    portraitBand.innerHTML = `
      <div class="band-header">
        <span class="band-title">Vertical Reels · 9:16</span>
        <span class="band-meta">Social Vertical</span>
      </div>
      <div class="reels-grid">${portrait.map(buildWorkCard).join('')}</div>`;
  } else {
    portraitBand.hidden = true;
    portraitBand.innerHTML = '';
  }

  // Wire click & hover previews
  $$('[data-slug].work-card, [data-slug].cinema-lead-media', landscapeBand).forEach((el) => {
    const work = WORKS.find((w) => w.slug === el.dataset.slug);
    if (!work) return;
    el.addEventListener('click', () => openModal(work.slug));
    attachHoverPreview(el, work);
  });

  $$('[data-open-slug]', landscapeBand).forEach((btn) => {
    btn.addEventListener('click', () => openModal(btn.dataset.openSlug));
  });

  $$('.work-card', portraitBand).forEach((el) => {
    const work = WORKS.find((w) => w.slug === el.dataset.slug);
    if (!work) return;
    el.addEventListener('click', () => openModal(work.slug));
    attachHoverPreview(el, work);
  });
}

/* ============================================================================
   Index View + Damped Floating Cursor Preview
   ============================================================================ */
const previewState = {
  el: null,
  img: null,
  video: null,
  slate: null,
  slateCat: null,
  slateTitle: null,
  meta: null,
  badge: null,
  activeSlug: null,
  targetX: 0,
  targetY: 0,
  currentX: 0,
  currentY: 0,
  rafId: null,
  hoverTimer: null,
};

function hideIndexPreview() {
  if (!previewState.el) return;
  clearTimeout(previewState.hoverTimer);
  previewState.activeSlug = null;
  previewState.el.classList.remove('is-visible');
  previewState.video.classList.remove('is-playing');
  if (previewState.video.getAttribute('src')) {
    previewState.video.pause();
    previewState.video.removeAttribute('src');
    previewState.video.load();
  }
}

function initIndexPreview() {
  previewState.el = $('#indexPreview');
  previewState.img = $('#indexPreviewImg');
  previewState.video = $('#indexPreviewVideo');
  previewState.slate = $('#indexPreviewSlate');
  previewState.slateCat = $('#indexPreviewSlateCat');
  previewState.slateTitle = $('#indexPreviewSlateTitle');
  previewState.meta = $('#indexPreviewMeta');
  previewState.badge = $('#indexPreviewBadge');

  if (!previewState.el || !canHoverPointer) return;

  const tick = () => {
    if (previewState.activeSlug) {
      previewState.currentX += (previewState.targetX - previewState.currentX) * 0.16;
      previewState.currentY += (previewState.targetY - previewState.currentY) * 0.16;
      previewState.el.style.transform = `translate3d(${previewState.currentX.toFixed(1)}px, ${previewState.currentY.toFixed(1)}px, 0)`;
    }
    previewState.rafId = requestAnimationFrame(tick);
  };
  tick();
}

function positionIndexPreview(clientX, clientY, isPortrait) {
  const w = isPortrait ? 196 : 280;
  const h = isPortrait ? 378 : 190;
  const pad = 22;
  let x = clientX + pad;
  let y = clientY - h * 0.45;
  if (x + w + 16 > window.innerWidth) x = clientX - w - pad;
  y = Math.max(76, Math.min(window.innerHeight - h - 16, y));
  previewState.targetX = x;
  previewState.targetY = y;
  if (!previewState.activeSlug) {
    previewState.currentX = x;
    previewState.currentY = y;
  }
}

function showIndexPreview(work, clientX, clientY) {
  if (!previewState.el || !canHoverPointer || state.modalSlug) return;
  const isPortrait = work.orientation === 'portrait';
  positionIndexPreview(clientX, clientY, isPortrait);
  previewState.el.classList.toggle('is-portrait', isPortrait);

  if (previewState.activeSlug !== work.slug) {
    clearTimeout(previewState.hoverTimer);
    previewState.video.classList.remove('is-playing');
    if (previewState.video.getAttribute('src')) {
      previewState.video.pause();
      previewState.video.removeAttribute('src');
      previewState.video.load();
    }

    if (work.isBlankPoster) {
      previewState.img.hidden = true;
      previewState.slate.hidden = false;
      previewState.slateCat.textContent = work.category;
      previewState.slateTitle.textContent = work.shortTitle;
    } else {
      previewState.slate.hidden = true;
      previewState.img.hidden = false;
      previewState.img.src = work.poster;
      previewState.img.alt = '';
    }

    previewState.meta.textContent = `${work.format}${work.durationLabel ? ` · ${work.durationLabel}` : ''}`;
    previewState.badge.textContent = work.sourceBadge;
    previewState.activeSlug = work.slug;

    if (work.hasLocalVideo && !prefersReducedMotion) {
      previewState.hoverTimer = setTimeout(() => {
        if (previewState.activeSlug !== work.slug || state.modalSlug) return;
        previewState.video.src = work.localVideo;
        previewState.video.muted = true;
        previewState.video
          .play()
          .then(() => {
            if (previewState.activeSlug === work.slug) {
              previewState.video.classList.add('is-playing');
            }
          })
          .catch(() => {});
      }, 110);
    }
  }

  previewState.el.classList.add('is-visible');
}

function renderIndexView() {
  const container = $('#indexRows');
  if (!container) return;

  container.innerHTML = state.filteredWorks
    .map(
      (work, idx) => `
      <button
        type="button"
        role="listitem"
        class="index-row"
        data-slug="${escapeHtml(work.slug)}"
        aria-label="Open ${escapeHtml(work.title)}"
      >
        <span class="index-num">${String(idx + 1).padStart(2, '0')}</span>
        <span class="index-title">${escapeHtml(work.title)}</span>
        <span class="index-brand">${escapeHtml(work.client)}</span>
        <span class="index-cell">${escapeHtml(work.format)}</span>
        <span class="index-cell index-duration">${escapeHtml(work.durationLabel || '—')}</span>
        <span class="index-source">
          <span class="${work.hasLocalVideo ? 'badge badge-local' : 'badge badge-drive'}">${escapeHtml(work.sourceBadge)}</span>
        </span>
      </button>`
    )
    .join('');

  $$('.index-row', container).forEach((row) => {
    const work = WORKS.find((w) => w.slug === row.dataset.slug);
    if (!work) return;
    row.addEventListener('click', () => openModal(work.slug));
    row.addEventListener('pointerenter', (e) => showIndexPreview(work, e.clientX, e.clientY));
    row.addEventListener('pointermove', (e) => {
      if (previewState.activeSlug === work.slug) {
        positionIndexPreview(e.clientX, e.clientY, work.orientation === 'portrait');
      }
    });
    row.addEventListener('pointerleave', hideIndexPreview);
  });

  container.addEventListener('pointerleave', hideIndexPreview);
}

function initViewToggle() {
  const gridBtn = $('#viewGridBtn');
  const indexBtn = $('#viewIndexBtn');
  const gridView = $('#gridView');
  const indexView = $('#indexView');

  const setView = (view) => {
    state.activeView = view;
    stopActiveHoverPreview();
    hideIndexPreview();
    const isGrid = view === 'grid';
    gridBtn.classList.toggle('is-active', isGrid);
    gridBtn.setAttribute('aria-pressed', String(isGrid));
    indexBtn.classList.toggle('is-active', !isGrid);
    indexBtn.setAttribute('aria-pressed', String(!isGrid));
    gridView.hidden = !isGrid;
    indexView.hidden = isGrid;
  };

  gridBtn.addEventListener('click', () => setView('grid'));
  indexBtn.addEventListener('click', () => setView('index'));
}

/* ============================================================================
   Adaptive Screening Modal (#film/<slug>)
   ============================================================================ */
let heroController = null;

function openModal(slug, options = {}) {
  const work = WORKS.find((w) => w.slug === slug);
  if (!work) return;

  stopActiveHoverPreview();
  hideIndexPreview();
  if (heroController) heroController.pause();

  if (!state.modalSlug) {
    state.lastFocused = document.activeElement;
  }
  state.modalSlug = work.slug;

  const modal = $('#screeningModal');
  const shell = $('#modalShell');
  const video = $('#modalVideo');
  const drivePreview = $('#modalDrivePreview');
  const posterImg = $('#modalPosterImg');
  const slatePlate = $('#modalSlatePlate');
  const slateTitle = $('#modalSlateTitle');
  const slateSub = $('#modalSlateSub');
  const driveNote = $('#modalDriveNote');
  const streamBtn = $('#modalStreamDriveBtn');
  const openDriveLink = $('#modalOpenDriveLink');
  const driveFooterLink = $('#modalDriveFooterLink');
  const iframe = $('#modalDriveIframe');
  const playerBar = $('#modalPlayerBar');
  const playToggleBtn = $('#modalPlayToggleBtn');
  const muteToggleBtn = $('#modalMuteToggleBtn');
  const tcEl = $('#modalTimecode');

  // Position in current filtered list (or all works if deep-linked outside filter)
  const navList = state.filteredWorks.some((w) => w.slug === work.slug)
    ? state.filteredWorks
    : WORKS;
  const pos = navList.findIndex((w) => w.slug === work.slug);

  shell.classList.toggle('is-landscape', work.orientation === 'landscape');
  shell.classList.toggle('is-portrait', work.orientation === 'portrait');

  $('#modalIndexLabel').textContent = 'Selected Screening';
  $('#modalCategoryLabel').textContent = work.category;
  $('#modalClient').textContent = `${work.client} · ${work.year}`;
  $('#modalTitle').textContent = work.title;
  $('#modalNote').textContent = work.note;

  openDriveLink.href = work.driveUrl;
  driveFooterLink.href = work.driveUrl;

  // Client-facing credits table (no internal filenames or file sizes)
  const creditRows = [
    { label: 'Role', value: work.role },
    { label: 'Format', value: `${work.resolution} (${work.format})`, mono: true },
    ...(work.durationLabel ? [{ label: 'Duration', value: work.durationLabel, mono: true }] : []),
    { label: 'Category', value: work.category },
  ];

  $('#modalCredits').innerHTML = creditRows
    .map(
      (r) => `
      <div class="credit-row${r.wide ? ' is-wide' : ''}">
        <dt>${escapeHtml(r.label)}</dt>
        <dd class="${r.mono ? 'mono' : ''}">${escapeHtml(r.value)}</dd>
      </div>`
    )
    .join('');

  // Screening modal intentionally omits tool lists per creator preference

  // Reset media players
  iframe.hidden = true;
  iframe.removeAttribute('src');
  video.pause();
  video.removeAttribute('src');
  video.load();

  // Alt frame switcher (when Drive inventory verified an alternate keyframe)
  const altWrap = $('#modalAltFrame');
  if (work.altPoster && !work.isBlankPoster) {
    altWrap.hidden = false;
    const pImg = $('#altPrimaryImg');
    const sImg = $('#altSecondaryImg');
    const pBtn = $('#altPrimaryBtn');
    const sBtn = $('#altSecondaryBtn');
    pImg.src = work.poster;
    sImg.src = work.altPoster;
    pBtn.classList.add('is-active');
    sBtn.classList.remove('is-active');

    pBtn.onclick = () => {
      posterImg.src = work.poster;
      video.poster = work.poster;
      pBtn.classList.add('is-active');
      sBtn.classList.remove('is-active');
    };
    sBtn.onclick = () => {
      posterImg.src = work.altPoster;
      video.poster = work.altPoster;
      sBtn.classList.add('is-active');
      pBtn.classList.remove('is-active');
    };
  } else {
    altWrap.hidden = true;
  }

  if (work.hasLocalVideo) {
    drivePreview.hidden = true;
    video.hidden = false;
    playerBar.hidden = false;
    video.poster = work.poster;
    video.src = work.localVideo;
    video.muted = false;
    tcEl.textContent = `00:00 / ${work.durationLabel || '00:00'}`;
    muteToggleBtn.textContent = video.muted ? 'Muted' : 'Sound On';
    playToggleBtn.textContent = 'Pause';

    video.play().catch(() => {
      // Autoplay with audio blocked? Fallback cleanly to muted playback
      video.muted = true;
      muteToggleBtn.textContent = 'Muted';
      video.play().catch(() => {
        playToggleBtn.textContent = 'Play';
      });
    });
  } else {
    video.hidden = true;
    playerBar.hidden = true;
    drivePreview.hidden = false;

    if (work.isBlankPoster) {
      posterImg.hidden = true;
      slatePlate.hidden = false;
      slateTitle.textContent = work.shortTitle;
      slateSub.textContent = `${work.client} · ${work.format}`;
    } else {
      slatePlate.hidden = true;
      posterImg.hidden = false;
      posterImg.src = work.poster;
      posterImg.alt = `${work.title} poster frame`;
    }

    driveNote.textContent = 'Stream full video via Google Drive';
    streamBtn.onclick = () => {
      drivePreview.hidden = true;
      iframe.hidden = false;
      iframe.src = work.driveEmbedUrl;
    };
  }

  modal.hidden = false;
  document.body.classList.add('modal-open');

  // Update hash without jumping scroll position
  const nextHash = `#film/${work.slug}`;
  if (window.location.hash !== nextHash) {
    history.replaceState(null, '', nextHash);
  }

  // Move focus cleanly to close button on open
  requestAnimationFrame(() => $('#modalCloseBtn').focus());
}

function closeModal() {
  if (!state.modalSlug) return;
  const modal = $('#screeningModal');
  const video = $('#modalVideo');
  const iframe = $('#modalDriveIframe');

  video.pause();
  video.removeAttribute('src');
  video.load();
  iframe.hidden = true;
  iframe.removeAttribute('src');

  modal.hidden = true;
  document.body.classList.remove('modal-open');
  state.modalSlug = null;

  if (window.location.hash.startsWith('#film/')) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  if (state.lastFocused && typeof state.lastFocused.focus === 'function') {
    state.lastFocused.focus();
  }
  if (heroController) heroController.resume();
}

function stepModal(delta) {
  if (!state.modalSlug) return;
  const navList = state.filteredWorks.some((w) => w.slug === state.modalSlug)
    ? state.filteredWorks
    : WORKS;
  const idx = navList.findIndex((w) => w.slug === state.modalSlug);
  const nextIdx = (idx + delta + navList.length) % navList.length;
  openModal(navList[nextIdx].slug);
}

function initModalControls() {
  const modal = $('#screeningModal');
  const video = $('#modalVideo');
  const playToggleBtn = $('#modalPlayToggleBtn');
  const muteToggleBtn = $('#modalMuteToggleBtn');
  const tcEl = $('#modalTimecode');

  $('#modalCloseBtn').addEventListener('click', closeModal);
  $('#modalPrevBtn').addEventListener('click', () => stepModal(-1));
  $('#modalNextBtn').addEventListener('click', () => stepModal(1));

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  const togglePlay = () => {
    if (video.hidden) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const toggleMute = () => {
    if (video.hidden) return;
    video.muted = !video.muted;
    muteToggleBtn.textContent = video.muted ? 'Muted' : 'Sound On';
  };

  playToggleBtn.addEventListener('click', togglePlay);
  muteToggleBtn.addEventListener('click', toggleMute);

  video.addEventListener('play', () => {
    playToggleBtn.textContent = 'Pause';
  });
  video.addEventListener('pause', () => {
    playToggleBtn.textContent = 'Play';
  });
  video.addEventListener('volumechange', () => {
    muteToggleBtn.textContent = video.muted ? 'Muted' : 'Sound On';
  });
  video.addEventListener('timeupdate', () => {
    const cur = video.currentTime || 0;
    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    tcEl.textContent = `${formatTC(cur)} / ${formatTC(dur)}`;
  });

  document.addEventListener('keydown', (e) => {
    if (!state.modalSlug) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeModal();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepModal(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepModal(-1);
    } else if (e.key === ' ' && !['BUTTON', 'A', 'INPUT'].includes(document.activeElement?.tagName || '')) {
      e.preventDefault();
      togglePlay();
    } else if ((e.key === 'm' || e.key === 'M') && !video.hidden) {
      e.preventDefault();
      toggleMute();
    }
  });

  // Check initial hash deep link (#film/<slug>)
  const syncFromHash = () => {
    const hash = window.location.hash;
    if (hash.startsWith('#film/')) {
      const slug = decodeURIComponent(hash.slice('#film/'.length));
      if (WORKS.some((w) => w.slug === slug)) {
        openModal(slug);
      }
    } else if (state.modalSlug) {
      closeModal();
    }
  };

  window.addEventListener('hashchange', syncFromHash);
  syncFromHash();
}

/* ============================================================================
   Footer Actions (Copy Email & Back to Top)
   ============================================================================ */
function initFooter() {
  const copyBtn = $('#copyEmailBtn');
  const copyLabel = $('#copyEmailLabel');
  const topBtn = $('#backToTopBtn');

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(CREATOR.email);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = CREATOR.email;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      copyLabel.textContent = 'Copied!';
      showToast(`Copied ${CREATOR.email}`);
      setTimeout(() => {
        copyLabel.textContent = 'Copy Email';
      }, 2200);
    });
  }

  if (topBtn) {
    topBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    });
  }
}

/* ============================================================================
   Progressive Reveals (GSAP + ScrollTrigger with clean IntersectionObserver fallback)
   ============================================================================ */
function initMotion() {
  const reveals = $$('.reveal');
  if (prefersReducedMotion) {
    reveals.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  document.documentElement.classList.add('js-ready');

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 }
    );
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('is-visible'));
  }

  // Clickable Act-2 floating frames open their screening modal
  $$('[data-hero-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slug = btn.getAttribute('data-hero-open');
      if (slug) openModal(slug);
    });
  });

  // Free-in-space gentle zero-G toolkit + HiDPI Canvas pixel-circle burst & re-form (2s)
  const toolsStage = $('#toolsStage');
  const burstCanvas = $('#toolsBurstCanvas');
  if (toolsStage && burstCanvas) {
    const orbs = $$('.tool-orb', toolsStage);
    const ctx = burstCanvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let W = toolsStage.clientWidth || 1000;
    let H = toolsStage.clientHeight || 500;
    const bodies = [];
    const bursts = [];
    let dragging = null;

    const sizeCanvas = () => {
      W = toolsStage.clientWidth || 1000;
      H = toolsStage.clientHeight || 500;
      burstCanvas.width = Math.round(W * dpr);
      burstCanvas.height = Math.round(H * dpr);
      burstCanvas.style.width = `${W}px`;
      burstCanvas.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const initBodies = () => {
      sizeCanvas();
      const r = Math.min(72, Math.max(52, Math.round((orbs[0]?.offsetWidth || 136) / 2)));
      bodies.length = 0;

      // Well-spaced initial layout; after that, every orb is 100% free to drift anywhere
      const cols = W < 680 ? 3 : 5;
      const rows = Math.ceil(orbs.length / cols);
      orbs.forEach((el, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const inRow = Math.min(cols, orbs.length - row * cols);
        const cellW = (W - r * 2 - 48) / Math.max(1, inRow);
        const cellH = (H - r * 2 - 56) / Math.max(1, rows);
        const x = r + 24 + cellW * (col + 0.5) + (Math.random() - 0.5) * 18;
        const y = r + 34 + cellH * (row + 0.5) + (Math.random() - 0.5) * 14;
        const a = Math.random() * Math.PI * 2;
        const slowSpeed = 0.16 + Math.random() * 0.14; // calm, dreamy zero-G drift
        bodies.push({
          el,
          x: Math.max(r + 8, Math.min(W - r - 8, x)),
          y: Math.max(r + 8, Math.min(H - r - 8, y)),
          vx: Math.cos(a) * slowSpeed,
          vy: Math.sin(a) * slowSpeed,
          r,
          bursting: false,
          dragStartX: 0,
          dragStartY: 0,
          lastX: 0,
          lastY: 0,
          lastT: 0,
          moved: false,
        });
      });
    };

    const spawnCircleBurst = (b) => {
      if (b.bursting || prefersReducedMotion) return;
      b.bursting = true;
      b.el.classList.add('is-pixel-burst');

      const isLight = document.documentElement.getAttribute('data-theme') === 'paper';
      const red = isLight ? '#C81E1E' : '#D62828';
      const ink = isLight ? '#0A0A0A' : '#FFFFFF';
      const mid = isLight ? '#3A3A3A' : '#D4D4D4';

      // Build 180 solid pixels arranged directly along the circle rim & interior rings
      const particles = [];
      const rimCount = 52;
      const totalInner = 110;

      for (let i = 0; i < rimCount; i++) {
        const angle = (i / rimCount) * Math.PI * 2;
        const hx = Math.cos(angle) * (b.r - 1.5);
        const hy = Math.sin(angle) * (b.r - 1.5);
        const blast = 36 + Math.random() * 58;
        const swirl = (Math.random() - 0.5) * 0.7;
        particles.push({
          hx,
          hy,
          bx: Math.cos(angle + swirl) * (b.r + blast),
          by: Math.sin(angle + swirl) * (b.r + blast),
          size: 3.1 + Math.random() * 2.2,
          color: i % 3 === 0 ? red : ink,
          arc: (Math.random() - 0.5) * 26,
        });
      }

      for (let i = 0; i < totalInner; i++) {
        // Uniform disk distribution inside the circle
        const rad = Math.sqrt((i + 0.5) / totalInner) * (b.r - 6);
        const angle = i * 2.399963; // golden angle phyllotaxis!
        const hx = Math.cos(angle) * rad;
        const hy = Math.sin(angle) * rad;
        const outRad = rad + 22 + Math.random() * 68;
        const swirl = (Math.random() - 0.5) * 0.9;
        particles.push({
          hx,
          hy,
          bx: Math.cos(angle + swirl) * outRad,
          by: Math.sin(angle + swirl) * outRad,
          size: 2.6 + Math.random() * 3.0,
          color: i % 4 === 0 ? red : i % 3 === 0 ? mid : ink,
          arc: (Math.random() - 0.5) * 32,
        });
      }

      bursts.push({
        body: b,
        cx: b.x,
        cy: b.y,
        start: performance.now(),
        duration: 2050,
        particles,
      });
    };

    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
    const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

    // Free drag (stays where dropped!) OR tap (<6px move) triggers the pixel-circle burst
    orbs.forEach((el, idx) => {
      el.addEventListener('pointerdown', (e) => {
        const b = bodies[idx];
        if (!b || b.bursting) return;
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        dragging = b;
        const sr = toolsStage.getBoundingClientRect();
        b.dragStartX = e.clientX;
        b.dragStartY = e.clientY;
        b.x = Math.max(b.r + 6, Math.min(W - b.r - 6, e.clientX - sr.left));
        b.y = Math.max(b.r + 6, Math.min(H - b.r - 6, e.clientY - sr.top));
        b.lastX = b.x;
        b.lastY = b.y;
        b.lastT = performance.now();
        b.vx = 0;
        b.vy = 0;
        b.moved = false;
        el.classList.add('is-held');
      });

      el.addEventListener('pointermove', (e) => {
        const b = bodies[idx];
        if (!b || dragging !== b) return;
        if (Math.hypot(e.clientX - b.dragStartX, e.clientY - b.dragStartY) > 6) {
          b.moved = true;
        }
        const sr = toolsStage.getBoundingClientRect();
        const nx = Math.max(b.r + 6, Math.min(W - b.r - 6, e.clientX - sr.left));
        const ny = Math.max(b.r + 6, Math.min(H - b.r - 6, e.clientY - sr.top));
        const now = performance.now();
        const dt = Math.max(10, now - b.lastT);
        // Gentle velocity carryover so dragging feels floaty, never chaotic
        b.vx = Math.max(-3.5, Math.min(3.5, ((nx - b.lastX) / dt) * 14));
        b.vy = Math.max(-3.5, Math.min(3.5, ((ny - b.lastY) / dt) * 14));
        b.x = nx;
        b.y = ny;
        b.lastX = nx;
        b.lastY = ny;
        b.lastT = now;
      });

      const release = (e) => {
        const b = bodies[idx];
        if (!b || dragging !== b) return;
        try { el.releasePointerCapture(e.pointerId); } catch {}
        el.classList.remove('is-held');
        dragging = null;
        if (!b.moved) {
          // Click/tap -> calm gentle burst of solid pixels that reform the exact circle!
          b.vx *= 0.25;
          b.vy *= 0.25;
          spawnCircleBurst(b);
        } else {
          // Gentle post-drag drift cap
          const spd = Math.hypot(b.vx, b.vy);
          if (spd > 1.4) {
            b.vx = (b.vx / spd) * 1.4;
            b.vy = (b.vy / spd) * 1.4;
          }
        }
      };

      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          spawnCircleBurst(bodies[idx]);
        }
      });
    });

    const tick = (now) => {
      // 1. Calm, slow zero-G motion for all free orbs
      for (const b of bodies) {
        if (dragging === b || b.bursting) continue;

        b.x += b.vx;
        b.y += b.vy;

        // Soft damping down toward a serene zero-G drift (~0.24 px/frame)
        const spd = Math.hypot(b.vx, b.vy);
        if (spd > 0.34) {
          b.vx *= 0.985;
          b.vy *= 0.985;
        } else if (spd > 0.001 && spd < 0.14) {
          b.vx *= 1.01;
          b.vy *= 1.01;
        }

        // Gentle wall bounce anywhere inside the arena
        if (b.x - b.r < 6) {
          b.x = b.r + 6;
          b.vx = Math.abs(b.vx) * 0.9;
        } else if (b.x + b.r > W - 6) {
          b.x = W - b.r - 6;
          b.vx = -Math.abs(b.vx) * 0.9;
        }
        if (b.y - b.r < 6) {
          b.y = b.r + 6;
          b.vy = Math.abs(b.vy) * 0.9;
        } else if (b.y + b.r > H - 6) {
          b.y = H - b.r - 6;
          b.vy = -Math.abs(b.vy) * 0.9;
        }
      }

      // 2. Soft gentle orb-to-orb separation so they never overlap
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i];
          const b = bodies[j];
          if (a.bursting || b.bursting) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minDist = a.r + b.r + 10;
          if (dist === 0 || dist >= minDist) continue;
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;
          if (dragging === a) {
            b.x += nx * overlap;
            b.y += ny * overlap;
          } else if (dragging === b) {
            a.x -= nx * overlap;
            a.y -= ny * overlap;
          } else {
            a.x -= nx * overlap * 0.5;
            a.y -= ny * overlap * 0.5;
            b.x += nx * overlap * 0.5;
            b.y += ny * overlap * 0.5;
          }
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const imp = (-1.65 * vn) / 2;
            if (dragging !== a) { a.vx -= imp * nx; a.vy -= imp * ny; }
            if (dragging !== b) { b.vx += imp * nx; b.vy += imp * ny; }
          }
        }
      }

      for (const b of bodies) {
        b.el.style.transform = `translate3d(${(b.x - b.r).toFixed(1)}px, ${(b.y - b.r).toFixed(1)}px, 0)`;
      }

      // 3. Draw active 100%-solid pixel-circle bursts & smooth re-formation into the exact circle
      ctx.clearRect(0, 0, W, H);
      for (let i = bursts.length - 1; i >= 0; i--) {
        const bs = bursts[i];
        const t = Math.min(1, (now - bs.start) / bs.duration);
        bs.cx = bs.body.x;
        bs.cy = bs.body.y;

        // 0.0 -> 0.28: burst out | 0.28 -> 0.44: hover cloud | 0.44 -> 0.90: reform circle | 0.90 -> 1.0: reveal solid orb
        let k = 0; // 0 = exact home circle, 1 = full burst spread
        if (t < 0.28) {
          k = easeOutCubic(t / 0.28);
        } else if (t < 0.44) {
          k = 1;
        } else if (t < 0.90) {
          k = 1 - easeInOutCubic((t - 0.44) / 0.46);
        } else {
          k = 0;
        }

        // Subtle curved arc so pixels flow organically rather than robotic straight lines
        const swirl = Math.sin(k * Math.PI);

        // Draw crisp solid circle pixels (opacity stays 1.0 — zero vanishing pixels!)
        for (const p of bs.particles) {
          const px = bs.cx + p.hx + (p.bx - p.hx) * k + -p.arc * swirl * 0.5;
          const py = bs.cy + p.hy + (p.by - p.hy) * k + p.arc * swirl * 0.5;
          const s = p.size * (t > 0.9 ? 1 - ((t - 0.9) / 0.1) * 0.25 : 1);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(px, py, s * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // As the pixels lock back into the rim (0.76 -> 1.0), cross-reveal the crisp orb back seamlessly
        if (t >= 0.78) {
          const rFade = (t - 0.78) / 0.22;
          bs.body.el.style.opacity = rFade.toFixed(3);
        }

        if (t >= 1) {
          bs.body.bursting = false;
          bs.body.el.classList.remove('is-pixel-burst');
          bs.body.el.style.opacity = '';
          bursts.splice(i, 1);
        }
      }

      requestAnimationFrame(tick);
    };

    initBodies();
    requestAnimationFrame(tick);

    let rTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(rTimer);
      rTimer = setTimeout(() => {
        sizeCanvas();
        const r = Math.min(72, Math.max(52, Math.round((orbs[0]?.offsetWidth || 136) / 2)));
        for (const b of bodies) {
          b.r = r;
          b.x = Math.max(r + 8, Math.min(W - r - 8, b.x));
          b.y = Math.max(r + 8, Math.min(H - r - 8, b.y));
        }
      }, 120);
    }, { passive: true });
  }

  // Smooth rAF-lerped scroll director for the Hero Opening Sequence
  initHeroScrollSequence();
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function initHeroPortraitGallery() {
  const introVid = $('#heroIntroVideo');
  const img = $('#heroPortraitImg');

  // When the creator adds an intro video path in data.js, it plays directly here!
  if (CREATOR.introVideoUrl && introVid) {
    introVid.src = CREATOR.introVideoUrl;
    introVid.hidden = false;
    if (img) img.style.opacity = '0';
    introVid.play().catch(() => {});
    return;
  }

  if (img && CREATOR.heroPhoto) {
    img.src = CREATOR.heroPhoto.src;
    img.alt = CREATOR.heroPhoto.alt;
    img.style.objectPosition = CREATOR.heroPhoto.pos || '50% 22%';
  }
}

function initHeroScrollSequence() {
  if (prefersReducedMotion) return;
  const hero = $('#hero');
  const stage = $('#heroStage');
  const veil = $('#heroScrollVeil');
  const overlay = $('#heroOverlay');
  const lineOne = $('#heroLineOne');
  const lineTwo = $('#heroLineTwo');
  const lead = $('#heroLead');
  const actions = $('#heroActions');
  const deck = $('#heroDeck');
  const portraitCard = $('#heroPortraitCard');
  const cue = $('#heroScrollCue');
  const orbitStage = $('#heroOrbitStage');
  const orbitCards = $$('.orbit-card');
  const mid = $('#heroMidStatement');
  const midFill = $('#heroMidFill');
  const counter = $('#heroFrameCounter');

  if (!hero || !stage || !overlay || !orbitStage || !orbitCards.length || !mid) return;

  // Lazy-activate silent looping videos inside orbiting 3D cards when Act 2 is active
  let orbitVideosArmed = false;
  const armOrbitVideos = (active) => {
    if (active && !orbitVideosArmed) {
      orbitVideosArmed = true;
      orbitCards.forEach((card) => {
        const src = card.getAttribute('data-orbit-video');
        const vid = $('.orbit-video', card);
        if (!src || !vid) return;
        vid.src = src;
        vid.addEventListener('playing', () => vid.classList.add('is-playing'), { once: true });
        vid.play().catch(() => {});
      });
    } else if (!active && orbitVideosArmed) {
      orbitVideosArmed = false;
      orbitCards.forEach((card) => {
        const vid = $('.orbit-video', card);
        if (!vid) return;
        vid.pause();
      });
    } else if (active && orbitVideosArmed) {
      orbitCards.forEach((card) => {
        const vid = $('.orbit-video', card);
        if (vid && vid.paused) vid.play().catch(() => {});
      });
    }
  };

  let targetP = 0;
  let currentP = 0;
  let tiltX = 0;
  let tiltY = 0;
  let curTiltX = 0;
  let curTiltY = 0;
  let rafId = null;

  const computeTarget = () => {
    const rect = hero.getBoundingClientRect();
    const scrollable = Math.max(1, hero.offsetHeight - window.innerHeight);
    targetP = clamp01(-rect.top / scrollable);
  };

  const render = (p) => {
    const vw = window.innerWidth;
    const isMobile = vw < 760;

    // Background stage subtle dolly zoom + calm darken as the 3D orbit arrives
    stage.style.transform = `translate3d(0, ${(-p * 3).toFixed(2)}%, 0) scale(${(1 + p * 0.14).toFixed(4)})`;
    if (veil) veil.style.opacity = (smoothstep(0.08, 0.42, p) * 0.94).toFixed(3);

    // Act 1 opening intro + rotating portrait exit cleanly
    const exit = smoothstep(0.04, 0.34, p);
    const outOpacity = 1 - smoothstep(0.07, 0.31, p);
    overlay.style.opacity = outOpacity.toFixed(3);
    overlay.style.pointerEvents = outOpacity < 0.08 ? 'none' : 'auto';
    if (lineOne) lineOne.style.transform = `translate3d(${(-exit * 82).toFixed(1)}px, ${(-exit * 36).toFixed(1)}px, 0)`;
    if (lineTwo) lineTwo.style.transform = `translate3d(${(exit * 90).toFixed(1)}px, ${(-exit * 24).toFixed(1)}px, 0)`;
    if (lead) lead.style.transform = `translate3d(0, ${(-exit * 24).toFixed(1)}px, 0)`;
    if (actions) actions.style.transform = `translate3d(0, ${(-exit * 18).toFixed(1)}px, 0)`;
    if (deck) deck.style.transform = `translate3d(0, ${(exit * 42).toFixed(1)}px, 0)`;
    if (portraitCard) {
      portraitCard.style.transform = `translate3d(${(exit * 110).toFixed(1)}px, ${(-exit * 30).toFixed(1)}px, 0) scale(${(1 + exit * 0.05).toFixed(3)}) rotate(${(exit * 3).toFixed(2)}deg)`;
    }
    if (cue) {
      cue.style.opacity = (1 - smoothstep(0.01, 0.12, p)).toFixed(3);
      cue.style.transform = `translate(-50%, ${(exit * 16).toFixed(1)}px)`;
    }

    // Act 2: True 3D orbital carousel revolving ~260° around the central text!
    const orbitIn = smoothstep(0.16, 0.34, p);
    const orbitOut = 1 - smoothstep(0.86, 1.0, p);
    const stageOp = clamp01(orbitIn * orbitOut);
    orbitStage.style.opacity = stageOp.toFixed(3);

    const isAct2Live = stageOp > 0.22 && !state.modalSlug;
    armOrbitVideos(isAct2Live);

    // Radius scales gracefully with viewport so 3D depth feels cinematic on desktop & mobile
    const radiusX = isMobile ? Math.min(vw * 0.44, 190) : Math.min(vw * 0.34, 480);
    const radiusZ = isMobile ? 165 : 340;
    const tiltRad = isMobile ? 0.14 : 0.18;
    const orbitSpin = (p - 0.16) * Math.PI * 1.95 + curTiltX * 0.22; // ~350° dramatic revolve across scroll
    const count = orbitCards.length;

    orbitCards.forEach((card, i) => {
      const baseAngle = (i / count) * Math.PI * 2;
      const theta = baseAngle + orbitSpin;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // 3D elliptical cylinder coordinates (y dips/rises subtly for true orbital plane tilt)
      const x = sinT * radiusX;
      const z = cosT * radiusZ;
      const y = -sinT * (radiusZ * tiltRad) + (cosT * 28) + curTiltY * 22;

      // Depth ratio: 0 = far back behind text, 1 = close foreground passing in front of text
      const depth = (cosT + 1) / 2;
      const scale = 0.62 + depth * 0.48;
      const brightness = 0.42 + depth * 0.62;
      const opacity = (0.38 + depth * 0.62) * (0.85 + 0.15 * orbitIn);
      const faceDeg = (-sinT * 18).toFixed(2); // gently curve cards along cylinder tangent

      // Real front/back stacking relative to centered editorial text (z-index: 4)
      card.style.zIndex = cosT > 0.08 ? String(6 + Math.round(depth * 4)) : String(Math.round(depth * 2) + 1);
      card.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${faceDeg}deg) rotateX(${(-curTiltY * 6).toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      card.style.opacity = opacity.toFixed(3);
      card.style.filter = `brightness(${brightness.toFixed(2)})${depth < 0.34 ? ' blur(1.2px)' : ''}`;
      card.classList.toggle('is-front', cosT > 0.05 && stageOp > 0.35);
    });

    // Centered text sits right inside the hollow core of the revolving 3D video ring
    const midIn = smoothstep(0.24, 0.42, p);
    const midOut = 1 - smoothstep(0.84, 0.99, p);
    const midOp = clamp01(midIn * midOut);
    mid.style.opacity = midOp.toFixed(3);
    mid.style.transform = `translate3d(0, ${((1 - midIn) * 32 - (1 - midOut) * 24).toFixed(1)}px, 0) scale(${(0.95 + midIn * 0.05).toFixed(3)})`;
    if (midFill) midFill.style.transform = `scaleX(${smoothstep(0.18, 0.96, p).toFixed(3)})`;
    if (counter) {
      counter.textContent = p > 0.72 ? 'INTO THE ARCHIVE' : '3D REEL ORBIT';
    }
  };

  const requestTick = () => {
    if (!rafId) rafId = requestAnimationFrame(tick);
  };

  const tick = () => {
    currentP += (targetP - currentP) * 0.10;
    curTiltX += (tiltX - curTiltX) * 0.08;
    curTiltY += (tiltY - curTiltY) * 0.08;
    const settled =
      Math.abs(targetP - currentP) < 0.0005 &&
      Math.abs(tiltX - curTiltX) < 0.002 &&
      Math.abs(tiltY - curTiltY) < 0.002;
    if (settled) {
      currentP = targetP;
      curTiltX = tiltX;
      curTiltY = tiltY;
      render(currentP);
      rafId = null;
      return;
    }
    render(currentP);
    rafId = requestAnimationFrame(tick);
  };

  const onScroll = () => {
    computeTarget();
    requestTick();
  };

  if (canHoverPointer) {
    window.addEventListener('pointermove', (e) => {
      tiltX = (e.clientX / window.innerWidth - 0.5) * 1.0;
      tiltY = (e.clientY / window.innerHeight - 0.5) * 1.0;
      if (currentP > 0.12 && currentP < 0.98) requestTick();
    }, { passive: true });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  computeTarget();
  currentP = targetP;
  render(currentP);
}

/* ============================================================================
   Boot
   ============================================================================ */
function initThemeToggle() {
  const btn = $('#themeToggleBtn');
  const label = btn ? $('.theme-label', btn) : null;
  const meta = $('meta[name="theme-color"]');
  const apply = (mode) => {
    const isPaper = mode === 'paper';
    if (isPaper) {
      document.documentElement.setAttribute('data-theme', 'paper');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    if (btn) btn.setAttribute('aria-pressed', String(isPaper));
    if (label) label.textContent = isPaper ? 'Black' : 'White';
    if (meta) meta.setAttribute('content', isPaper ? '#FFFFFF' : '#0A0A0A');
  };
  const saved = (() => {
    try { return localStorage.getItem('sarabjeet-theme'); } catch { return null; }
  })();
  apply(saved === 'paper' ? 'paper' : 'espresso');
  if (btn) {
    btn.addEventListener('click', (e) => {
      const next = document.documentElement.getAttribute('data-theme') === 'paper' ? 'espresso' : 'paper';
      const switchTheme = () => {
        apply(next);
        try { localStorage.setItem('sarabjeet-theme', next); } catch {}
      };

      // Smooth cinematic radial wipe from button click when supported
      if (document.startViewTransition && !prefersReducedMotion) {
        const rect = btn.getBoundingClientRect();
        const x = e.clientX || (rect.left + rect.width / 2);
        const y = e.clientY || (rect.top + rect.height / 2);
        const maxR = Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y)
        );
        const transition = document.startViewTransition(switchTheme);
        transition.ready.then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${maxR.toFixed(0)}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 620,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            }
          );
        }).catch(() => {});
      } else {
        switchTheme();
      }
    });
  }
}

function boot() {
  initThemeToggle();
  initHeroPortraitGallery();
  renderStaticSections();
  renderFilterTabs();
  initHeader();
  initIndexPreview();
  initViewToggle();
  applyFilter();
  heroController = initHero();
  initModalControls();
  initFooter();
  initMotion();
}

boot();
