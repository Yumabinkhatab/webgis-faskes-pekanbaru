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

const SHORT_LABEL = {
  'Rumah Sakit': 'Rumah Sakit',
  Apotek: 'Apotek',
  Klinik: 'Klinik',
  'Praktik Dokter': 'Dokter',
  'Instansi Kesehatan': 'Instansi',
};

const ZONE_META = [
  { code: 'Z2', label: 'Z2 Pusat-selatan', short: 'Z2 Pusat-sel', score: 15, cls: 'Sangat mudah', rs: 3, total: 9, nearest: 'RS Syafira (0,11 km)', gap: '0%' },
  { code: 'Z3', label: 'Z3 Pusat-utara', short: 'Z3 Pusat-ut', score: 14, cls: 'Sangat mudah', rs: 4, total: 5, nearest: 'RSIA Zainab (0,14 km)', gap: '0%' },
  { code: 'Z4', label: 'Z4 Selatan', short: 'Z4 Selatan', score: 12, cls: 'Mudah', rs: 3, total: 3, nearest: 'RSIA Budhi Mulya (0,54 km)', gap: '0%' },
  { code: 'Z5', label: 'Z5 Barat (Tampan)', short: 'Z5 Tampan', score: 11, cls: 'Mudah', rs: 2, total: 3, nearest: 'RS Aulia (0,49 km)', gap: '0%' },
  { code: 'Z1', label: 'Z1 Rumbai', short: 'Z1 Rumbai (Gap)', score: 7, cls: 'Sulit', rs: 0, total: 10, nearest: 'RSUD Arifin Ahmad (5,71 km)', gap: '100%' },
];

export async function renderHomePage(container, { navigate }) {
  container.innerHTML = `
    <div class="cl-root">
      <!-- ===============================================================
           HERO SECTION: LIGHT CLINICAL STUDIO + PORCELAIN 3D PEKANBARU
           =============================================================== -->
      <section class="cl-hero" id="cl-hero">
        <canvas class="cl-grid-canvas" id="cl-grid"></canvas>
        <canvas class="cl-maket-canvas" id="cl-maket"></canvas>

        <!-- Left Clinical Editorial & Diagnostic Column -->
        <div class="cl-col">
          <div class="cl-coord-tag">
            <span class="cl-cross-icon" aria-hidden="true">+</span>
            <span>0.533&deg;N 101.445&deg;E &middot; ATLAS SPASIAL KESEHATAN</span>
          </div>

          <h1 class="cl-title">
            <span>Atlas Akses</span>
            <span>Layanan <strong>Kesehatan</strong></span>
            <span class="cl-title-city">Kota Pekanbaru</span>
          </h1>

          <p class="cl-sub">
            Pemetaan interaktif 3D sebaran fasilitas kesehatan, koridor jalan asli, dan deteksi
            kesenjangan jangkauan Rumah Sakit berbasis MongoDB Atlas <code>2dsphere</code>.
          </p>

          <div class="cl-actions">
            <button class="cl-btn-primary" id="cl-open-map">
              <span>Buka Peta Interaktif</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
            </button>
            <button class="cl-btn-secondary" id="cl-scroll-overview">
              <span>Ringkasan &amp; Metode</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>
            </button>
          </div>

          <!-- 2x2 Clinical Diagnostic Telemetry Cards -->
          <div class="cl-diag-grid">
            <div class="cl-diag-card">
              <span class="cl-diag-label">TOTAL FASILITAS</span>
              <div class="cl-diag-val"><strong id="cl-kpi-faskes">30</strong><span>titik survei</span></div>
            </div>
            <div class="cl-diag-card">
              <span class="cl-diag-label">RUMAH SAKIT</span>
              <div class="cl-diag-val is-cobalt"><strong id="cl-kpi-rs">12</strong><span>rujukan aktif</span></div>
            </div>
            <div class="cl-diag-card">
              <span class="cl-diag-label">KORIDOR JALAN</span>
              <div class="cl-diag-val is-teal"><strong>27,75</strong><span>km (J1&ndash;J5)</span></div>
            </div>
            <div class="cl-diag-card is-alert" id="cl-quick-z1" role="button" tabindex="0" title="Klik untuk sorot Z1 Rumbai pada maket 3D">
              <span class="cl-diag-label">DETEKSI GAP RS</span>
              <div class="cl-diag-val is-danger"><strong>Z1 Rumbai</strong><span>0 RS &middot; 5,71 km</span></div>
            </div>
          </div>
        </div>

        <!-- Right Vertical Clinical Studio 3D Controls -->
        <div class="cl-tools" aria-label="Kontrol maket 3D">
          <button class="cl-tool-btn cl-compass" id="cl-compass" title="Reset arah utara &amp; posisi maket">
            <svg width="18" height="18" viewBox="0 0 24 24">
              <polygon points="12,2 16,12 12,10 8,12" fill="#dc2626"/>
              <polygon points="12,22 16,12 12,14 8,12" fill="#94a3b8"/>
            </svg>
          </button>

          <div class="cl-zoom-group">
            <button class="cl-zoom-btn" id="cl-zoom-in" title="Perbesar maket">+</button>
            <span class="cl-zoom-div"></span>
            <button class="cl-zoom-btn" id="cl-zoom-out" title="Perkecil maket">&minus;</button>
          </div>

          <button class="cl-tool-btn" id="cl-pan-btn" aria-pressed="false" title="Mode geser maket (Pan)">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/></svg>
          </button>

          <button class="cl-tool-btn" id="cl-routes-btn" aria-pressed="false" title="Tampilkan / sembunyikan jalur jalan J1–J5">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/></svg>
          </button>

          <button class="cl-tool-btn is-vfx" id="cl-vfx-btn" aria-pressed="true" title="Jeda / jalankan efek animasi pulse">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
          </button>
        </div>

        <!-- Bottom-Center Floating Clinical Interactive Dock (Cohesive with /map Dock) -->
        <div class="cl-dock-wrap">
          <div class="cl-dock-caption" id="cl-cap" aria-live="polite">
            Tinggi blok 3D menunjukkan kepadatan fasilitas kesehatan pada 5 zona koridor Pekanbaru.
          </div>

          <div class="cl-dock">
            <!-- Dual-Lens Toggle -->
            <div class="cl-lens-seg" role="tablist" aria-label="Mode visualisasi maket 3D">
              <button class="cl-lens-btn is-active" data-lens="facilities" role="tab" aria-selected="true">
                <span>Sebaran Faskes</span>
              </button>
              <button class="cl-lens-btn" data-lens="access" role="tab" aria-selected="false">
                <span>Akses &amp; Gap RS</span>
              </button>
            </div>

            <span class="cl-dock-sep" aria-hidden="true"></span>

            <!-- Filter Pills (Facilities Lens) -->
            <div class="cl-chips" id="cl-cat-pills">
              <button class="cl-chip is-active is-all" data-cat="ALL">
                <i style="background:#ffffff"></i>
                <span>Semua</span>
                <small id="cnt-all">30</small>
              </button>
              ${CATEGORY_ORDER.map((cat) => `
                <button class="cl-chip" data-cat="${escapeHtml(cat)}" style="--chip-c:${CATEGORY_COLORS[cat]}">
                  <i style="background:${CATEGORY_COLORS[cat]}"></i>
                  <span>${escapeHtml(SHORT_LABEL[cat])}</span>
                  <small data-cat-cnt="${escapeHtml(cat)}">&ndash;</small>
                </button>
              `).join('')}
            </div>

            <!-- Zone Focus Chips (Access Lens) -->
            <div class="cl-chips is-hidden" id="cl-zone-pills">
              ${ZONE_META.map((z) => {
                const col = z.cls === 'Sulit' ? '#dc2626' : (z.cls === 'Mudah' ? '#0284c7' : '#0d9488');
                return `
                  <button class="cl-chip" data-zone="${z.code}" style="--chip-c:${col}">
                    <i style="background:${col}"></i>
                    <span>${z.short}</span>
                    <small>${z.score}/16</small>
                  </button>
                `;
              }).join('')}
            </div>

            <span class="cl-dock-sep" aria-hidden="true"></span>

            <!-- Relief Toggle inside Dock -->
            <button class="cl-relief-btn" id="cl-relief-btn" aria-pressed="false" title="Ubah tampilan 3D timbul atau rata">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
              <span id="cl-relief-lbl">Ratakan</span>
            </button>
          </div>
        </div>

        <!-- Anchored Crisp White Clinical Card on 3D Click -->
        <div class="cl-card is-hidden" id="cl-card" role="dialog" aria-label="Ringkasan objek terpilih">
          <button class="cl-card-close" id="cl-card-close" title="Tutup">&times;</button>
          <div class="cl-card-badge" id="cl-card-badge">ZONA</div>
          <h3 class="cl-card-title" id="cl-card-title">Z1 Rumbai</h3>
          <p class="cl-card-meta" id="cl-card-meta"></p>
          <p class="cl-card-desc" id="cl-card-desc"></p>
          <button class="cl-card-link" id="cl-card-link">Sorot Zona di Peta &rarr;</button>
        </div>

        <!-- Subtle Loading Indicator -->
        <div class="cl-loader" id="cl-loader">
          <span class="cl-loader-dot"></span>
          <span>Memuat maket 3D &amp; MongoDB Atlas...</span>
        </div>

        <!-- Minimal Interaction Hint -->
        <div class="cl-hint">
          Seret putar &middot; Shift/klik kanan geser &middot; Klik zona/pin
        </div>
      </section>

      <!-- ===============================================================
           BELOW-THE-FOLD CLINICAL EDITORIAL SUMMARY
           =============================================================== -->
      <section class="cl-editorial" id="overview-section">
        <div class="cl-ed-inner">
          <div class="cl-ed-head">
            <div class="cl-ed-eyebrow">
              <span class="cl-cross-mini">+</span>
              <span>DIAGNOSTIK AKSESIBILITAS 5 ZONA KORIDOR</span>
            </div>
            <h2>Kesenjangan Layanan Utara &amp; Selatan <span>Sungai Siak</span></h2>
            <p>
              Klik salah satu kartu zona untuk langsung membuka dan menyorot wilayah beserta analisis spasialnya pada Peta Interaktif OpenLayers.
            </p>
          </div>

          <div class="cl-zone-strip">
            ${ZONE_META.map((z) => {
              const pct = Math.round((z.score / 16) * 100);
              const tone = z.cls === 'Sulit' ? 'is-danger' : (z.cls === 'Mudah' ? 'is-cobalt' : 'is-teal');
              return `
                <button class="cl-zcard ${tone}" data-open-zone="${z.code}">
                  <div class="cl-zcard-top">
                    <span class="cl-zcard-code">${z.code}</span>
                    <span class="cl-zcard-cls">${z.cls}</span>
                  </div>
                  <div class="cl-zcard-name">${z.label.replace(/^Z\d\s+/, '')}</div>
                  <div class="cl-zcard-score"><strong>${z.score}</strong><span>/16</span></div>
                  <div class="cl-zcard-bar"><i style="width:${pct}%"></i></div>
                  <div class="cl-zcard-foot">
                    <span>${z.total} faskes &middot; ${z.rs} RS</span>
                    <span>${z.nearest}</span>
                  </div>
                </button>
              `;
            }).join('')}
          </div>

          <div class="cl-bento">
            <article class="cl-bento-card">
              <div class="cl-bento-tag">DATA SPASIAL &middot; MONGODB ATLAS</div>
              <h3>Empat Layer Utama di Peta</h3>
              <p class="cl-bento-sub">
                Seluruh layer tersimpan sebagai dokumen GeoJSON standar RFC 7946 dengan 4 indeks spasial <code>2dsphere</code>.
              </p>
              <ul class="cl-ed-list">
                <li>
                  <span class="cl-ed-dot" style="background:#dc2626"></span>
                  <div>
                    <div class="cl-ed-row"><strong>Fasilitas Kesehatan</strong><span class="cl-tag">30 Point</span></div>
                    <p>12 Rumah Sakit, 8 Apotek, 7 Klinik, 2 Praktik Dokter, dan 1 Instansi Kesehatan (BPJS).</p>
                  </div>
                </li>
                <li>
                  <span class="cl-ed-dot" style="background:#0b5ed7"></span>
                  <div>
                    <div class="cl-ed-row"><strong>Jalur Penghubung Wilayah</strong><span class="cl-tag">5 Polyline</span></div>
                    <p>Koridor jalan asli J1&ndash;J4 antar-zona &amp; J5 dalam Rumbai sepanjang 27,75 km (762 titik).</p>
                  </div>
                </li>
                <li>
                  <span class="cl-ed-dot" style="background:#0d9488"></span>
                  <div>
                    <div class="cl-ed-row"><strong>Zona Akses Wilayah</strong><span class="cl-tag">5 Polygon</span></div>
                    <p>Evaluasi skor 4&ndash;16 pada 5 koridor survei (luas total 12,75 km&sup2;) dari Sangat Mudah hingga Sulit.</p>
                  </div>
                </li>
                <li>
                  <span class="cl-ed-dot" style="background:#6366f1"></span>
                  <div>
                    <div class="cl-ed-row"><strong>Hasil Analisis Jangkauan</strong><span class="cl-tag">10 Fitur</span></div>
                    <p>Buffer 3 ring RS, poligon gap layanan Z1 Rumbai, garis RS terdekat, dan titik rekomendasi prioritas.</p>
                  </div>
                </li>
              </ul>
            </article>

            <article class="cl-bento-card">
              <div class="cl-bento-tag">ANALISIS SPASIAL &middot; PENGAMBILAN KEPUTUSAN</div>
              <h3>Metode Geospasial Terintegrasi</h3>
              <p class="cl-bento-sub">
                Dijalankan secara real-time melalui REST API Express, operator MongoDB, dan Turf.js di sisi server.
              </p>
              <ul class="cl-ed-list">
                <li>
                  <span class="cl-ed-dot" style="background:#0d9488"></span>
                  <div>
                    <div class="cl-ed-row"><strong>Buffer Analisis</strong><span class="cl-tag">0,6 / 1,5 / 3,0 km &amp; Custom</span></div>
                    <p>Mengukur jangkauan 12 Rumah Sakit sekaligus slider buffer custom 0,5&ndash;5,0 km interaktif.</p>
                  </div>
                </li>
                <li>
                  <span class="cl-ed-dot" style="background:#dc2626"></span>
                  <div>
                    <div class="cl-ed-row"><strong>Overlay Analisis (Difference)</strong><span class="cl-tag">Service Gap</span></div>
                    <p>Menyorot 100% koridor Z1 Rumbai (3,16 km&sup2;) yang berada di luar radius 3 km seluruh RS.</p>
                  </div>
                </li>
                <li>
                  <span class="cl-ed-dot" style="background:#0b5ed7"></span>
                  <div>
                    <div class="cl-ed-row"><strong>Spatial Query 2dsphere</strong><span class="cl-tag">$geoWithin &amp; $geoNear</span></div>
                    <p>Menghitung faskes dalam zona dan jarak geodesik eksak ke RS terdekat dari klik bebas di peta.</p>
                  </div>
                </li>
                <li>
                  <span class="cl-ed-dot" style="background:#d97706"></span>
                  <div>
                    <div class="cl-ed-row"><strong>Weighted Overlay &amp; Simulasi RS</strong><span class="cl-tag">Skor 0&ndash;100</span></div>
                    <p>Simulasi Multi-Ring Buffer penempatan RS baru; pusat Z1 meraih 75/100 (Sangat Layak, +4 poin).</p>
                  </div>
                </li>
              </ul>
            </article>
          </div>

          <div class="cl-purpose">
            <div class="cl-purpose-body">
              <div class="cl-bento-tag">TUJUAN &amp; MANFAAT PROYEK</div>
              <h3>Dari Peta Survei ke Keputusan Pemerataan Kesehatan</h3>
              <p>
                <strong>Tujuan:</strong> Menghadirkan portal WebGIS interaktif berbasis OpenLayers yang terhubung
                langsung ke MongoDB Atlas guna memetakan sebaran faskes, koridor jalan asli, dan tingkat kemudahan
                akses pada 5 zona koridor utama Kota Pekanbaru.
              </p>
              <p>
                <strong>Manfaat:</strong> Memudahkan masyarakat menemukan fasilitas kesehatan terdekat secara visual,
                sekaligus memberikan bukti empiris bagi perencana wilayah&mdash;menunjukkan bahwa penempatan 1 Rumah Sakit
                baru di pusat Z1 Rumbai meningkatkan status akses dari <em>Sulit (7)</em> menjadi <em>Mudah (11)</em>.
              </p>
            </div>
            <div class="cl-purpose-cta">
              <button class="cl-btn-primary" id="cl-ed-open-map">
                <span>Mulai Eksplorasi Peta</span>
                <span>&rarr;</span>
              </button>
              <span class="cl-purpose-meta">OpenLayers v10 &middot; Three.js &middot; Express &middot; MongoDB Atlas</span>
            </div>
          </div>
        </div>
      </section>

      <footer class="cl-footer">
        <div class="cl-footer-inner">
          <span><strong>MedAtlas Pekanbaru</strong> &middot; WebGIS Aksesibilitas Fasilitas Kesehatan (Kelompok 2 &mdash; 3 TI A)</span>
          <span>OpenLayers &bull; Three.js &bull; Express REST API &bull; MongoDB Atlas (<code>2dsphere</code>)</span>
        </div>
      </footer>
    </div>
  `;

  // DOM References
  const gridCanvas = container.querySelector('#cl-grid');
  const maketCanvas = container.querySelector('#cl-maket');
  const catPillsWrap = container.querySelector('#cl-cat-pills');
  const zonePillsWrap = container.querySelector('#cl-zone-pills');
  const capEl = container.querySelector('#cl-cap');
  const reliefBtn = container.querySelector('#cl-relief-btn');
  const reliefLbl = container.querySelector('#cl-relief-lbl');
  const compassBtn = container.querySelector('#cl-compass');
  const panBtn = container.querySelector('#cl-pan-btn');
  const routesBtn = container.querySelector('#cl-routes-btn');
  const vfxBtn = container.querySelector('#cl-vfx-btn');
  const loaderEl = container.querySelector('#cl-loader');

  const cardEl = container.querySelector('#cl-card');
  const cardBadge = container.querySelector('#cl-card-badge');
  const cardTitle = container.querySelector('#cl-card-title');
  const cardMeta = container.querySelector('#cl-card-meta');
  const cardDesc = container.querySelector('#cl-card-desc');
  const cardLink = container.querySelector('#cl-card-link');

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

  const backdrop = createTopoBackground(gridCanvas);

  function updateCaption() {
    if (activeLens === 'access') {
      capEl.textContent = isFlat
        ? 'Mode Rata (Akses & Gap RS): ring 3 km RS, jalur J1–J5, dan titik rekomendasi RS baru Z1 Rumbai.'
        : 'Tinggi & warna blok menunjukkan skor aksesibilitas zona (Z2 tertinggi 15, Z1 Rumbai 7 · defisit RS).';
      return;
    }
    if (isFlat) {
      capEl.textContent =
        activeCategory === 'ALL'
          ? 'Tampilan rata. Pin medis menandai sebaran 30 fasilitas kesehatan pada 5 koridor survei.'
          : `Tampilan rata. Pin menandai sebaran kategori ${activeCategory} di Kota Pekanbaru.`;
    } else {
      capEl.textContent =
        activeCategory === 'ALL'
          ? 'Tinggi blok 3D menunjukkan kepadatan fasilitas kesehatan pada 5 zona koridor Pekanbaru.'
          : `Tinggi blok 3D menunjukkan jumlah ${activeCategory} pada tiap zona survei.`;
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
      cardBadge.style.background = cls === 'Sulit' ? '#dc2626' : (cls === 'Mudah' ? '#0284c7' : '#0d9488');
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
      cardBadge.style.background = CATEGORY_COLORS[sub] || '#0b5ed7';
      cardTitle.textContent = p.name || 'Fasilitas Kesehatan';
      cardMeta.textContent = zCode ? `Koridor ${zCode}${p.isHospital ? ' · Layanan Rujukan' : ''}` : 'Kota Pekanbaru';
      cardDesc.textContent = p.address || p.notes || 'Terdata pada survei lapangan WebGIS Kesehatan Pekanbaru.';
      cardLink.textContent = `Filter ${sub} di Peta →`;
      cardTargetRoute = `/map?subType=${encodeURIComponent(sub)}${zCode ? `&focus=${encodeURIComponent(zCode)}` : ''}`;
    }
  }

  function positionCard(sx, sy, visible) {
    if (!visible || cardEl.classList.contains('is-hidden')) return;
    const heroRect = container.querySelector('#cl-hero').getBoundingClientRect();
    const cw = 264;
    const ch = 160;
    const left = Math.max(16, Math.min(heroRect.width - cw - 78, sx + 48));
    const top = Math.max(78, Math.min(heroRect.height - ch - 118, sy - ch / 2 + 12));
    cardEl.style.transform = `translate3d(${left}px, ${top}px, 0)`;
  }

  function activateLens(lens) {
    if (lens === activeLens) return;
    activeLens = lens;
    container.querySelectorAll('.cl-lens-btn').forEach((b) => {
      const on = b.getAttribute('data-lens') === activeLens;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', String(on));
    });
    catPillsWrap.classList.toggle('is-hidden', activeLens !== 'facilities');
    zonePillsWrap.classList.toggle('is-hidden', activeLens !== 'access');
    routesBtn.classList.toggle('is-active', showRoutes || activeLens === 'access');
    maket?.setLens(activeLens);
    updateCaption();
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

    const counts = {};
    CATEGORY_ORDER.forEach((c) => { counts[c] = 0; });
    facilities.forEach((f) => {
      const st = f.properties?.facilitySubType;
      if (st in counts) counts[st] += 1;
    });
    const allEl = container.querySelector('#cnt-all');
    if (allEl) allEl.textContent = String(facilities.length);
    const kpiF = container.querySelector('#cl-kpi-faskes');
    if (kpiF) kpiF.textContent = String(facilities.length);
    const kpiRs = container.querySelector('#cl-kpi-rs');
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
  container.querySelectorAll('.cl-lens-btn').forEach((btn) => {
    btn.addEventListener('click', () => activateLens(btn.getAttribute('data-lens')));
  });

  // Quick Z1 Diagnostic Alert Card -> switches to Access Lens & flies camera straight to Z1!
  const quickZ1 = container.querySelector('#cl-quick-z1');
  const jumpToZ1 = () => {
    activateLens('access');
    zonePillsWrap.querySelectorAll('.cl-chip').forEach((p) => {
      p.classList.toggle('is-active', p.getAttribute('data-zone') === 'Z1');
    });
    maket?.focusZoneCode('Z1');
  };
  quickZ1?.addEventListener('click', jumpToZ1);
  quickZ1?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      jumpToZ1();
    }
  });

  // Category Filter Pills
  catPillsWrap.querySelectorAll('.cl-chip').forEach((pill) => {
    pill.addEventListener('click', () => {
      activeCategory = pill.getAttribute('data-cat');
      catPillsWrap.querySelectorAll('.cl-chip').forEach((p) => {
        p.classList.toggle('is-active', p === pill);
      });
      maket?.setCategory(activeCategory);
      updateCaption();
    });
  });

  // Zone Jump Chips (Access Lens)
  zonePillsWrap.querySelectorAll('.cl-chip').forEach((pill) => {
    pill.addEventListener('click', () => {
      const code = pill.getAttribute('data-zone');
      zonePillsWrap.querySelectorAll('.cl-chip').forEach((p) => {
        p.classList.toggle('is-active', p === pill);
      });
      maket?.focusZoneCode(code);
    });
  });

  // Relief Toggle
  reliefBtn.addEventListener('click', () => {
    isFlat = !isFlat;
    reliefBtn.setAttribute('aria-pressed', String(isFlat));
    reliefBtn.classList.toggle('is-active', isFlat);
    reliefLbl.textContent = isFlat ? 'Timbulkan' : 'Ratakan';
    maket?.setFlat(isFlat);
    updateCaption();
  });

  // Studio 3D Controls
  compassBtn.addEventListener('click', () => maket?.resetView());
  container.querySelector('#cl-zoom-in').addEventListener('click', () => maket?.zoom(-3.2));
  container.querySelector('#cl-zoom-out').addEventListener('click', () => maket?.zoom(3.2));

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
    backdrop.setPaused(!vfxEnabled);
    maket?.setVfx(vfxEnabled);
  });

  container.querySelector('#cl-card-close').addEventListener('click', () => {
    maket?.clearSelection();
  });
  cardLink.addEventListener('click', () => navigate(cardTargetRoute));

  container.querySelector('#cl-open-map').addEventListener('click', () => {
    if (activeLens === 'facilities' && activeCategory !== 'ALL') {
      navigate(`/map?subType=${encodeURIComponent(activeCategory)}`);
    } else if (activeLens === 'access') {
      navigate('/map?focus=Z1');
    } else {
      navigate('/map');
    }
  });

  container.querySelector('#cl-scroll-overview').addEventListener('click', () => {
    container.querySelector('#overview-section')?.scrollIntoView({ behavior: 'smooth' });
  });

  container.querySelectorAll('[data-open-zone]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const code = btn.getAttribute('data-open-zone');
      navigate(`/map?focus=${encodeURIComponent(code)}`);
    });
  });
  container.querySelector('#cl-ed-open-map')?.addEventListener('click', () => navigate('/map'));

  return () => {
    disposed = true;
    backdrop.dispose();
    maket?.dispose();
  };
}
