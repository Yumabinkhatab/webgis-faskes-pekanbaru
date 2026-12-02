import express from 'express';
import {
  area,
  buffer,
  cleanCoords,
  featureCollection,
  intersect,
  point,
  rewind,
  union,
} from '@turf/turf';
import { getDb } from '../db.js';
import {
  computeZoneAnalytics,
  haversineKm,
  round2,
  scoreZoneMetrics,
  toFeatureCollection,
  toGeoJsonFeature,
} from '../spatial.js';

const router = express.Router();

function parseCsvParam(val) {
  if (!val) return [];
  return String(val)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

router.get('/health', async (_req, res, next) => {
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    const [zones, routes, facilities, analysis_results] = await Promise.all([
      db.collection('zones').countDocuments(),
      db.collection('routes').countDocuments(),
      db.collection('facilities').countDocuments(),
      db.collection('analysis_results').countDocuments(),
    ]);
    res.json({
      ok: true,
      database: db.databaseName,
      collections: { zones, routes, facilities, analysis_results },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/summary', async (_req, res, next) => {
  try {
    const db = await getDb();
    const [{ zoneResults, routes }, facilities, analysisDocs] = await Promise.all([
      computeZoneAnalytics(db),
      db.collection('facilities').find({}).toArray(),
      db.collection('analysis_results').find({}).sort({ 'properties.surveyId': 1 }).toArray(),
    ]);

    const subTypeCounts = {};
    let hospitalCount = 0;
    for (const f of facilities) {
      const sub = f.properties?.facilitySubType || 'Lainnya';
      subTypeCounts[sub] = (subTypeCounts[sub] || 0) + 1;
      if (f.properties?.isHospital) hospitalCount++;
    }

    const classCounts = {};
    for (const z of zoneResults) {
      classCounts[z.accessClass] = (classCounts[z.accessClass] || 0) + 1;
    }

    const analysisTypeCounts = {};
    for (const a of analysisDocs) {
      const t = a.properties?.analysisType || 'other';
      analysisTypeCounts[t] = (analysisTypeCounts[t] || 0) + 1;
    }

    res.json({
      project: {
        title: 'WebGIS Aksesibilitas Fasilitas Kesehatan Kota Pekanbaru',
        studyArea: 'Kota Pekanbaru, Riau (5 Zona Layanan)',
        engine: 'OpenLayers + Express + MongoDB Atlas (2dsphere)',
      },
      totals: {
        zones: zoneResults.length,
        routes: routes.length,
        interZoneRoutes: routes.filter((r) => r.properties?.isInterZone).length,
        intraZoneRoutes: routes.filter((r) => !r.properties?.isInterZone).length,
        facilities: facilities.length,
        hospitals: hospitalCount,
        nonHospitals: facilities.length - hospitalCount,
        analysisFeatures: analysisDocs.length,
      },
      subTypeCounts,
      classCounts,
      analysisTypeCounts,
      zones: zoneResults.map(({ doc, ...rest }) => rest),
      routes: routes.map((r) => r.properties),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/zones', async (req, res, next) => {
  try {
    const db = await getDb();
    const { zoneResults } = await computeZoneAnalytics(db);

    const zoneCodes = parseCsvParam(req.query.zoneCode);
    const accessClasses = parseCsvParam(req.query.accessClass);

    const filtered = zoneResults.filter((z) => {
      if (zoneCodes.length && !zoneCodes.includes(z.zoneCode)) return false;
      if (accessClasses.length && !accessClasses.includes(z.accessClass)) return false;
      return true;
    });

    const features = filtered.map((z) =>
      toGeoJsonFeature(z.doc, {
        facilityCountLive: z.facilityCount,
        hospitalCountLive: z.hospitalCount,
        nearestHospitalKm: z.nearestHospitalKm,
        nearestHospitalName: z.nearestHospitalName,
        minInterZoneRouteKm: z.minInterZoneRouteKm,
        shortestRouteCode: z.shortestRouteCode,
        criteria: z.criteria,
        score: z.totalScore,
        accessClass: z.accessClass,
        analysisCenter: z.analysisCenter,
      })
    );

    res.json(toFeatureCollection('zones', features));
  } catch (err) {
    next(err);
  }
});

router.get('/routes', async (req, res, next) => {
  try {
    const db = await getDb();
    const filter = {};

    const routeTypes = parseCsvParam(req.query.routeType);
    const zoneCodes = parseCsvParam(req.query.zoneCode);
    if (routeTypes.length) {
      filter['properties.routeType'] = { $in: routeTypes };
    }
    if (req.query.isInterZone === 'true') {
      filter['properties.isInterZone'] = true;
    } else if (req.query.isInterZone === 'false') {
      filter['properties.isInterZone'] = false;
    }
    if (zoneCodes.length) {
      filter['properties.connectedZones'] = { $in: zoneCodes };
    }

    const docs = await db.collection('routes').find(filter).sort({ 'properties.surveyId': 1 }).toArray();
    res.json(toFeatureCollection('routes', docs.map((d) => toGeoJsonFeature(d))));
  } catch (err) {
    next(err);
  }
});

router.get('/facilities', async (req, res, next) => {
  try {
    const db = await getDb();
    const filter = {};

    const zoneCodes = parseCsvParam(req.query.zoneCode);
    const subTypes = parseCsvParam(req.query.facilitySubType);
    const facilityTypes = parseCsvParam(req.query.facilityType);

    if (zoneCodes.length) {
      filter['properties.zoneCode'] = { $in: zoneCodes };
    }
    if (subTypes.length) {
      filter['properties.facilitySubType'] = { $in: subTypes };
    }
    if (facilityTypes.length) {
      filter['properties.facilityType'] = { $in: facilityTypes };
    }
    if (req.query.isHospital === 'true') {
      filter['properties.isHospital'] = true;
    } else if (req.query.isHospital === 'false') {
      filter['properties.isHospital'] = false;
    }
    if (req.query.q && String(req.query.q).trim()) {
      const escaped = String(req.query.q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter['properties.name'] = { $regex: escaped, $options: 'i' };
    }

    const docs = await db.collection('facilities').find(filter).sort({ 'properties.surveyId': 1 }).toArray();
    res.json(toFeatureCollection('facilities', docs.map((d) => toGeoJsonFeature(d))));
  } catch (err) {
    next(err);
  }
});

router.get('/analysis/layer', async (req, res, next) => {
  try {
    const db = await getDb();
    const filter = {};

    const analysisTypes = parseCsvParam(req.query.analysisType);
    const zoneCodes = parseCsvParam(req.query.zoneCode);

    if (analysisTypes.length) {
      filter['properties.analysisType'] = { $in: analysisTypes };
    }
    if (zoneCodes.length) {
      filter.$or = [
        { 'properties.zoneCode': { $in: zoneCodes } },
        { 'properties.intersectingZones': { $in: zoneCodes } },
      ];
    }

    const docs = await db
      .collection('analysis_results')
      .find(filter)
      .sort({ 'properties.surveyId': 1 })
      .toArray();

    res.json(toFeatureCollection('analysis_results', docs.map((d) => toGeoJsonFeature(d))));
  } catch (err) {
    next(err);
  }
});

router.get('/analysis/scoring', async (_req, res, next) => {
  try {
    const db = await getDb();
    const [{ zoneResults }, analysisDocs] = await Promise.all([
      computeZoneAnalytics(db),
      db.collection('analysis_results').find({}).sort({ 'properties.surveyId': 1 }).toArray(),
    ]);

    const priorityZones = zoneResults.filter((z) => z.hospitalCount === 0 || z.totalScore <= 10);
    const bufferRings = analysisDocs
      .filter((d) => d.properties?.analysisType === 'buffer_rs')
      .map((d) => d.properties)
      .sort((a, b) => a.radiusKm - b.radiusKm);
    const overlayGaps = analysisDocs
      .filter((d) => d.properties?.analysisType === 'overlay_gap')
      .map((d) => d.properties);
    const nearestLinks = analysisDocs
      .filter((d) => d.properties?.analysisType === 'nearest_hospital_link')
      .map((d) => d.properties);
    const recommendations = analysisDocs
      .filter((d) => d.properties?.analysisType === 'weighted_priority')
      .map((d) => d.properties);

    res.json({
      zones: zoneResults.map(({ doc, ...rest }) => rest),
      analysisSummary: {
        totalFeatures: analysisDocs.length,
        bufferRings,
        overlayGaps,
        nearestLinks,
        recommendations,
      },
      insights: {
        highestZone: zoneResults.reduce((a, b) => (b.totalScore > a.totalScore ? b : a), zoneResults[0]),
        lowestZone: zoneResults.reduce((a, b) => (b.totalScore < a.totalScore ? b : a), zoneResults[0]),
        zeroHospitalZones: zoneResults.filter((z) => z.hospitalCount === 0).map((z) => z.name),
        priorityZones: priorityZones.map((z) => ({
          zoneCode: z.zoneCode,
          name: z.name,
          totalScore: z.totalScore,
          accessClass: z.accessClass,
          reason:
            z.hospitalCount === 0
              ? `Memiliki ${z.facilityCount} faskes non-RS tetapi 0 Rumah Sakit (${z.nearestHospitalKm} km ke RS terdekat).`
              : `Skor ${z.totalScore} (${z.accessClass}).`,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/analysis/custom-buffer', async (req, res, next) => {
  try {
    const rawRadius = Number(req.query.radiusKm);
    const radiusKm = Number.isFinite(rawRadius) ? Math.min(6, Math.max(0.3, round2(rawRadius))) : 2;

    const db = await getDb();
    const [hospitals, zones] = await Promise.all([
      db.collection('facilities').find({ 'properties.isHospital': true }).toArray(),
      db.collection('zones').find({}).sort({ 'properties.zoneCode': 1 }).toArray(),
    ]);

    const individualBuffers = hospitals
      .map((h) => buffer(toGeoJsonFeature(h), radiusKm, { units: 'kilometers', steps: 40 }))
      .filter(Boolean);

    if (!individualBuffers.length) {
      return res.json({
        geojson: toFeatureCollection('custom_buffer', []),
        meta: { radiusKm, sourceCount: 0, intersectingZones: [], uncoveredZones: [], zoneCoverage: [] },
      });
    }

    const merged =
      individualBuffers.length === 1
        ? individualBuffers[0]
        : union(featureCollection(individualBuffers));
    const cleanMerged = rewind(cleanCoords(merged), { reverse: false });

    const intersectingZones = [];
    const uncoveredZones = [];
    const zoneCoverage = zones.map((z) => {
      const zoneFeat = toGeoJsonFeature(z);
      const zoneAreaKm2 = round2(area(zoneFeat) / 1_000_000) || 1;
      const inter = intersect(featureCollection([zoneFeat, cleanMerged]));
      const coveredKm2 = inter ? round2(area(inter) / 1_000_000) : 0;
      const coveragePct = Math.min(100, Number(((coveredKm2 / zoneAreaKm2) * 100).toFixed(1)));
      const code = z.properties.zoneCode;
      if (coveredKm2 > 0) intersectingZones.push(code);
      else uncoveredZones.push(code);
      return { zoneCode: code, coveredKm2, coveragePct };
    });

    const summary = `Buffer custom ${radiusKm} km dari ${hospitals.length} RS. Terjangkau: ${intersectingZones.join(', ') || '-'}; Belum terjangkau: ${uncoveredZones.join(', ') || 'Tidak ada'}.`;

    const feature = {
      type: 'Feature',
      properties: {
        analysisType: 'custom_buffer',
        analysisLabel: 'Buffer Custom (Input User)',
        name: `Buffer Custom RS (${radiusKm} km)`,
        radiusKm,
        sourceCount: hospitals.length,
        intersectingZones,
        uncoveredZones,
        zoneCoverage,
        summary,
      },
      geometry: cleanMerged.geometry,
    };

    res.json({
      geojson: toFeatureCollection('custom_buffer', [feature]),
      meta: {
        radiusKm,
        sourceCount: hospitals.length,
        intersectingZones,
        uncoveredZones,
        zoneCoverage,
        summary,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/analysis/point-check', async (req, res, next) => {
  try {
    const lon = Number(req.body?.lon);
    const lat = Number(req.body?.lat);
    const mode = req.body?.mode === 'simulate_rs' ? 'simulate_rs' : 'nearest';

    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      return res.status(400).json({ error: 'Koordinat lon/lat tidak valid.' });
    }

    const db = await getDb();
    const clickPoint = { type: 'Point', coordinates: [lon, lat] };

    const [containingZone, nearestHospitalArr, nearestFacilitiesArr] = await Promise.all([
      db.collection('zones').findOne({
        geometry: { $geoIntersects: { $geometry: clickPoint } },
      }),
      db
        .collection('facilities')
        .aggregate([
          {
            $geoNear: {
              near: clickPoint,
              distanceField: 'distanceMeters',
              query: { 'properties.isHospital': true },
              spherical: true,
            },
          },
          { $limit: 1 },
        ])
        .toArray(),
      db
        .collection('facilities')
        .aggregate([
          {
            $geoNear: {
              near: clickPoint,
              distanceField: 'distanceMeters',
              spherical: true,
            },
          },
          { $limit: 3 },
        ])
        .toArray(),
    ]);

    const nearestHospital = nearestHospitalArr[0] || null;
    const nearestHospitalKm = nearestHospital ? round2(nearestHospital.distanceMeters / 1000) : null;

    if (mode === 'simulate_rs') {
      const { zoneResults } = await computeZoneAnalytics(db);
      const clickTurfPt = point([lon, lat]);

      const simBuf06 = rewind(
        cleanCoords(buffer(clickTurfPt, 0.6, { units: 'kilometers', steps: 40 })),
        { reverse: false }
      );
      const simBuf15 = rewind(
        cleanCoords(buffer(clickTurfPt, 1.5, { units: 'kilometers', steps: 40 })),
        { reverse: false }
      );
      const simBuf30 = rewind(
        cleanCoords(buffer(clickTurfPt, 3.0, { units: 'kilometers', steps: 40 })),
        { reverse: false }
      );

      // Evaluate multi-ring buffer overlap (0.6 / 1.5 / 3.0 km) against ALL 5 survey zones
      const evaluatedZones = zoneResults.map((z) => {
        const zoneFeat = toGeoJsonFeature(z.doc);
        const zoneAreaKm2 = area(zoneFeat) / 1_000_000 || 1;
        const isInside = containingZone?.properties?.zoneCode === z.zoneCode;

        const inter06 = intersect(featureCollection([zoneFeat, simBuf06]));
        const inter15 = intersect(featureCollection([zoneFeat, simBuf15]));
        const inter30 = intersect(featureCollection([zoneFeat, simBuf30]));

        const area06 = inter06 ? area(inter06) / 1_000_000 : 0;
        const area15Cum = inter15 ? area(inter15) / 1_000_000 : 0;
        const area30Cum = inter30 ? area(inter30) / 1_000_000 : 0;

        // Exclusive area per ring so rings are never double-counted
        const ring1Km2 = area06; // 0 - 0.6 km (weight 3)
        const ring2Km2 = Math.max(0, area15Cum - area06); // 0.6 - 1.5 km (weight 2)
        const ring3Km2 = Math.max(0, area30Cum - area15Cum); // 1.5 - 3.0 km (weight 1)

        const ring1Pct = Math.min(100, Number(((ring1Km2 / zoneAreaKm2) * 100).toFixed(1)));
        const ring2Pct = Math.min(100, Number(((ring2Km2 / zoneAreaKm2) * 100).toFixed(1)));
        const ring3Pct = Math.min(100, Number(((ring3Km2 / zoneAreaKm2) * 100).toFixed(1)));
        const totalCoveredPct = Math.min(100, Number(((area30Cum / zoneAreaKm2) * 100).toFixed(1)));
        const weightedCoveragePct = Math.min(
          100,
          Number((((3 * ring1Km2 + 2 * ring2Km2 + 1 * ring3Km2) / (3 * zoneAreaKm2)) * 100).toFixed(1))
        );

        const distToZoneCenterKm = round2(haversineKm(z.analysisCenter, [lon, lat]));
        const servesZoneCapacity = isInside || totalCoveredPct >= 50;

        const nextFacilityCount = z.facilityCount + (servesZoneCapacity ? 1 : 0);
        const nextHospitalCount = z.hospitalCount + (servesZoneCapacity ? 1 : 0);
        const nextNearestKm = round2(Math.min(z.nearestHospitalKm, distToZoneCenterKm));

        const after = scoreZoneMetrics({
          facilityCount: nextFacilityCount,
          hospitalCount: nextHospitalCount,
          nearestHospitalKm: nextNearestKm,
          minInterZoneRouteKm: z.minInterZoneRouteKm,
        });

        const scoreDelta = after.totalScore - z.totalScore;
        const isGapZone = z.hospitalCount === 0;

        return {
          zoneCode: z.zoneCode,
          zoneName: z.name,
          isInsideZone: isInside,
          isGapZone,
          servesZoneCapacity,
          distToZoneCenterKm,
          zoneAreaKm2: round2(zoneAreaKm2),
          ring1Pct,
          ring2Pct,
          ring3Pct,
          totalCoveredPct,
          weightedCoveragePct,
          beforeScore: z.totalScore,
          beforeClass: z.accessClass,
          afterScore: after.totalScore,
          afterClass: after.accessClass,
          scoreDelta,
        };
      });

      const affectedZones = evaluatedZones
        .filter((z) => z.totalCoveredPct > 0 || z.isInsideZone)
        .sort((a, b) => {
          if (b.scoreDelta !== a.scoreDelta) return b.scoreDelta - a.scoreDelta;
          return b.weightedCoveragePct - a.weightedCoveragePct;
        });

      const primaryZone =
        affectedZones[0] ||
        [...evaluatedZones].sort((a, b) => a.distToZoneCenterKm - b.distToZoneCenterKm)[0];

      // Location Effectiveness Score (0 - 100):
      // 40% max weighted buffer coverage + 40% service-gap (0-RS zone) weighted coverage + 20% total score gain
      const maxWeightedCoverage = affectedZones.length
        ? Math.max(...affectedZones.map((z) => z.weightedCoveragePct))
        : 0;
      const gapWeightedCoverage = affectedZones
        .filter((z) => z.isGapZone)
        .reduce((best, z) => Math.max(best, z.weightedCoveragePct), 0);
      const totalScoreGain = affectedZones.reduce((sum, z) => sum + Math.max(0, z.scoreDelta), 0);

      const coveragePoints = (maxWeightedCoverage / 100) * 40;
      const gapPoints = (gapWeightedCoverage / 100) * 40;
      const gainPoints = Math.min(20, totalScoreGain * 5);
      const effectivenessScore = affectedZones.length
        ? Math.round(Math.min(100, coveragePoints + gapPoints + gainPoints))
        : 0;

      let effectivenessLabel = 'Tidak Efektif';
      if (effectivenessScore >= 70) effectivenessLabel = 'Sangat Layak';
      else if (effectivenessScore >= 45) effectivenessLabel = 'Layak';
      else if (effectivenessScore >= 15) effectivenessLabel = 'Kurang Efektif';

      let summary;
      if (!affectedZones.length) {
        summary = `Titik berada di luar jangkauan 3 km dari seluruh 5 zona survei (${primaryZone.distToZoneCenterKm} km dari ${primaryZone.zoneName}). Cakupan buffer 0% — tidak direkomendasikan.`;
      } else if (gapWeightedCoverage > 0) {
        const zGap = affectedZones.find((z) => z.isGapZone);
        summary = `Menjangkau ${zGap.totalCoveredPct}% wilayah defisit ${zGap.zoneName} (cakupan berbobot ${zGap.weightedCoveragePct}%: Ring 0,6 km ${zGap.ring1Pct}%, 1,5 km ${zGap.ring2Pct}%, 3 km ${zGap.ring3Pct}%) dan menaikkan skor ${zGap.beforeScore} (${zGap.beforeClass}) → ${zGap.afterScore} (${zGap.afterClass}).`;
      } else {
        summary = `Buffer 3 km mencakup ${affectedZones.map((z) => `${z.zoneCode} (${z.totalCoveredPct}%)`).join(', ')}, namun zona tersebut sudah terlayani RS (0% gap teratasi, delta +${totalScoreGain}). Prioritaskan area Z1 Rumbai.`;
      }

      const simulation = {
        zoneCode: primaryZone.zoneCode,
        zoneName: primaryZone.zoneName,
        isInsideZone: primaryZone.isInsideZone,
        distToZoneCenterKm: primaryZone.distToZoneCenterKm,
        beforeScore: primaryZone.beforeScore,
        beforeClass: primaryZone.beforeClass,
        afterScore: primaryZone.afterScore,
        afterClass: primaryZone.afterClass,
        scoreDelta: primaryZone.scoreDelta,
        effectivenessScore,
        effectivenessLabel,
        affectedZones,
        summary,
      };

      const ringConfigs = [
        { radiusKm: 3.0, label: 'Ring 3 (1,5–3,0 km • Bobot 1)', geom: simBuf30.geometry },
        { radiusKm: 1.5, label: 'Ring 2 (0,6–1,5 km • Bobot 2)', geom: simBuf15.geometry },
        { radiusKm: 0.6, label: 'Ring 1 (0–0,6 km • Bobot 3)', geom: simBuf06.geometry },
      ];

      const features = [
        ...ringConfigs.map((rc) => ({
          type: 'Feature',
          properties: {
            analysisType: 'custom_sim_buffer',
            analysisLabel: `Buffer Simulasi RS (${rc.radiusKm} km)`,
            name: `Simulasi Jangkauan ${rc.radiusKm} km — ${rc.label}`,
            radiusKm: rc.radiusKm,
            summary,
          },
          geometry: rc.geom,
        })),
        {
          type: 'Feature',
          properties: {
            analysisType: 'custom_sim_rs',
            analysisLabel: 'Simulasi RS Baru (Multi-Ring + Zona)',
            name: affectedZones.length
              ? `Simulasi RS Baru (${primaryZone.zoneCode} • ${effectivenessLabel})`
              : 'Simulasi RS Baru (Di Luar Jangkauan)',
            zoneCode: primaryZone.zoneCode,
            isInsideZone: primaryZone.isInsideZone,
            affectedCount: affectedZones.length,
            effectivenessScore,
            effectivenessLabel,
            scoreDelta: primaryZone.scoreDelta,
            beforeScore: primaryZone.beforeScore,
            beforeClass: primaryZone.beforeClass,
            afterScore: primaryZone.afterScore,
            afterClass: primaryZone.afterClass,
            summary,
          },
          geometry: clickPoint,
        },
      ];

      return res.json({
        mode: 'simulate_rs',
        coords: [Number(lon.toFixed(5)), Number(lat.toFixed(5))],
        zoneName: containingZone ? containingZone.properties.name : 'Di luar 5 zona survei',
        simulation,
        geojson: toFeatureCollection('custom_simulation', features),
      });
    }

    // Default mode: 'nearest' (Cek RS Terdekat)
    let accessLevel = 'Sulit (> 3 km)';
    if (nearestHospitalKm !== null) {
      if (nearestHospitalKm <= 0.6) accessLevel = 'Sangat mudah (≤ 0,6 km)';
      else if (nearestHospitalKm <= 1.5) accessLevel = 'Mudah (≤ 1,5 km)';
      else if (nearestHospitalKm <= 3) accessLevel = 'Sedang (≤ 3 km)';
    }

    const features = [
      {
        type: 'Feature',
        properties: {
          analysisType: 'custom_probe_point',
          analysisLabel: 'Titik Cek Lokasi',
          name: 'Lokasi Pilihan Anda',
          summary: containingZone
            ? `Berada di ${containingZone.properties.name}. Akses RS: ${accessLevel}.`
            : `Di luar 5 zona survei. Akses RS: ${accessLevel}.`,
        },
        geometry: clickPoint,
      },
    ];

    if (nearestHospital) {
      features.push({
        type: 'Feature',
        properties: {
          analysisType: 'custom_nearest_link',
          analysisLabel: 'Jarak ke RS Terdekat (Live $geoNear)',
          name: `RS Terdekat: ${nearestHospital.properties.name}`,
          distanceKm: nearestHospitalKm,
          targetHospitalName: nearestHospital.properties.name,
          summary: `Jarak ke ${nearestHospital.properties.name} adalah ${nearestHospitalKm} km (${accessLevel}).`,
        },
        geometry: {
          type: 'LineString',
          coordinates: [[lon, lat], nearestHospital.geometry.coordinates],
        },
      });
    }

    res.json({
      mode: 'nearest',
      coords: [Number(lon.toFixed(5)), Number(lat.toFixed(5))],
      zoneCode: containingZone?.properties?.zoneCode || null,
      zoneName: containingZone ? containingZone.properties.name : 'Di luar 5 zona survei',
      accessLevel,
      nearestHospital: nearestHospital
        ? {
            name: nearestHospital.properties.name,
            zoneLabel: nearestHospital.properties.zoneLabel,
            distanceKm: nearestHospitalKm,
          }
        : null,
      nearestFacilities: nearestFacilitiesArr.map((f) => ({
        name: f.properties.name,
        subType: f.properties.facilitySubType,
        distanceKm: round2(f.distanceMeters / 1000),
      })),
      geojson: toFeatureCollection('custom_nearest', features),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
