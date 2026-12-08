import 'ol/ol.css';
import './styles/main.css';
import { fetchHealth } from './api.js';
import { renderHomePage } from './pages/homePage.js';
import { renderMapPage } from './pages/mapPage.js';

const appEl = document.getElementById('app');

appEl.innerHTML = `
  <div class="app-shell is-web-view" id="app-shell">
    <!-- Full-Width Translucent Clinical Top Bar (Home Landing Page) -->
    <header class="med-topbar" id="med-topbar">
      <div class="med-topbar-inner">
        <a href="/" class="mt-brand" id="brand-link" aria-label="Beranda MedAtlas Pekanbaru">
          <span class="mt-brand-mark" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
              <rect x="9.5" y="3.5" width="5" height="17" rx="1.4" fill="currentColor"/>
              <rect x="3.5" y="9.5" width="17" height="5" rx="1.4" fill="currentColor"/>
            </svg>
          </span>
          <span class="mt-brand-stack">
            <span class="mt-brand-name">MedAtlas <em>Pekanbaru</em></span>
            <span class="mt-brand-sub">SIG Aksesibilitas Faskes</span>
          </span>
        </a>

        <nav class="mt-nav" id="mt-nav" aria-label="Navigasi utama">
          <span class="mt-nav-bar" id="mt-nav-bar" aria-hidden="true"></span>
          <button class="mt-nav-btn is-active" data-route="/">Beranda</button>
          <button class="mt-nav-btn" data-scroll="overview-section">Ringkasan Data</button>
          <button class="mt-nav-btn" data-route="/map">Peta Interaktif</button>
        </nav>

        <div class="mt-right">
          <div class="mt-status" id="db-status-pill" title="Status koneksi live MongoDB Atlas">
            <span class="mt-status-dot"></span>
            <span id="db-status-text">Atlas &middot; 30 Faskes</span>
          </div>
          <button class="mt-cta" id="mt-open-map">Buka Peta &rarr;</button>
        </div>
      </div>
    </header>

    <main id="page-root" style="flex: 1; display: flex; flex-direction: column;"></main>
  </div>
`;

const appShell = document.getElementById('app-shell');
const pageRoot = document.getElementById('page-root');
const dbStatusPill = document.getElementById('db-status-pill');
const dbStatusText = document.getElementById('db-status-text');
const navEl = document.getElementById('mt-nav');
const barEl = document.getElementById('mt-nav-bar');

let activeCleanup = null;
let lastHealthData = null;

function positionNavBar(activeBtn) {
  if (!activeBtn || !navEl || !barEl) return;
  const navRect = navEl.getBoundingClientRect();
  const btnRect = activeBtn.getBoundingClientRect();
  barEl.style.setProperty('--bar-x', `${btnRect.left - navRect.left + 8}px`);
  barEl.style.setProperty('--bar-w', `${Math.max(24, btnRect.width - 16)}px`);
  barEl.style.opacity = '1';
}

function updateActiveNav(pathname) {
  const isMap = pathname === '/map';
  appShell.classList.toggle('is-map-view', isMap);
  appShell.classList.toggle('is-web-view', !isMap);

  let activeBtn = null;
  document.querySelectorAll('.mt-nav-btn').forEach((btn) => {
    const isMatch = btn.getAttribute('data-route') === pathname;
    btn.classList.toggle('is-active', isMatch);
    if (isMatch) activeBtn = btn;
  });
  if (!isMap && activeBtn) {
    requestAnimationFrame(() => positionNavBar(activeBtn));
  }
}

export function navigate(targetPath) {
  if (window.location.pathname + window.location.search === targetPath) return;
  window.history.pushState({}, '', targetPath);
  window.scrollTo({ top: 0, behavior: 'instant' });
  renderCurrentRoute();
}

async function renderCurrentRoute() {
  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }

  const pathname = window.location.pathname === '/map' ? '/map' : '/';
  updateActiveNav(pathname);

  if (pathname === '/map') {
    activeCleanup = await renderMapPage(pageRoot, { navigate, health: lastHealthData });
  } else {
    activeCleanup = await renderHomePage(pageRoot, { navigate, health: lastHealthData });
  }
}

document.getElementById('brand-link').addEventListener('click', (e) => {
  e.preventDefault();
  if (window.location.pathname === '/') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else {
    navigate('/');
  }
});

document.getElementById('mt-open-map').addEventListener('click', () => navigate('/map'));

document.querySelectorAll('.mt-nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const scrollTarget = btn.getAttribute('data-scroll');
    if (scrollTarget) {
      document.querySelectorAll('.mt-nav-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
      positionNavBar(btn);
      document.getElementById(scrollTarget)?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const route = btn.getAttribute('data-route');
    if (route === '/' && window.location.pathname === '/') {
      document.querySelectorAll('.mt-nav-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
      positionNavBar(btn);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    navigate(route);
  });
});

window.addEventListener('resize', () => {
  const activeBtn = document.querySelector('.mt-nav-btn.is-active');
  if (activeBtn && window.location.pathname !== '/map') {
    positionNavBar(activeBtn);
  }
});

window.addEventListener('scroll', () => {
  if (window.location.pathname === '/map') return;
  const topbar = document.getElementById('med-topbar');
  const overview = document.getElementById('overview-section');
  if (!topbar || !overview) return;
  const rect = overview.getBoundingClientRect();
  const scrolled = window.scrollY > 18;
  topbar.classList.toggle('is-scrolled', scrolled);

  const inOverview = rect.top <= 90;
  const btnHome = document.querySelector('.mt-nav-btn[data-route="/"]');
  const btnOverview = document.querySelector('.mt-nav-btn[data-scroll="overview-section"]');
  const nextActive = inOverview ? btnOverview : btnHome;
  if (nextActive && !nextActive.classList.contains('is-active')) {
    document.querySelectorAll('.mt-nav-btn').forEach((b) => b.classList.toggle('is-active', b === nextActive));
    positionNavBar(nextActive);
  }
}, { passive: true });

window.addEventListener('popstate', () => {
  renderCurrentRoute();
});

async function refreshHealthBadge() {
  try {
    const health = await fetchHealth();
    lastHealthData = health;
    const facCnt = health?.collections?.facilities ?? 30;
    dbStatusPill.classList.remove('is-error');
    dbStatusPill.title = `Terhubung ke MongoDB Atlas (${health.database}) — ${facCnt} faskes`;
    dbStatusText.textContent = `Atlas · ${facCnt} Faskes`;
  } catch (err) {
    dbStatusPill.classList.add('is-error');
    dbStatusPill.title = 'Database offline';
    dbStatusText.textContent = 'Atlas Offline';
  }
}

refreshHealthBadge().then(renderCurrentRoute);
