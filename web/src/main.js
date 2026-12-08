import 'ol/ol.css';
import './styles/main.css';
import { fetchHealth } from './api.js';
import { renderHomePage } from './pages/homePage.js';
import { renderMapPage } from './pages/mapPage.js';

const appEl = document.getElementById('app');

appEl.innerHTML = `
  <div class="app-shell is-web-view" id="app-shell">
    <!-- Floating Centered Dark-Emerald Glass Pill Navbar (Home Landing Page) -->
    <header class="float-topbar" id="float-topbar">
      <div class="float-topbar-pill">
        <a href="/" class="ft-brand" id="brand-link" aria-label="Beranda WebGIS Faskes Pekanbaru">
          <span class="ft-brand-mark" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7Z" fill="currentColor"/>
              <path d="M12 6.5v5M9.5 9h5" stroke="#f2a63b" stroke-width="2.3" stroke-linecap="round"/>
            </svg>
          </span>
          <span class="ft-brand-word">faskespku<em>.</em></span>
        </a>

        <nav class="ft-nav" id="ft-nav" aria-label="Navigasi utama">
          <span class="ft-nav-slider" id="ft-nav-slider" aria-hidden="true"></span>
          <button class="ft-nav-btn is-active" data-route="/">Beranda</button>
          <button class="ft-nav-btn" data-scroll="overview-section">Ringkasan</button>
          <button class="ft-nav-btn" data-route="/map">Peta Interaktif</button>
        </nav>

        <button class="ft-meta-pill" id="db-status-pill" title="Status koneksi live MongoDB Atlas">
          <span class="ft-db-dot"></span>
          <span id="db-status-text">30 Faskes</span>
        </button>
      </div>
    </header>

    <main id="page-root" style="flex: 1; display: flex; flex-direction: column;"></main>
  </div>
`;

const appShell = document.getElementById('app-shell');
const pageRoot = document.getElementById('page-root');
const dbStatusPill = document.getElementById('db-status-pill');
const dbStatusText = document.getElementById('db-status-text');
const navEl = document.getElementById('ft-nav');
const sliderEl = document.getElementById('ft-nav-slider');

let activeCleanup = null;
let lastHealthData = null;

function positionNavSlider(activeBtn) {
  if (!activeBtn || !navEl || !sliderEl) return;
  const navRect = navEl.getBoundingClientRect();
  const btnRect = activeBtn.getBoundingClientRect();
  sliderEl.style.setProperty('--pill-x', `${btnRect.left - navRect.left}px`);
  sliderEl.style.setProperty('--pill-w', `${btnRect.width}px`);
  sliderEl.style.opacity = '1';
}

function updateActiveNav(pathname) {
  const isMap = pathname === '/map';
  appShell.classList.toggle('is-map-view', isMap);
  appShell.classList.toggle('is-web-view', !isMap);

  let activeBtn = null;
  document.querySelectorAll('.ft-nav-btn').forEach((btn) => {
    const isMatch = btn.getAttribute('data-route') === pathname;
    btn.classList.toggle('is-active', isMatch);
    if (isMatch) activeBtn = btn;
  });
  if (!isMap && activeBtn) {
    requestAnimationFrame(() => positionNavSlider(activeBtn));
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

document.querySelectorAll('.ft-nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const scrollTarget = btn.getAttribute('data-scroll');
    if (scrollTarget) {
      document.querySelectorAll('.ft-nav-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
      positionNavSlider(btn);
      document.getElementById(scrollTarget)?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const route = btn.getAttribute('data-route');
    if (route === '/' && window.location.pathname === '/') {
      document.querySelectorAll('.ft-nav-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
      positionNavSlider(btn);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    navigate(route);
  });
});

dbStatusPill.addEventListener('click', () => navigate('/map'));

window.addEventListener('resize', () => {
  const activeBtn = document.querySelector('.ft-nav-btn.is-active');
  if (activeBtn && window.location.pathname !== '/map') {
    positionNavSlider(activeBtn);
  }
});

window.addEventListener('scroll', () => {
  if (window.location.pathname === '/map') return;
  const topbar = document.getElementById('float-topbar');
  const overview = document.getElementById('overview-section');
  if (!topbar || !overview) return;
  const rect = overview.getBoundingClientRect();
  const inLightSection = rect.top <= 76;
  topbar.classList.toggle('is-light', inLightSection);

  const btnHome = document.querySelector('.ft-nav-btn[data-route="/"]');
  const btnOverview = document.querySelector('.ft-nav-btn[data-scroll="overview-section"]');
  const nextActive = inLightSection ? btnOverview : btnHome;
  if (nextActive && !nextActive.classList.contains('is-active')) {
    document.querySelectorAll('.ft-nav-btn').forEach((b) => b.classList.toggle('is-active', b === nextActive));
    positionNavSlider(nextActive);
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
    dbStatusText.textContent = `${facCnt} Faskes`;
  } catch (err) {
    dbStatusPill.classList.add('is-error');
    dbStatusPill.title = 'Database offline';
    dbStatusText.textContent = 'Offline';
  }
}

refreshHealthBadge().then(renderCurrentRoute);
