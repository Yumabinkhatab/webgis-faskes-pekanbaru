import * as THREE from 'three';
import pekanbaruBase from '../data/pekanbaruBase.json';

export const CATEGORY_COLORS = {
  'Rumah Sakit': '#e05252',
  Apotek: '#10b981',
  Klinik: '#3b82f6',
  'Praktik Dokter': '#8b5cf6',
  'Instansi Kesehatan': '#f2a63b',
};

export const ACCESS_COLORS = {
  'Sangat mudah': '#15803d',
  Mudah: '#d97706',
  Sedang: '#ea580c',
  Sulit: '#dc2626',
};

// Geographic projection center for Kota Pekanbaru (matching 15 kecamatan bbox)
const ORIGIN_LON = 101.445;
const ORIGIN_LAT = 0.533;
const SCALE_X = 74.0;
const SCALE_Z = 74.0;

function lonLatToWorld(lon, lat) {
  const x = (lon - ORIGIN_LON) * SCALE_X;
  const z = -(lat - ORIGIN_LAT) * SCALE_Z;
  return [x, z];
}

function ringToShape(ring) {
  const shape = new THREE.Shape();
  ring.forEach(([lon, lat], idx) => {
    const [x, z] = lonLatToWorld(lon, lat);
    // Shape sits in XY; after rotateX(-PI/2), shapeY maps to -Z, so use -z
    if (idx === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  return shape;
}

function createPinTexture(colorHex, glyphType) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // Drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.38)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;

  // Teardrop pin silhouette
  ctx.beginPath();
  ctx.arc(64, 48, 34, Math.PI * 0.82, Math.PI * 2.18, false);
  ctx.quadraticCurveTo(86, 82, 64, 114);
  ctx.quadraticCurveTo(42, 82, 64 - 34 * Math.cos(Math.PI * 0.18), 48 + 34 * Math.sin(Math.PI * 0.18));
  ctx.closePath();
  ctx.fillStyle = colorHex;
  ctx.fill();
  ctx.restore();

  // Crisp white rim
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  // Inner symbol (medical cross for RS, pill/dot/plus for others)
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (glyphType === 'Rumah Sakit') {
    // Bold medical cross
    ctx.fillRect(58, 32, 12, 32);
    ctx.fillRect(48, 42, 32, 12);
  } else if (glyphType === 'Apotek') {
    // Capsule / mortar cross
    ctx.save();
    ctx.translate(64, 48);
    ctx.rotate(-Math.PI / 4);
    ctx.beginPath();
    ctx.roundRect(-16, -7, 32, 14, 7);
    ctx.fill();
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(0, 7);
    ctx.stroke();
    ctx.restore();
  } else if (glyphType === 'Klinik') {
    // Heartbeat / stethoscope ring + plus
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(44, 49);
    ctx.lineTo(54, 49);
    ctx.lineTo(59, 37);
    ctx.lineTo(67, 59);
    ctx.lineTo(72, 49);
    ctx.lineTo(84, 49);
    ctx.stroke();
  } else if (glyphType === 'Praktik Dokter') {
    // Circle + small cross
    ctx.beginPath();
    ctx.arc(64, 44, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 64, 13, Math.PI * 1.15, Math.PI * 1.85);
    ctx.lineWidth = 5;
    ctx.stroke();
  } else {
    // Shield / diamond for Instansi Kesehatan
    ctx.beginPath();
    ctx.moveTo(64, 32);
    ctx.lineTo(78, 42);
    ctx.lineTo(74, 60);
    ctx.lineTo(64, 66);
    ctx.lineTo(54, 60);
    ctx.lineTo(50, 42);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createStarBeaconTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // Outer warm glow
  const g = ctx.createRadialGradient(64, 64, 12, 64, 64, 60);
  g.addColorStop(0, 'rgba(242, 166, 59, 0.95)');
  g.addColorStop(0.55, 'rgba(242, 166, 59, 0.35)');
  g.addColorStop(1, 'rgba(242, 166, 59, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Star shape
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 34 : 15;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const x = 64 + Math.cos(a) * r;
    const y = 64 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#f2a63b';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Interactive 3D architectural diorama of Kota Pekanbaru (15 kecamatan + Sungai Siak + Z1-Z5 + J1-J5 + 30 Faskes).
 */
export function createPekanbaruMaket3D(canvas, data, callbacks = {}) {
  const { zones = [], facilities = [], routes = [], analysis = [] } = data;
  const { onSelect, onCompassChange, onHoverChange } = callbacks;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();

  // Camera framing shifts the city cleanly to the right ~56% on desktop so left hero editorial column breathes
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);

  // Lighting: warm directional sun + cool emerald hemisphere fill
  const hemiLight = new THREE.HemisphereLight('#fffdf5', '#0e4c3f', 0.95);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight('#fff8eb', 1.38);
  dirLight.position.set(14, 24, 16);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 70;
  const dCam = 20;
  dirLight.shadow.camera.left = -dCam;
  dirLight.shadow.camera.right = dCam;
  dirLight.shadow.camera.top = dCam;
  dirLight.shadow.camera.bottom = -dCam;
  dirLight.shadow.bias = -0.0008;
  scene.add(dirLight);

  const rimLight = new THREE.DirectionalLight('#6ee7b7', 0.45);
  rimLight.position.set(-16, 10, -14);
  scene.add(rimLight);

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  // =========================================================================
  // 1. BASE LAYER: 15 REAL KECAMATAN OF KOTA PEKANBARU (Warm Parchment Slabs)
  // =========================================================================
  const baseSlabHeight = 0.24;
  const baseMat = new THREE.MeshStandardMaterial({
    color: '#d8ceb9',
    roughness: 0.86,
    metalness: 0.04,
  });
  const borderMat = new THREE.LineBasicMaterial({
    color: '#1b473c',
    transparent: true,
    opacity: 0.52,
  });

  const baseGroup = new THREE.Group();
  pekanbaruBase.districts.forEach((dist) => {
    if (!dist.ring || dist.ring.length < 4) return;
    const shape = ringToShape(dist.ring);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: baseSlabHeight,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.018,
      bevelSegments: 1,
    });
    geom.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geom, baseMat);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    baseGroup.add(mesh);

    // Subtle crisp top boundary line
    const pts = dist.ring.map(([lon, lat]) => {
      const [x, z] = lonLatToWorld(lon, lat);
      return new THREE.Vector3(x, baseSlabHeight + 0.032, z);
    });
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    baseGroup.add(new THREE.Line(lineGeo, borderMat));
  });
  worldGroup.add(baseGroup);

  // =========================================================================
  // 2. SUNGAI SIAK CHANNEL (Shimmering Deep-Teal Ribbon across Pekanbaru)
  // =========================================================================
  const riverGroup = new THREE.Group();
  const riverMat = new THREE.MeshStandardMaterial({
    color: '#0f6a63',
    emissive: '#0a4a45',
    emissiveIntensity: 0.35,
    roughness: 0.28,
    metalness: 0.22,
  });
  pekanbaruBase.riverSegments.forEach((seg) => {
    if (seg.length < 2) return;
    const curvePts = seg.map(([lon, lat]) => {
      const [x, z] = lonLatToWorld(lon, lat);
      return new THREE.Vector3(x, baseSlabHeight + 0.04, z);
    });
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const tubeGeo = new THREE.TubeGeometry(curve, Math.max(12, seg.length * 3), 0.068, 6, false);
    const tube = new THREE.Mesh(tubeGeo, riverMat);
    tube.scale.set(1, 0.35, 1);
    riverGroup.add(tube);
  });
  worldGroup.add(riverGroup);

  // =========================================================================
  // 3. SURVEYED CORRIDOR ZONES (Z1-Z5) — Animated Extruded 3D Blocks
  // =========================================================================
  const zoneEntries = [];
  const clickableMeshes = [];

  zones.forEach((feat) => {
    const props = feat.properties || {};
    const ring = feat.geometry?.coordinates?.[0];
    if (!ring || ring.length < 4) return;

    const shape = ringToShape(ring);
    // Unit-height geometry (depth = 1), animated cleanly via mesh.scale.y!
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: 1.0,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    geom.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1d725e'),
      roughness: 0.48,
      metalness: 0.08,
      emissive: new THREE.Color('#000000'),
      emissiveIntensity: 0.0,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.y = baseSlabHeight + 0.03;
    mesh.scale.y = 0.08;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    // Compute world centroid for camera focus & card anchor
    let sx = 0;
    let sz = 0;
    const n = ring.length - 1;
    for (let i = 0; i < n; i++) {
      const [x, z] = lonLatToWorld(ring[i][0], ring[i][1]);
      sx += x;
      sz += z;
    }
    const centroid = new THREE.Vector3(sx / n, baseSlabHeight + 0.5, sz / n);

    // Crisp glowing top perimeter outline
    const outlinePts = ring.map(([lon, lat]) => {
      const [x, z] = lonLatToWorld(lon, lat);
      return new THREE.Vector3(x, 0, z);
    });
    const outlineGeo = new THREE.BufferGeometry().setFromPoints(outlinePts);
    const outlineMat = new THREE.LineBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.65,
    });
    const outline = new THREE.Line(outlineGeo, outlineMat);
    outline.position.y = baseSlabHeight + 0.06;
    worldGroup.add(outline);

    const entry = {
      code: props.zoneCode || props.code || props.id,
      name: props.name,
      props,
      mesh,
      mat,
      outline,
      centroid,
      targetHeight: 0.6,
      currentHeight: 0.08,
      targetColor: new THREE.Color('#1d725e'),
    };
    mesh.userData = { kind: 'zone', entry };
    clickableMeshes.push(mesh);
    worldGroup.add(mesh);
    zoneEntries.push(entry);
  });

  // =========================================================================
  // 4. ROAD CORRIDORS (J1-J5) — Glowing 3D Raised Ribbons
  // =========================================================================
  const routesGroup = new THREE.Group();
  routes.forEach((feat) => {
    const coords = feat.geometry?.coordinates;
    if (!coords || coords.length < 2) return;
    const isIntra = feat.properties?.routeType === 'intra_zone';
    // Subsample dense points slightly for buttery smooth CatmullRom curves
    const step = Math.max(1, Math.floor(coords.length / 40));
    const pts = [];
    for (let i = 0; i < coords.length; i += step) {
      const [x, z] = lonLatToWorld(coords[i][0], coords[i][1]);
      pts.push(new THREE.Vector3(x, baseSlabHeight + 0.28, z));
    }
    const last = coords[coords.length - 1];
    const [lx, lz] = lonLatToWorld(last[0], last[1]);
    pts.push(new THREE.Vector3(lx, baseSlabHeight + 0.28, lz));

    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 64, isIntra ? 0.036 : 0.048, 6, false);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: isIntra ? '#fbbf24' : '#38bdf8',
      emissive: isIntra ? '#d97706' : '#0284c7',
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });
    routesGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
  });
  routesGroup.visible = false;
  worldGroup.add(routesGroup);

  // =========================================================================
  // 5. ANALYSIS OVERLAY IN 3D (3 km Hospital Coverage Rings + Priority Beacon)
  // =========================================================================
  const analysisGroup = new THREE.Group();
  const rippleRings = [];

  // Subtle 3 km coverage rings around each hospital in Access lens
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#34d399',
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringBorderMat = new THREE.MeshBasicMaterial({
    color: '#6ee7b7',
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  facilities
    .filter((f) => f.properties?.isHospital || f.properties?.facilitySubType === 'Rumah Sakit')
    .forEach((f) => {
      const [lon, lat] = f.geometry.coordinates;
      const [x, z] = lonLatToWorld(lon, lat);
      // 3 km ≈ 0.027 deg → world radius ≈ 0.027 * 74 ≈ 2.0 units
      const rWorld = 1.98;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(rWorld, 36), ringMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(x, baseSlabHeight + 0.1, z);
      analysisGroup.add(disc);

      const rim = new THREE.Mesh(new THREE.RingGeometry(rWorld - 0.04, rWorld, 36), ringBorderMat);
      rim.rotation.x = -Math.PI / 2;
      rim.position.set(x, baseSlabHeight + 0.11, z);
      analysisGroup.add(rim);
    });

  // Priority Recommendation Star Beacon on Z1 Rumbai (from analysis Layer 4 or fallback centroid)
  const prioFeat = analysis.find((a) => a.properties?.analysisType === 'weighted_priority');
  const prioCoord = prioFeat?.geometry?.coordinates || [101.429329, 0.569134];
  const [px, pz] = lonLatToWorld(prioCoord[0], prioCoord[1]);

  const starSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createStarBeaconTexture(),
      transparent: true,
      depthTest: false,
    })
  );
  starSprite.scale.set(1.15, 1.15, 1);
  starSprite.position.set(px, baseSlabHeight + 1.45, pz);
  starSprite.renderOrder = 20;
  analysisGroup.add(starSprite);

  // Pulsing crimson service-gap radar rings around Z1 Rumbai
  for (let i = 0; i < 2; i++) {
    const rGeo = new THREE.RingGeometry(0.28, 0.36, 40);
    const rMat = new THREE.MeshBasicMaterial({
      color: i === 0 ? '#f87171' : '#f2a63b',
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rMesh = new THREE.Mesh(rGeo, rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(px, baseSlabHeight + 0.25, pz);
    rMesh.userData = { phase: i * 0.5 };
    rippleRings.push(rMesh);
    analysisGroup.add(rMesh);
  }

  analysisGroup.visible = false;
  worldGroup.add(analysisGroup);

  // =========================================================================
  // 6. FLOATING 3D MEDICAL TEARDROP PINS (30 Facilities)
  // =========================================================================
  const pinTextures = {};
  Object.entries(CATEGORY_COLORS).forEach(([cat, hex]) => {
    pinTextures[cat] = createPinTexture(hex, cat);
  });

  const pinEntries = [];
  const clickableSprites = [];

  // Map zone code -> zone entry for elevation lookup
  const zoneByCode = new Map(zoneEntries.map((z) => [z.code, z]));

  facilities.forEach((feat, idx) => {
    const props = feat.properties || {};
    const [lon, lat] = feat.geometry?.coordinates || [ORIGIN_LON, ORIGIN_LAT];
    const [x, z] = lonLatToWorld(lon, lat);
    const subType = props.facilitySubType || 'Klinik';
    const tex = pinTextures[subType] || pinTextures.Klinik;

    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 1,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    const baseScale = subType === 'Rumah Sakit' ? 0.88 : 0.72;
    sprite.scale.set(baseScale, baseScale, 1);
    sprite.position.set(x, baseSlabHeight + 0.8, z);
    sprite.renderOrder = subType === 'Rumah Sakit' ? 12 : 8;

    const zCode = props.zoneCode || props.zoneId;
    const entry = {
      id: props.id || `fac-${idx}`,
      name: props.name,
      subType,
      zoneCode: zCode,
      props,
      sprite,
      mat,
      baseScale,
      x,
      z,
      bobPhase: idx * 0.43,
      visible: true,
    };
    sprite.userData = { kind: 'facility', entry };
    clickableSprites.push(sprite);
    worldGroup.add(sprite);
    pinEntries.push(entry);
  });

  // =========================================================================
  // 7. STATE & VISUAL TRANSITIONS (Lens, Category Filter, Flat/Relief)
  // =========================================================================
  let activeLens = 'facilities'; // 'facilities' | 'access'
  let activeCategory = 'ALL';
  let isFlat = false;
  let showRoutes = false;
  let vfxEnabled = true;
  let hoveredZone = null;
  let selectedTarget = null; // { kind, entry, worldPos }

  function recomputeTargets() {
    // Count matching facilities per zone
    const counts = new Map();
    zoneEntries.forEach((z) => counts.set(z.code, 0));

    pinEntries.forEach((p) => {
      const match = activeLens === 'access'
        ? (p.subType === 'Rumah Sakit')
        : (activeCategory === 'ALL' || p.subType === activeCategory);
      p.visible = match;
      p.sprite.visible = match;
      if (match && counts.has(p.zoneCode)) {
        counts.set(p.zoneCode, counts.get(p.zoneCode) + 1);
      }
    });

    const maxCount = Math.max(1, ...Array.from(counts.values()));

    zoneEntries.forEach((z) => {
      if (activeLens === 'access') {
        const score = Number(z.props.score || z.props.totalScore || 10);
        const cls = z.props.accessClass || 'Mudah';
        const colHex = ACCESS_COLORS[cls] || '#15803d';
        z.targetColor = new THREE.Color(colHex);
        // Make Z1 gap clearly visible (tall crimson warning block or lower height? Height proportional to score makes Z1 lowest valley, plus crimson color!)
        z.targetHeight = isFlat ? 0.07 : 0.24 + ((score - 4) / 12) * 1.25;
      } else {
        const cnt = counts.get(z.code) || 0;
        if (activeCategory === 'ALL') {
          // Emerald choropleth gradient matching facility density
          const t = cnt / maxCount;
          const cLow = new THREE.Color('#6fb29d');
          const cHigh = new THREE.Color('#136b55');
          z.targetColor = cLow.lerp(cHigh, t);
          z.targetHeight = isFlat ? 0.07 : 0.25 + t * 1.15;
        } else if (cnt > 0) {
          z.targetColor = new THREE.Color(CATEGORY_COLORS[activeCategory] || '#1d725e');
          const t = cnt / maxCount;
          z.targetHeight = isFlat ? 0.07 : 0.34 + t * 1.15;
        } else {
          // Muted warm slate-stone when category has 0 facilities in this zone
          z.targetColor = new THREE.Color('#b6b2a4');
          z.targetHeight = 0.06;
        }
      }
    });

    analysisGroup.visible = activeLens === 'access';
    routesGroup.visible = showRoutes || activeLens === 'access';
  }

  recomputeTargets();

  // =========================================================================
  // 8. SMOOTH ORBIT / TILT / PAN / ZOOM CAMERA CONTROLLER
  // =========================================================================
  function getDefaultView() {
    const mobile = window.innerWidth < 920;
    return {
      // Shift target left so the full Pekanbaru silhouette frames cleanly with right-dock breathing room
      target: new THREE.Vector3(mobile ? -0.4 : -5.2, 0.2, mobile ? 1.4 : -0.4),
      azimuth: -0.22,
      polar: 0.72, // ~41 deg tilted architectural view
      distance: mobile ? 30.0 : 25.8,
    };
  }

  const def = getDefaultView();
  const camState = {
    target: def.target.clone(),
    goalTarget: def.target.clone(),
    azimuth: def.azimuth,
    goalAzimuth: def.azimuth,
    polar: def.polar,
    goalPolar: def.polar,
    distance: def.distance,
    goalDistance: def.distance,
  };

  let panMode = false;
  let pointerDown = false;
  let pointerMoved = false;
  let activeButton = 0;
  let lastX = 0;
  let lastY = 0;

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function updateCamera(instant = false) {
    const k = instant ? 1 : 0.1;
    camState.target.lerp(camState.goalTarget, k);
    camState.azimuth += (camState.goalAzimuth - camState.azimuth) * k;
    camState.polar += (camState.goalPolar - camState.polar) * k;
    camState.distance += (camState.goalDistance - camState.distance) * k;

    const sinP = Math.sin(camState.polar);
    const cosP = Math.cos(camState.polar);
    camera.position.set(
      camState.target.x + camState.distance * sinP * Math.sin(camState.azimuth),
      camState.target.y + camState.distance * cosP,
      camState.target.z + camState.distance * sinP * Math.cos(camState.azimuth)
    );
    camera.lookAt(camState.target);

    if (onCompassChange) {
      const deg = -(camState.azimuth * 180) / Math.PI;
      onCompassChange(deg);
    }
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  updateCamera(true);

  function getHit(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);

    const visibleSprites = clickableSprites.filter((s) => s.visible);
    const spriteHits = raycaster.intersectObjects(visibleSprites, false);
    if (spriteHits.length) return spriteHits[0].object.userData;

    const zoneHits = raycaster.intersectObjects(clickableMeshes, false);
    if (zoneHits.length) return zoneHits[0].object.userData;
    return null;
  }

  function onPointerDown(e) {
    pointerDown = true;
    pointerMoved = false;
    activeButton = e.button;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e) {
    if (!pointerDown) {
      const hit = getHit(e.clientX, e.clientY);
      const nextHover = hit?.kind === 'zone' ? hit.entry : null;
      if (nextHover !== hoveredZone) {
        hoveredZone = nextHover;
        onHoverChange?.(hoveredZone);
      }
      canvas.style.cursor = hit ? 'pointer' : (panMode ? 'grab' : 'default');
      return;
    }

    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    if (Math.abs(dx) + Math.abs(dy) > 3) pointerMoved = true;
    lastX = e.clientX;
    lastY = e.clientY;

    const doPan = panMode || activeButton === 2 || e.shiftKey;
    if (doPan) {
      const panSpeed = camState.distance * 0.0014;
      const right = new THREE.Vector3();
      const forward = new THREE.Vector3();
      camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      right.crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
      camState.goalTarget.addScaledVector(right, -dx * panSpeed);
      camState.goalTarget.addScaledVector(forward, dy * panSpeed);
      camState.goalTarget.x = THREE.MathUtils.clamp(camState.goalTarget.x, -14, 10);
      camState.goalTarget.z = THREE.MathUtils.clamp(camState.goalTarget.z, -10, 10);
    } else {
      camState.goalAzimuth -= dx * 0.0065;
      camState.goalPolar = THREE.MathUtils.clamp(camState.goalPolar - dy * 0.0055, 0.28, 1.24);
    }
  }

  function onPointerUp(e) {
    if (!pointerDown) return;
    pointerDown = false;
    canvas.releasePointerCapture?.(e.pointerId);
    if (!pointerMoved && activeButton === 0) {
      const hit = getHit(e.clientX, e.clientY);
      if (hit) {
        focusSelection(hit);
      } else {
        selectedTarget = null;
        onSelect?.(null);
      }
    }
  }

  function onWheel(e) {
    // Allow normal page scroll unless user holds Ctrl OR cursor is over the right maket side and explicitly zooming
    // Better UX: zoom smoothly only when Ctrl/Meta is held OR keep zoom via +/- buttons so scrolling down to editorial cards never gets trapped!
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    camState.goalDistance = THREE.MathUtils.clamp(
      camState.goalDistance + e.deltaY * 0.018,
      10.5,
      36.0
    );
  }

  function onContextMenu(e) {
    e.preventDefault();
  }

  function focusSelection(hit) {
    const mobile = window.innerWidth < 920;
    const offsetX = mobile ? 0 : -2.6;
    if (hit.kind === 'zone') {
      const pos = hit.entry.centroid.clone();
      selectedTarget = {
        kind: 'zone',
        entry: hit.entry,
        anchor: new THREE.Vector3(pos.x, baseSlabHeight + hit.entry.targetHeight + 0.45, pos.z),
      };
      camState.goalTarget.set(pos.x + offsetX, 0.35, pos.z);
      camState.goalDistance = 14.5;
      camState.goalPolar = 0.68;
      onSelect?.({ kind: 'zone', data: hit.entry.props });
    } else if (hit.kind === 'facility') {
      const zEntry = zoneByCode.get(hit.entry.zoneCode);
      const topY = baseSlabHeight + (zEntry ? zEntry.targetHeight : 0.4) + 0.75;
      selectedTarget = {
        kind: 'facility',
        entry: hit.entry,
        anchor: new THREE.Vector3(hit.entry.x, topY, hit.entry.z),
      };
      camState.goalTarget.set(hit.entry.x + offsetX, 0.35, hit.entry.z);
      camState.goalDistance = 13.0;
      camState.goalPolar = 0.64;
      onSelect?.({ kind: 'facility', data: hit.entry.props });
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('resize', resize);

  // =========================================================================
  // 9. ANIMATION LOOP (Smooth Extrusions, Pin Floating, Pulsing Gap Ripples)
  // =========================================================================
  let rafId = 0;
  let disposed = false;
  const startMs = performance.now();
  const projVec = new THREE.Vector3();

  function animate() {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    const t = (performance.now() - startMs) * 0.001;

    // Smooth zone extrusion & color morph
    zoneEntries.forEach((z) => {
      const isHov = hoveredZone === z;
      const isSel = selectedTarget?.kind === 'zone' && selectedTarget.entry === z;
      const boost = isSel ? 0.24 : (isHov ? 0.14 : 0);
      const targetH = Math.max(0.04, z.targetHeight + boost);
      z.currentHeight += (targetH - z.currentHeight) * 0.12;
      z.mesh.scale.y = z.currentHeight;
      z.outline.position.y = baseSlabHeight + 0.04 + z.currentHeight;
      z.mat.color.lerp(z.targetColor, 0.1);

      const targetEmissive = isSel ? 0.22 : (isHov ? 0.12 : (activeLens === 'access' && z.code === 'Z1' && vfxEnabled ? 0.1 + 0.08 * Math.sin(t * 3.2) : 0));
      z.mat.emissive.copy(z.mat.color);
      z.mat.emissiveIntensity += (targetEmissive - z.mat.emissiveIntensity) * 0.12;
    });

    // Floating pins follow zone extrusion height + subtle gentle float
    pinEntries.forEach((p) => {
      if (!p.visible) return;
      const zEntry = zoneByCode.get(p.zoneCode);
      const zoneTop = baseSlabHeight + 0.04 + (zEntry ? zEntry.currentHeight : 0.1);
      const bob = vfxEnabled ? Math.sin(t * 2.1 + p.bobPhase) * 0.065 : 0;
      p.sprite.position.y = zoneTop + 0.48 + bob;
    });

    // Access lens pulsing star beacon & crimson service-gap radar ripples
    if (analysisGroup.visible) {
      const z1 = zoneByCode.get('Z1');
      const z1Top = baseSlabHeight + (z1 ? z1.currentHeight : 0.35);
      starSprite.position.y = z1Top + 1.05 + (vfxEnabled ? Math.sin(t * 2.8) * 0.12 : 0);
      const sc = 1.12 + (vfxEnabled ? Math.sin(t * 3.4) * 0.12 : 0);
      starSprite.scale.set(sc, sc, 1);

      rippleRings.forEach((rm) => {
        const cyc = vfxEnabled ? ((t * 0.45 + rm.userData.phase) % 1) : 0.45;
        const s = 0.8 + cyc * 4.4;
        rm.scale.set(s, s, 1);
        rm.position.y = z1Top + 0.08;
        rm.material.opacity = (1 - cyc) * 0.72;
      });
    }

    // Subtle idle breathing drift on azimuth when user is not interacting
    if (vfxEnabled && !pointerDown && !selectedTarget) {
      camState.goalAzimuth += Math.sin(t * 0.25) * 0.00018;
    }

    updateCamera(false);
    renderer.render(scene, camera);

    // Project selected anchor to 2D viewport coordinates for floating card
    if (selectedTarget && callbacks.onAnchorUpdate) {
      projVec.copy(selectedTarget.anchor).project(camera);
      const rect = canvas.getBoundingClientRect();
      const sx = (projVec.x * 0.5 + 0.5) * rect.width;
      const sy = (-projVec.y * 0.5 + 0.5) * rect.height;
      callbacks.onAnchorUpdate(sx, sy, projVec.z < 1);
    }
  }

  animate();

  // =========================================================================
  // 10. PUBLIC API FOR HERO CONTROLS
  // =========================================================================
  return {
    setLens(lens) {
      activeLens = lens;
      recomputeTargets();
    },
    setCategory(cat) {
      activeCategory = cat;
      recomputeTargets();
    },
    setFlat(flat) {
      isFlat = Boolean(flat);
      recomputeTargets();
    },
    setShowRoutes(flag) {
      showRoutes = Boolean(flag);
      recomputeTargets();
    },
    setPanMode(flag) {
      panMode = Boolean(flag);
      canvas.style.cursor = panMode ? 'grab' : 'default';
    },
    setVfx(flag) {
      vfxEnabled = Boolean(flag);
    },
    zoom(delta) {
      camState.goalDistance = THREE.MathUtils.clamp(camState.goalDistance + delta, 10.5, 36.0);
    },
    resetView() {
      const d = getDefaultView();
      camState.goalTarget.copy(d.target);
      camState.goalAzimuth = d.azimuth;
      camState.goalPolar = d.polar;
      camState.goalDistance = d.distance;
      selectedTarget = null;
      onSelect?.(null);
    },
    focusZoneCode(code) {
      const z = zoneByCode.get(code);
      if (z) focusSelection({ kind: 'zone', entry: z });
    },
    clearSelection() {
      selectedTarget = null;
      onSelect?.(null);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('resize', resize);
      renderer.dispose();
    },
  };
}
