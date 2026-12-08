import * as THREE from 'three';
import pekanbaruBase from '../data/pekanbaruBase.json';

export const CATEGORY_COLORS = {
  'Rumah Sakit': '#dc2626',
  Apotek: '#0d9488',
  Klinik: '#0b5ed7',
  'Praktik Dokter': '#6366f1',
  'Instansi Kesehatan': '#d97706',
};

export const ACCESS_COLORS = {
  'Sangat mudah': '#0d9488',
  Mudah: '#0284c7',
  Sedang: '#d97706',
  Sulit: '#dc2626',
};

// Geographic projection center for Kota Pekanbaru (15 kecamatan bbox)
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

  // Crisp studio drop shadow for light clinical theme
  ctx.save();
  ctx.shadowColor = 'rgba(15, 39, 71, 0.28)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 5;

  // Rounded medical badge pin (distinct geometric silhouette: squircle + crisp pointer tip)
  ctx.beginPath();
  ctx.roundRect(30, 14, 68, 66, 20);
  ctx.moveTo(52, 78);
  ctx.lineTo(64, 108);
  ctx.lineTo(76, 78);
  ctx.closePath();
  ctx.fillStyle = colorHex;
  ctx.fill();
  ctx.restore();

  // Crisp white ring frame
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(30, 14, 68, 66, 20);
  ctx.stroke();

  // Inner medical glyph
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (glyphType === 'Rumah Sakit') {
    ctx.fillRect(58, 30, 12, 34);
    ctx.fillRect(47, 41, 34, 12);
  } else if (glyphType === 'Apotek') {
    ctx.save();
    ctx.translate(64, 47);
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
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(43, 48);
    ctx.lineTo(53, 48);
    ctx.lineTo(58, 35);
    ctx.lineTo(67, 59);
    ctx.lineTo(72, 48);
    ctx.lineTo(85, 48);
    ctx.stroke();
  } else if (glyphType === 'Praktik Dokter') {
    ctx.beginPath();
    ctx.arc(64, 41, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 63, 13, Math.PI * 1.15, Math.PI * 1.85);
    ctx.lineWidth = 5;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(64, 30);
    ctx.lineTo(78, 40);
    ctx.lineTo(74, 58);
    ctx.lineTo(64, 65);
    ctx.lineTo(54, 58);
    ctx.lineTo(50, 40);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createPriorityBeaconTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // Soft surgical crimson/blue halo
  const g = ctx.createRadialGradient(64, 64, 14, 64, 64, 60);
  g.addColorStop(0, 'rgba(220, 38, 38, 0.42)');
  g.addColorStop(0.6, 'rgba(220, 38, 38, 0.14)');
  g.addColorStop(1, 'rgba(220, 38, 38, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Crisp white circular medical beacon with red cross + cobalt ring
  ctx.beginPath();
  ctx.arc(64, 64, 32, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#dc2626';
  ctx.stroke();

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(58, 46, 12, 36);
  ctx.fillRect(46, 58, 36, 12);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Porcelain-White & Frost-Blue Ceramic 3D Architectural Diorama of Kota Pekanbaru
 * (15 kecamatan + crystal-blue Sungai Siak + Z1-Z5 clinical blocks + J1-J5 routes + 30 medical pins).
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
  renderer.toneMappingExposure = 1.04;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);

  // Bright Clinical Studio Lighting (soft cool-white overhead + crisp cobalt-tinted ambient shadow)
  const hemiLight = new THREE.HemisphereLight('#ffffff', '#b8cde0', 1.15);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight('#ffffff', 1.25);
  dirLight.position.set(14, 26, 16);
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

  const rimLight = new THREE.DirectionalLight('#bae6fd', 0.55);
  rimLight.position.set(-16, 12, -14);
  scene.add(rimLight);

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  // Subtle shadow-catcher plane beneath porcelain slab for realistic floating architectural lift
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 46),
    new THREE.ShadowMaterial({ color: '#1e3a5f', opacity: 0.14 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -0.02;
  shadowPlane.receiveShadow = true;
  worldGroup.add(shadowPlane);

  // =========================================================================
  // 1. BASE LAYER: 15 KECAMATAN IN PORCELAIN WHITE / FROST-BLUE CERAMIC
  // =========================================================================
  const baseSlabHeight = 0.28;
  const baseMat = new THREE.MeshStandardMaterial({
    color: '#edf3f9',
    roughness: 0.58,
    metalness: 0.04,
  });
  const borderMat = new THREE.LineBasicMaterial({
    color: '#8aa4c0',
    transparent: true,
    opacity: 0.72,
  });

  const baseGroup = new THREE.Group();
  pekanbaruBase.districts.forEach((dist) => {
    if (!dist.ring || dist.ring.length < 4) return;
    const shape = ringToShape(dist.ring);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: baseSlabHeight,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    geom.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geom, baseMat);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    baseGroup.add(mesh);

    const pts = dist.ring.map(([lon, lat]) => {
      const [x, z] = lonLatToWorld(lon, lat);
      return new THREE.Vector3(x, baseSlabHeight + 0.036, z);
    });
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    baseGroup.add(new THREE.Line(lineGeo, borderMat));
  });
  worldGroup.add(baseGroup);

  // =========================================================================
  // 2. SUNGAI SIAK CHANNEL (Translucent Crystal Sky-Blue Water Ribbon)
  // =========================================================================
  const riverGroup = new THREE.Group();
  const riverMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 0.22,
    roughness: 0.22,
    metalness: 0.16,
  });
  pekanbaruBase.riverSegments.forEach((seg) => {
    if (seg.length < 2) return;
    const curvePts = seg.map(([lon, lat]) => {
      const [x, z] = lonLatToWorld(lon, lat);
      return new THREE.Vector3(x, baseSlabHeight + 0.045, z);
    });
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const tubeGeo = new THREE.TubeGeometry(curve, Math.max(12, seg.length * 3), 0.072, 6, false);
    const tube = new THREE.Mesh(tubeGeo, riverMat);
    tube.scale.set(1, 0.35, 1);
    riverGroup.add(tube);
  });
  worldGroup.add(riverGroup);

  // =========================================================================
  // 3. SURVEYED CORRIDOR ZONES (Z1-Z5) — Animated Clinical Extruded Blocks
  // =========================================================================
  const zoneEntries = [];
  const clickableMeshes = [];

  zones.forEach((feat) => {
    const props = feat.properties || {};
    const ring = feat.geometry?.coordinates?.[0];
    if (!ring || ring.length < 4) return;

    const shape = ringToShape(ring);
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: 1.0,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    geom.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0284c7'),
      roughness: 0.36,
      metalness: 0.06,
      emissive: new THREE.Color('#000000'),
      emissiveIntensity: 0.0,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.y = baseSlabHeight + 0.032;
    mesh.scale.y = 0.08;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    let sx = 0;
    let sz = 0;
    const n = ring.length - 1;
    for (let i = 0; i < n; i++) {
      const [x, z] = lonLatToWorld(ring[i][0], ring[i][1]);
      sx += x;
      sz += z;
    }
    const centroid = new THREE.Vector3(sx / n, baseSlabHeight + 0.5, sz / n);

    const outlinePts = ring.map(([lon, lat]) => {
      const [x, z] = lonLatToWorld(lon, lat);
      return new THREE.Vector3(x, 0, z);
    });
    const outlineGeo = new THREE.BufferGeometry().setFromPoints(outlinePts);
    const outlineMat = new THREE.LineBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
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
      targetColor: new THREE.Color('#0284c7'),
    };
    mesh.userData = { kind: 'zone', entry };
    clickableMeshes.push(mesh);
    worldGroup.add(mesh);
    zoneEntries.push(entry);
  });

  // =========================================================================
  // 4. ROAD CORRIDORS (J1-J5) — Surgical Cobalt & Teal 3D Ribbons
  // =========================================================================
  const routesGroup = new THREE.Group();
  routes.forEach((feat) => {
    const coords = feat.geometry?.coordinates;
    if (!coords || coords.length < 2) return;
    const isIntra = feat.properties?.routeType === 'intra_zone';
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
    const tubeGeo = new THREE.TubeGeometry(curve, 64, isIntra ? 0.038 : 0.052, 6, false);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: isIntra ? '#d97706' : '#0b5ed7',
      emissive: isIntra ? '#b45309' : '#0369a1',
      emissiveIntensity: 0.35,
      roughness: 0.28,
    });
    routesGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
  });
  routesGroup.visible = false;
  worldGroup.add(routesGroup);

  // =========================================================================
  // 5. CLINICAL ANALYSIS OVERLAY (3 km Teal Coverage Rings + Medical Beacon)
  // =========================================================================
  const analysisGroup = new THREE.Group();
  const rippleRings = [];

  const ringMat = new THREE.MeshBasicMaterial({
    color: '#0d9488',
    transparent: true,
    opacity: 0.13,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringBorderMat = new THREE.MeshBasicMaterial({
    color: '#0d9488',
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  facilities
    .filter((f) => f.properties?.isHospital || f.properties?.facilitySubType === 'Rumah Sakit')
    .forEach((f) => {
      const [lon, lat] = f.geometry.coordinates;
      const [x, z] = lonLatToWorld(lon, lat);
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

  // Priority New Hospital Medical Cross Beacon on Z1 Rumbai
  const prioFeat = analysis.find((a) => a.properties?.analysisType === 'weighted_priority');
  const prioCoord = prioFeat?.geometry?.coordinates || [101.429329, 0.569134];
  const [px, pz] = lonLatToWorld(prioCoord[0], prioCoord[1]);

  const beaconSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createPriorityBeaconTexture(),
      transparent: true,
      depthTest: false,
    })
  );
  beaconSprite.scale.set(1.15, 1.15, 1);
  beaconSprite.position.set(px, baseSlabHeight + 1.45, pz);
  beaconSprite.renderOrder = 20;
  analysisGroup.add(beaconSprite);

  // Pulsing ECG/Alert crimson rings around Z1 Rumbai
  for (let i = 0; i < 2; i++) {
    const rGeo = new THREE.RingGeometry(0.28, 0.36, 40);
    const rMat = new THREE.MeshBasicMaterial({
      color: i === 0 ? '#dc2626' : '#0b5ed7',
      transparent: true,
      opacity: 0.65,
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
  // 6. FLOATING 3D MEDICAL BADGE PINS (30 Facilities)
  // =========================================================================
  const pinTextures = {};
  Object.entries(CATEGORY_COLORS).forEach(([cat, hex]) => {
    pinTextures[cat] = createPinTexture(hex, cat);
  });

  const pinEntries = [];
  const clickableSprites = [];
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
    const baseScale = subType === 'Rumah Sakit' ? 0.9 : 0.74;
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
  // 7. STATE & VISUAL TRANSITIONS
  // =========================================================================
  let activeLens = 'facilities';
  let activeCategory = 'ALL';
  let isFlat = false;
  let showRoutes = false;
  let vfxEnabled = true;
  let hoveredZone = null;
  let selectedTarget = null;

  function recomputeTargets() {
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
        z.targetColor = new THREE.Color(ACCESS_COLORS[cls] || '#0284c7');
        z.targetHeight = isFlat ? 0.07 : 0.24 + ((score - 4) / 12) * 1.25;
      } else {
        const cnt = counts.get(z.code) || 0;
        if (activeCategory === 'ALL') {
          // Surgical Cobalt-Teal clinical choropleth ramp
          const t = cnt / maxCount;
          const cLow = new THREE.Color('#7dd3fc');
          const cHigh = new THREE.Color('#0b5ed7');
          z.targetColor = cLow.lerp(cHigh, t);
          z.targetHeight = isFlat ? 0.07 : 0.26 + t * 1.15;
        } else if (cnt > 0) {
          z.targetColor = new THREE.Color(CATEGORY_COLORS[activeCategory] || '#0b5ed7');
          const t = cnt / maxCount;
          z.targetHeight = isFlat ? 0.07 : 0.34 + t * 1.15;
        } else {
          // Soft clinical slate-frost when 0 matching facilities in zone
          z.targetColor = new THREE.Color('#cbd8e6');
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
      // Balanced framing for Top-Left editorial + Bottom Floating Dock layout
      target: new THREE.Vector3(mobile ? -0.3 : -4.4, 0.2, mobile ? 1.0 : 0.55),
      azimuth: -0.24,
      polar: 0.71,
      distance: mobile ? 30.5 : 26.2,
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
    const offsetX = mobile ? 0 : -2.2;
    if (hit.kind === 'zone') {
      const pos = hit.entry.centroid.clone();
      selectedTarget = {
        kind: 'zone',
        entry: hit.entry,
        anchor: new THREE.Vector3(pos.x, baseSlabHeight + hit.entry.targetHeight + 0.45, pos.z),
      };
      camState.goalTarget.set(pos.x + offsetX, 0.35, pos.z + 0.35);
      camState.goalDistance = 15.2;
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
      camState.goalTarget.set(hit.entry.x + offsetX, 0.35, hit.entry.z + 0.35);
      camState.goalDistance = 13.5;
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
  // 9. ANIMATION LOOP
  // =========================================================================
  let rafId = 0;
  let disposed = false;
  const startMs = performance.now();
  const projVec = new THREE.Vector3();

  function animate() {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    const t = (performance.now() - startMs) * 0.001;

    zoneEntries.forEach((z) => {
      const isHov = hoveredZone === z;
      const isSel = selectedTarget?.kind === 'zone' && selectedTarget.entry === z;
      const boost = isSel ? 0.24 : (isHov ? 0.14 : 0);
      const targetH = Math.max(0.04, z.targetHeight + boost);
      z.currentHeight += (targetH - z.currentHeight) * 0.12;
      z.mesh.scale.y = z.currentHeight;
      z.outline.position.y = baseSlabHeight + 0.04 + z.currentHeight;
      z.mat.color.lerp(z.targetColor, 0.1);

      const targetEmissive = isSel ? 0.18 : (isHov ? 0.1 : (activeLens === 'access' && z.code === 'Z1' && vfxEnabled ? 0.08 + 0.07 * Math.sin(t * 3.2) : 0));
      z.mat.emissive.copy(z.mat.color);
      z.mat.emissiveIntensity += (targetEmissive - z.mat.emissiveIntensity) * 0.12;
    });

    pinEntries.forEach((p) => {
      if (!p.visible) return;
      const zEntry = zoneByCode.get(p.zoneCode);
      const zoneTop = baseSlabHeight + 0.04 + (zEntry ? zEntry.currentHeight : 0.1);
      const bob = vfxEnabled ? Math.sin(t * 2.1 + p.bobPhase) * 0.065 : 0;
      p.sprite.position.y = zoneTop + 0.5 + bob;
    });

    if (analysisGroup.visible) {
      const z1 = zoneByCode.get('Z1');
      const z1Top = baseSlabHeight + (z1 ? z1.currentHeight : 0.35);
      beaconSprite.position.y = z1Top + 1.05 + (vfxEnabled ? Math.sin(t * 2.8) * 0.11 : 0);
      const sc = 1.12 + (vfxEnabled ? Math.sin(t * 3.2) * 0.1 : 0);
      beaconSprite.scale.set(sc, sc, 1);

      rippleRings.forEach((rm) => {
        const cyc = vfxEnabled ? ((t * 0.45 + rm.userData.phase) % 1) : 0.45;
        const s = 0.8 + cyc * 4.4;
        rm.scale.set(s, s, 1);
        rm.position.y = z1Top + 0.08;
        rm.material.opacity = (1 - cyc) * 0.65;
      });
    }

    if (vfxEnabled && !pointerDown && !selectedTarget) {
      camState.goalAzimuth += Math.sin(t * 0.25) * 0.00016;
    }

    updateCamera(false);
    renderer.render(scene, camera);

    if (selectedTarget && callbacks.onAnchorUpdate) {
      projVec.copy(selectedTarget.anchor).project(camera);
      const rect = canvas.getBoundingClientRect();
      const sx = (projVec.x * 0.5 + 0.5) * rect.width;
      const sy = (-projVec.y * 0.5 + 0.5) * rect.height;
      callbacks.onAnchorUpdate(sx, sy, projVec.z < 1);
    }
  }

  animate();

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
