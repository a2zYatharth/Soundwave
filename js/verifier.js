/**
 * Exact-Match Verifier & URL Deduplicator
 * - Canonicalizes URLs and tracks cross-engine consensus
 * - Scores perceptual similarity (dHash + aHash + color histogram + aspect ratio)
 */

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'ref',
  'ref_src',
  'igshid',
]);

export function canonicalizeUrl(raw) {
  try {
    const u = new URL(raw.trim());
    u.hash = '';
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
    for (const key of [...u.searchParams.keys()]) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        u.searchParams.delete(key);
      }
    }
    u.pathname = u.pathname.replace(/\/+$/, '') || '/';
    return u.toString();
  } catch {
    return raw.trim();
  }
}

export function hexHammingDistance(hexA, hexB) {
  if (!hexA || !hexB || hexA.length !== hexB.length) return 64;
  let dist = 0;
  for (let i = 0; i < hexA.length; i++) {
    let x = parseInt(hexA[i], 16) ^ parseInt(hexB[i], 16);
    while (x) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist;
}

export function cosineSimilarity(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    magA += vecA[i] * vecA[i];
    magB += vecB[i] * vecB[i];
  }
  if (!magA || !magB) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

export function compareSignatures(target, candidate) {
  if (!target || !target.dHash || !candidate || !candidate.dHash) {
    return null;
  }

  const dDist = hexHammingDistance(target.dHash, candidate.dHash);
  const aDist = hexHammingDistance(target.aHash, candidate.aHash);
  const dSim = Math.max(0, 1 - dDist / 64);
  const aSim = Math.max(0, 1 - aDist / 64);
  const colorSim = cosineSimilarity(target.histogram, candidate.histogram);

  const r1 = target.ratioNumeric || 1;
  const r2 = candidate.ratioNumeric || 1;
  const ratioSim = Math.min(r1, r2) / Math.max(r1, r2);

  // Weighted exactness score (0–100)
  const score = Math.round(
    (dSim * 0.45 + aSim * 0.25 + colorSim * 0.2 + ratioSim * 0.1) * 100
  );

  let tier = 'low';
  let label = 'Low Match';
  if (score >= 92 && dDist <= 5) {
    tier = 'exact';
    label = 'Exact Match';
  } else if (score >= 82) {
    tier = 'near';
    label = 'Near-Exact';
  } else if (score >= 68) {
    tier = 'resized';
    label = 'Resized / Cropped';
  } else if (score >= 52) {
    tier = 'similar';
    label = 'Visually Similar';
  }

  return {
    score,
    tier,
    label,
    dDist,
    aDist,
    colorPct: Math.round(colorSim * 100),
    ratioPct: Math.round(ratioSim * 100),
  };
}
