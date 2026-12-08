import {
  fetchAnalysisLayer,
  fetchFacilities,
  fetchRoutes,
  fetchZones,
} from '../api.js';
import {
  CATEGORY_COLORS,
  createPekanbaruMaket3D,
} from '../components/pekanbaruMaket3D.js';
import { createTopoBackground } from '../components/topoBackground.js';
import { escapeHtml } from '../utils/format.js';

const CATEGORY_ORDER = [
  'Rumah Sakit',
  'Apotek',
  'Klinik',
  'Praktik Dokter',
  'Instansi Kesehatan',
];

const ZONE_META = [
  { code: 'Z2', label: 'Z2 Pusat-selatan', score: 15, cls: 'Sangat mudah', rs: 3, total: 9, nearest: 'RS Syafira (0,11 km)', gap: '0%' },
  { code: 'Z3', label: 'Z3 Pusat-utara', score: 14, cls: 'Sangat mudah', rs: 4, total: 5, nearest: 'RSIA Zainab (0,14 km)', gap: '0%' },
  { code: 'Z4', label: 'Z4 Selatan', score: 12, cls: 'Mudah', rs: 3, total: 3, nearest: 'RSIA Budhi Mulya (0,54 km)', gap: '0%' },
  { code: 'Z5', label: 'Z5 Barat (Tampan)', score: 11, cls: 'Mudah', rs: 2, total: 3, nearest: 'RS Aulia (0,49 km)', gap: '0%' },
  { code: 'Z1', label: 'Z1 Rumbai', score: 7, cls: 'Sulit', rs: 0, total: 10, nearest: 'RSUD Arifin Ahmad (5,71 km)', gap: '100%' },
];

export async function renderHomePage(container, { navigate }) {
  container.innerHTML = `
    <div class="lp-root">
      <!-- ===============================================================
           HERO SECTION: FULL-VIEWPORT 3D PEKANBARU HEALTHCARE DIORAMA
           =============================================================== -->
      <section class="lp-hero" id="lp-hero">
        <canvas class="lp-topo-canvas" id="lp-topo"></canvas>
        <canvas class="lp-maket-canvas" id="lp-maket"></canvas>

        <!-- Left Editorial Hero Column -->
        <div class="lp-col">
          <div class="lp-eyebrow">
            <span class="lp-eyebrow-dot"></span>
            <span>WEBGIS KESEHATAN &middot; KOTA PEKANBARU</span>
          </div>

          <h1 class="lp-title">
            <span class="lp-title-line">Peta Akses</span>
            <span class="lp-title-line">Layanan <em>Kesehatan.</em></span>
          </h1>

          <p class="lp-sub">
            Eksplorasi maket 3D sebaran fasilitas kesehatan, koridor jalan asli, dan kesenjangan
            jangkauan Rumah Sakit Kota Pekanbaru secara langsung dari MongoDB Atlas.
          </p>

          <!-- Original Dual-Lens Switcher (Faskes vs Analisis Akses & Gap RS) -->
          <div class="lp-lens-bar" role="tablist" aria-label="Mode visualisasi maket 3D">
            <button class="lp-lens-btn is-active" data-lens="facilities" role="tab" aria-selected="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2v20M2 12h20"/></svg>
              <span>Sebaran Faskes</span>
            </button>
            <button class="lp-lens-btn" data-lens="access" role="tab" aria-selected="false">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/></svg>
              <span>Akses &amp; Gap RS</span>
            </button>
          </div>

          <!-- Dynamic Pills Row (Categories in Faskes lens / Quick Zone Chips in Access lens) -->
          <div class="lp-pills" id="lp-cat-pills">
            <button class="lp-pill is-active is-all" data-cat="ALL">
              <i style="background:#0b4438"></i>
              <span>Semua</span>
              <small id="cnt-all">30</small>
            </button>
            ${CATEGORY_ORDER.map((cat) => `
              <button class="lp-pill" data-cat="${escapeHtml(cat)}" style="--pill-c:${CATEGORY_COLORS[cat]}">
                <i style="background:${CATEGORY_COLORS[cat]}"></i>
                <span>${escapeHtml(cat === 'Instansi Kesehatan' ? 'Instansi' : cat)}</span>
                <small data-cat-cnt="${escapeHtml(cat)}">&ndash;</small>
              </button>
            `).join('')}
          </div>

          <div class="lp-pills is-hidden" id="lp-zone-pills">
            ${ZONE_META.map((z) => {
              const col = z.cls === 'Sulit' ? '#e05252' : (z.cls === 'Mudah' ? '#f2a63b' : '#22c55e');
              return `
                <button class="lp-pill" data-zone="${z.code}" style="--pill-c:${col}">
                  <i style="background:${col}"></i>
                  <span>${z.code === 'Z1' ? 'Z1 Rumbai (Gap)' : z.label}</span>
                  <small>${z.score}/16</small>
                </button>
              `;
            }).join('')}
          </div>

          <p class="lp-cap" id="lp-cap" aria-live="polite">
            Tinggi blok menunjukkan kepadatan fasilitas kesehatan pada 5 zona survei.
          </p>

          <!-- Primary & Secondary Action Row -->
          <div class="lp-actions">
            <button class="lp-cta-primary" id="lp-open-map">
              <span>Buka Peta Interaktif</span>
              <span class="lp-cta-arrow" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
              </span>
            </button>

            <button class="lp-cta-ghost" id="lp-relief-btn" aria-pressed="false" title="Ubah tampilan 3D timbul atau rata">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
              <span id="lp-relief-lbl">Ratakan</span>
            </button>

            <button class="lp-cta-scroll" id="lp-scroll-overview" title="Lihat ringkasan data &amp; metode">
              <span>Data &amp; Metode</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>
            </button>
          </div>

          <!-- Compact Live Telemetry Ribbon -->
          <div class="lp-telemetry">
            <div class="lp-metric">
              <strong id="lp-kpi-faskes">30</strong>
              <span>Faskes</span>
            </div>
            <div class="lp-metric-sep"></div>
            <div class="lp-metric">
              <strong id="lp-kpi-rs">12</strong>
              <span>Rumah Sakit</span>
            </div>
            <div class="lp-metric-sep"></div>
            <div class="lp-metric">
              <strong>5 Zona</strong>
              <span>27,75 km Rute</span>
            </div>
            <div class="lp-metric-sep"></div>
            <div class="lp-metric is-alert">
              <strong>1 Gap</strong>
              <span>Z1 Rumbai (0 RS)</span>
            </div>
          </div>
        </div>

        <!-- Right Vertical 3D Control Rail -->
        <div class="lp-tools" aria-label="Kontrol maket 3D">
          <button class="lp-tool-btn lp-compass" id="lp-compass" title="Reset arah utara &amp; posisi maket">
            <svg width="18" height="18" viewBox="0 0 24 24">
              <polygon points="12,2 16,12 12,10 8,12" fill="#f2a63b"/>
              <polygon points="12,22 16,12 12,14 8,12" fill="rgba(255,255,255,0.45)"/>
            </svg>
          </button>

          <div class="lp-zoom-group">
            <button class="lp-zoom-btn" id="lp-zoom-in" title="Perbesar maket">+</button>
            <span class="lp-zoom-div"></span>
            <button class="lp-zoom-btn" id="lp-zoom-out" title="Perkecil maket">&minus;</button>
          </div>

          <button class="lp-tool-btn" id="lp-pan-btn" aria-pressed="false" title="Mode geser maket (Pan)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/></svg>
          </button>

          <button class="lp-tool-btn" id="lp-routes-btn" aria-pressed="false" title="Tampilkan / sembunyikan jalur jalan J1–J5">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/></svg>
          </button>

          <button class="lp-tool-btn is-vfx" id="lp-vfx-btn" aria-pressed="true" title="Jeda / jalankan efek animasi ambient">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>
          </button>
        </div>

        <!-- Anchored Frosted Glass Card on 3D Click -->
        <div class="lp-card is-hidden" id="lp-card" role="dialog" aria-label="Ringkasan objek terpilih">
          <button class="lp-card-close" id="lp-card-close" title="Tutup">&times;</button>
          <div class="lp-card-badge" id="lp-card-badge">ZONA</div>
          <h3 class="lp-card-title" id="lp-card-title">Z1 Rumbai</h3>
          <p class="lp-card-meta" id="lp-card-meta"></p>
          <p class="lp-card-desc" id="lp-card-desc"></p>
          <button class="lp-card-link" id="lp-card-link">Eksplorasi di Peta &rarr;</button>
        </div>

        <!-- Subtle Loading Indicator -->
        <div class="lp-loader" id="lp-loader">
          <span class="lp-loader-dot"></span>
          <span>Memuat maket 3D &amp; MongoDB Atlas...</span>
        </div>

        <!-- Bottom-right Interaction Hint -->
        <div class="lp-hint">
          Seret untuk putar, klik kanan/Shift untuk geser. Klik zona atau pin untuk ringkasan.
        </div>
      </section>

      <!-- ===============================================================
           BELOW-THE-FOLD EDITORIAL SECTION (WARM PAPER #FAF7F1)
           =============================================================== -->
      <section class="lp-editorial" id="overview-section">
        <div class="lp-ed-inner">
          <!-- Interactive 5-Zone Accessibility Score Strip -->
          <div class="lp-ed-head">
            <div class="lp-ed-eyebrow">
              <span class="lp-eyebrow-dot"></span>
              <span>POTRET AKSESIBILITAS 5 ZONA KORIDOR</span>
            </div>
            <h2>Kesenjangan Layanan Utara &amp; Selatan <em>Sungai Siak.</em></h2>
            <p>
              Klik salah satu zona di bawah untuk langsung menyorot poligon dan hasil analisis spasialnya pada Peta Interaktif OpenLayers.
            </p>
          </div>

          <div class="lp-zone-strip">
            ${ZONE_META.map((z) => {
              const pct = Math.round((z.score / 16) * 100);
              const tone = z.cls === 'Sulit' ? 'is-danger' : (z.cls === 'Mudah' ? 'is-warn' : 'is-good');
              return `
                <button class="lp-zcard ${tone}" data-open-zone="${z.code}">
                  <div class="lp-zcard-top">
                    <span class="lp-zcard-code">${z.code}</span>
                    <span class="lp-zcard-cls">${z.cls}</span>
                  </div>
                  <div class="lp-zcard-name">${z.label.replace(/^Z\d\s+/, '')}</div>
                  <div class="lp-zcard-score"><strong>${z.score}</strong><span>/16</span></div>
                  <div class="lp-zcard-bar"><i style="width:${pct}%"></i></div>
                  <div class="lp-zcard-foot">
                    <span>${z.total} faskes &middot; ${z.rs} RS</span>
                    <span>${z.nearest}</span>
                  </div>
                </button>
              `;
            }).join('')}
          </div>

          <!-- 2-Column Editorial Cards: 4 Layers & 4 Spatial Methods -->
          <div class="lp-bento">
            <article class="lp-bento-card">
              <div class="lp-bento-tag">DATA SPASIAL &middot; MONGODB ATLAS</div>
              <h3>Empat Layer Utama di Peta</h3>
              <p class="lp-bento-sub">
                Seluruh layer tersimpan sebagai dokumen GeoJSON standar RFC 7946 dengan 4 indeks spasial <code>2dsphere</code>.
              </p>
              <ul class="lp-ed-list">
                <li>
                  <span class="lp-ed-dot" style="background:#e05252"></span>
                  <div>
                    <div class="lp-ed-row"><strong>Fasilitas Kesehatan</strong><span class="lp-chip">30 Point</span></div>
                    <p>12 Rumah Sakit, 8 Apotek, 7 Klinik, 2 Praktik Dokter, dan 1 Instansi Kesehatan (BPJS).</p>
                  </div>
                </li>
                <li>
                  <span class="lp-ed-dot" style="background:#0e8c86"></span>
                  <div>
                    <div class="lp-ed-row"><strong>Jalur Penghubung Wilayah</strong><span class="lp-chip">5 Polyline</span></div>
                    <p>Koridor jalan asli J1–J4 antar-zona &amp; J5 dalam Rumbai sepanjang 27,75 km (762 titik).</p>
                  </div>
                </li>
                <li>
                  <span class="lp-ed-dot" style="background:#f2a63b"></span>
                  <div>
                    <div class="lp-ed-row"><strong>Zona Akses Wilayah</strong><span class="lp-chip">5 Polygon</span></div>
                    <p>Evaluasi skor 4–16 pada 5 koridor survei (luas total 12,75 km&sup2;) dari Sangat Mudah hingga Sulit.</p>
                  </div>
                </li>
                <li>
                  <span class="lp-ed-dot" style="background:#12594a"></span>
                  <div>
                    <div class="lp-ed-row"><strong>Hasil Analisis Jangkauan</strong><span class="lp-chip">10 Fitur</span></div>
                    <p>Buffer 3 ring RS, poligon gap layanan Z1 Rumbai, garis RS terdekat, dan titik rekomendasi prioritas.</p>
                  </div>
                </li>
              </ul>
            </article>

            <article class="lp-bento-card">
              <div class="lp-bento-tag">ANALISIS SPASIAL &middot; PENGAMBILAN KEPUTUSAN</div>
              <h3>Metode Geospasial Terintegrasi</h3>
              <p class="lp-bento-sub">
                Dijalankan secara real-time melalui REST API Express, operator MongoDB, dan Turf.js di sisi server.
              </p>
              <ul class="lp-ed-list">
                <li>
                  <span class="lp-ed-dot" style="background:#15803d"></span>
                  <div>
                    <div class="lp-ed-row"><strong>Buffer Analisis</strong><span class="lp-chip">0,6 / 1,5 / 3,0 km &amp; Custom</span></div>
                    <p>Mengukur jangkauan 12 Rumah Sakit sekaligus slider buffer custom 0,5–5,0 km interaktif.</p>
                  </div>
                </li>
                <li>
                  <span class="lp-ed-dot" style="background:#dc2626"></span>
                  <div>
                    <div class="lp-ed-row"><strong>Overlay Analisis (Difference)</strong><span class="lp-chip">Service Gap</span></div>
                    <p>Menyorot 100% koridor Z1 Rumbai (3,16 km&sup2;) yang berada di luar radius 3 km seluruh RS.</p>
                  </div>
                </li>
                <li>
                  <span class="lp-ed-dot" style="background:#2f6fa6"></span>
                  <div>
                    <div class="lp-ed-row"><strong>Spatial Query 2dsphere</strong><span class="lp-chip">$geoWithin &amp; $geoNear</span></div>
                    <p>Menghitung faskes dalam zona dan jarak geodesik eksak ke RS terdekat dari klik bebas di peta.</p>
                  </div>
                </li>
                <li>
                  <span class="lp-ed-dot" style="background:#d97706"></span>
                  <div>
                    <div class="lp-ed-row"><strong>Weighted Overlay &amp; Simulasi RS</strong><span class="lp-chip">Skor 0–100</span></div>
                    <p>Simulasi Multi-Ring Buffer penempatan RS baru; pusat Z1 meraih 75/100 (Sangat Layak, +4 poin).</p>
                  </div>
                </li>
              </ul>
            </article>
          </div>

          <!-- Purpose & Impact Callout -->
          <div class="lp-purpose">
            <div class="lp-purpose-body">
              <div class="lp-bento-tag">TUJUAN &amp; MANFAAT PROYEK</div>
              <h3>Dari Peta Survei ke Keputusan Pemerataan Kesehatan</h3>
              <p>
                <strong>Tujuan:</strong> Menghadirkan portal WebGIS interaktif berbasis OpenLayers yang terhubung
                langsung ke MongoDB Atlas guna memetakan sebaran faskes, koridor jalan asli, dan tingkat kemudahan
                akses pada 5 zona koridor utama Kota Pekanbaru.
              </p>
              <p>
                <strong>Manfaat:</strong> Memudahkan masyarakat menemukan fasilitas kesehatan terdekat secara visual,
                sekaligus memberikan bukti empiris bagi perencana wilayah—menunjukkan bahwa penempatan 1 Rumah Sakit
                baru di pusat Z1 Rumbai meningkatkan status akses dari <em>Sulit (7)</em> menjadi <em>Mudah (11)</em>.
              </p>
            </div>
            <div class="lp-purpose-cta">
              <button class="lp-cta-emerald" id="lp-ed-open-map">
                <span>Mulai Eksplorasi Peta</span>
                <span>&rarr;</span>
              </button>
              <span class="lp-purpose-meta">OpenLayers v10 &middot; Express &middot; MongoDB Atlas</span>
            </div>
          </div>
        </div>
      </section>

      <footer class="lp-footer">
        <div class="lp-footer-inner">
          <span><strong>WebGIS Aksesibilitas Fasilitas Kesehatan Kota Pekanbaru</strong> &middot; Kelompok 2 (3 TI A)</span>
          <span>OpenLayers &bull; Three.js &bull; Express REST API &bull; MongoDB Atlas (<code>2dsphere</code>)</span>
        </div>
      </footer>
    </div>
  `;

  // DOM References
  const topoCanvas = container.querySelector('#lp-topo');
  const maketCanvas = container.querySelector('#lp-maket');
  const catPillsWrap = container.querySelector('#lp-cat-pills');
  const zonePillsWrap = container.querySelector('#lp-zone-pills');
  const capEl = container.querySelector('#lp-cap');
  const reliefBtn = container.querySelector('#lp-relief-btn');
  const reliefLbl = container.querySelector('#lp-relief-lbl');
  const compassBtn = container.querySelector('#lp-compass');
  const panBtn = container.querySelector('#lp-pan-btn');
  const routesBtn = container.querySelector('#lp-routes-btn');
  const vfxBtn = container.querySelector('#lp-vfx-btn');
  const loaderEl = container.querySelector('#lp-loader');

  const cardEl = container.querySelector('#lp-card');
  const cardBadge = container.querySelector('#lp-card-badge');
  const cardTitle = container.querySelector('#lp-card-title');
  const cardMeta = container.querySelector('#lp-card-meta');
  const cardDesc = container.querySelector('#lp-card-desc');
  const cardLink = container.querySelector('#lp-card-link');

  // State
  let activeLens = 'facilities';
  let activeCategory = 'ALL';
  let isFlat = false;
  let panMode = false;
  let showRoutes = false;
  let vfxEnabled = true;
  let cardTargetRoute = '/map';
  let maket = null;
  let disposed = false;

  const topo = createTopoBackground(topoCanvas);

  function updateCaption() {
    if (activeLens === 'access') {
      capEl.textContent = isFlat
        ? 'Tampilan rata mode Analisis Akses: ring 3 km RS, rute J1–J5, dan bintang rekomendasi Z1 Rumbai.'
        : 'Tinggi & warna blok menunjukkan skor aksesibilitas zona (Z2 tertinggi 15, Z1 terendah 7 · gap RS).';
      return;
    }
    if (isFlat) {
      capEl.textContent =
        activeCategory === 'ALL'
          ? 'Tampilan rata. Pin tetap menandai sebaran 30 fasilitas kesehatan di 5 zona koridor.'
          : `Tampilan rata. Pin menandai lokasi kategori ${activeCategory} di Kota Pekanbaru.`;
    } else {
      capEl.textContent =
        activeCategory === 'ALL'
          ? 'Tinggi blok menunjukkan kepadatan fasilitas kesehatan pada 5 zona survei.'
          : `Tinggi blok menunjukkan jumlah ${activeCategory} pada tiap zona survei.`;
    }
  }

  function showCardForSelection(sel) {
    if (!sel) {
      cardEl.classList.add('is-hidden');
      return;
    }
    cardEl.classList.remove('is-hidden');

    if (sel.kind === 'zone') {
      const p = sel.data || {};
      const code = p.zoneCode || p.code || 'Z1';
      const meta = ZONE_META.find((z) => z.code === code);
      const cls = p.accessClass || meta?.cls || 'Mudah';
      const score = p.score ?? p.totalScore ?? meta?.score ?? 10;
      const totF = p.facilityCountLive ?? p.totalFacilities ?? p.facilityCount ?? meta?.total ?? '-';
      const rsF = p.hospitalCountLive ?? p.hospitalCount ?? meta?.rs ?? '-';
      const distKm = p.nearestHospitalKm ?? p.nearestHospitalDistanceKm;
      const nearest = p.nearestHospitalName && distKm != null
        ? `${p.nearestHospitalName} (${Number(distKm).toFixed(2).replace('.', ',')} km)`
        : (meta?.nearest || '-');

      cardBadge.textContent = `${code} · ${cls.toUpperCase()}`;
      cardBadge.style.background = cls === 'Sulit' ? '#dc2626' : (cls === 'Mudah' ? '#d97706' : '#15803d');
      cardTitle.textContent = p.name || meta?.label || code;
      cardMeta.textContent = `Skor Akses ${score}/16 · ${totF} Faskes (${rsF} RS)`;
      cardDesc.textContent = `RS terdekat: ${nearest}`;
      cardLink.textContent = 'Sorot Zona di Peta →';
      cardTargetRoute = `/map?focus=${encodeURIComponent(code)}`;
    } else {
      const p = sel.data || {};
      const sub = p.facilitySubType || 'Fasilitas';
      const zCode = p.zoneCode || p.zoneId || '';
      cardBadge.textContent = sub.toUpperCase();
      cardBadge.style.background = CATEGORY_COLORS[sub] || '#12594a';
      cardTitle.textContent = p.name || 'Fasilitas Kesehatan';
      cardMeta.textContent = zCode ? `Koridor ${zCode}${p.isHospital ? ' · Layanan Rujukan' : ''}` : 'Kota Pekanbaru';
      cardDesc.textContent = p.address || p.notes || 'Terdata pada survei lapangan WebGIS Kesehatan Pekanbaru.';
      cardLink.textContent = `Filter ${sub} di Peta →`;
      cardTargetRoute = `/map?subType=${encodeURIComponent(sub)}${zCode ? `&focus=${encodeURIComponent(zCode)}` : ''}`;
    }
  }

  function positionCard(sx, sy, visible) {
    if (!visible || cardEl.classList.contains('is-hidden')) return;
    const heroRect = container.querySelector('#lp-hero').getBoundingClientRect();
    const cw = 252;
    const ch = 156;
    const left = Math.max(16, Math.min(heroRect.width - cw - 76, sx + 18));
    const top = Math.max(82, Math.min(heroRect.height - ch - 28, sy - ch / 2));
    cardEl.style.transform = `translate3d(${left}px, ${top}px, 0)`;
  }

  // Fetch live GeoJSON from backend API (MongoDB Atlas)
  try {
    const [zonesRes, facRes, routesRes, analysisRes] = await Promise.all([
      fetchZones(),
      fetchFacilities(),
      fetchRoutes(),
      fetchAnalysisLayer(),
    ]);
    if (disposed) return () => {};

    const zones = zonesRes.features || [];
    const facilities = facRes.features || [];
    const routes = routesRes.features || [];
    const analysis = analysisRes.features || [];

    // Populate live category counts
    const counts = {};
    CATEGORY_ORDER.forEach((c) => { counts[c] = 0; });
    facilities.forEach((f) => {
      const st = f.properties?.facilitySubType;
      if (st in counts) counts[st] += 1;
    });
    const allEl = container.querySelector('#cnt-all');
    if (allEl) allEl.textContent = String(facilities.length);
    const kpiF = container.querySelector('#lp-kpi-faskes');
    if (kpiF) kpiF.textContent = String(facilities.length);
    const kpiRs = container.querySelector('#lp-kpi-rs');
    if (kpiRs) kpiRs.textContent = String(counts['Rumah Sakit'] || 12);

    CATEGORY_ORDER.forEach((c) => {
      const el = container.querySelector(`[data-cat-cnt="${c}"]`);
      if (el) el.textContent = String(counts[c] ?? 0);
    });

    maket = createPekanbaruMaket3D(
      maketCanvas,
      { zones, facilities, routes, analysis },
      {
        onSelect: showCardForSelection,
        onAnchorUpdate: positionCard,
        onCompassChange(deg) {
          compassBtn.style.setProperty('--compass-deg', `${deg.toFixed(1)}deg`);
        },
      }
    );
    loaderEl?.classList.add('is-done');
  } catch (err) {
    console.warn('[Home 3D] Gagal memuat data spasial:', err);
    if (loaderEl) {
      loaderEl.innerHTML = '<span>Maket 3D gagal memuat data server. Pastikan backend aktif.</span>';
    }
  }

  // Lens Switcher
  container.querySelectorAll('.lp-lens-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lens = btn.getAttribute('data-lens');
      if (lens === activeLens) return;
      activeLens = lens;
      container.querySelectorAll('.lp-lens-btn').forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', String(on));
      });
      catPillsWrap.classList.toggle('is-hidden', activeLens !== 'facilities');
      zonePillsWrap.classList.toggle('is-hidden', activeLens !== 'access');
      routesBtn.classList.toggle('is-active', showRoutes || activeLens === 'access');
      maket?.setLens(activeLens);
      updateCaption();
    });
  });

  // Category Filter Pills
  catPillsWrap.querySelectorAll('.lp-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      activeCategory = pill.getAttribute('data-cat');
      catPillsWrap.querySelectorAll('.lp-pill').forEach((p) => {
        p.classList.toggle('is-active', p === pill);
      });
      maket?.setCategory(activeCategory);
      updateCaption();
    });
  });

  // Quick Zone Jump Chips (Access Lens)
  zonePillsWrap.querySelectorAll('.lp-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      const code = pill.getAttribute('data-zone');
      zonePillsWrap.querySelectorAll('.lp-pill').forEach((p) => {
        p.classList.toggle('is-active', p === pill);
      });
      maket?.focusZoneCode(code);
    });
  });

  // Relief Toggle (Ratakan <-> Timbulkan)
  reliefBtn.addEventListener('click', () => {
    isFlat = !isFlat;
    reliefBtn.setAttribute('aria-pressed', String(isFlat));
    reliefBtn.classList.toggle('is-active', isFlat);
    reliefLbl.textContent = isFlat ? 'Timbulkan' : 'Ratakan';
    maket?.setFlat(isFlat);
    updateCaption();
  });

  // 3D Toolbar Controls
  compassBtn.addEventListener('click', () => maket?.resetView());
  container.querySelector('#lp-zoom-in').addEventListener('click', () => maket?.zoom(-3.2));
  container.querySelector('#lp-zoom-out').addEventListener('click', () => maket?.zoom(3.2));

  panBtn.addEventListener('click', () => {
    panMode = !panMode;
    panBtn.classList.toggle('is-active', panMode);
    panBtn.setAttribute('aria-pressed', String(panMode));
    maket?.setPanMode(panMode);
  });

  routesBtn.addEventListener('click', () => {
    showRoutes = !showRoutes;
    routesBtn.classList.toggle('is-active', showRoutes || activeLens === 'access');
    routesBtn.setAttribute('aria-pressed', String(showRoutes));
    maket?.setShowRoutes(showRoutes);
  });

  vfxBtn.addEventListener('click', () => {
    vfxEnabled = !vfxEnabled;
    vfxBtn.classList.toggle('is-paused', !vfxEnabled);
    vfxBtn.setAttribute('aria-pressed', String(vfxEnabled));
    topo.setPaused(!vfxEnabled);
    maket?.setVfx(vfxEnabled);
  });

  // Floating Card Close & Deep-Link CTA
  container.querySelector('#lp-card-close').addEventListener('click', () => {
    maket?.clearSelection();
  });
  cardLink.addEventListener('click', () => navigate(cardTargetRoute));

  // Hero Primary CTA (carries active category filter if set!)
  container.querySelector('#lp-open-map').addEventListener('click', () => {
    if (activeLens === 'facilities' && activeCategory !== 'ALL') {
      navigate(`/map?subType=${encodeURIComponent(activeCategory)}`);
    } else if (activeLens === 'access') {
      navigate('/map?focus=Z1');
    } else {
      navigate('/map');
    }
  });

  // Smooth scroll to below-the-fold editorial section
  container.querySelector('#lp-scroll-overview').addEventListener('click', () => {
    container.querySelector('#overview-section')?.scrollIntoView({ behavior: 'smooth' });
  });

  // Editorial section interactive zone cards & bottom CTA
  container.querySelectorAll('[data-open-zone]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const code = btn.getAttribute('data-open-zone');
      navigate(`/map?focus=${encodeURIComponent(code)}`);
    });
  });
  container.querySelector('#lp-ed-open-map')?.addEventListener('click', () => navigate('/map'));

  // Cleanup on route transition away from Home
  return () => {
    disposed = true;
    topo.dispose();
    maket?.dispose();
  };
}
