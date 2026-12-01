/**
 * Service d'intégration avec le backend IA YOLOv8s (2 classes : dechet_isole / dechet_non_isole).
 *
 * Modèle supporté :
 * - Classe 0 : `dechet_isole` (déchets individuels détectés)
 * - Classe 1 : `dechet_non_isole` (tas d'ordures, amas ou bennes débordantes)
 *
 * Règle de classification municipale :
 * - ROUGE ('red')    : dechet_non_isole >= 1 OU dechet_isole >= redThreshold (défaut 4)
 * - JAUNE ('yellow') : dechet_non_isole === 0 ET dechet_isole entre yellowThreshold (1) et redThreshold - 1 (3)
 * - VERT  ('green')  : dechet_non_isole === 0 ET dechet_isole === 0
 */

import { STREET_PREVIEW_IMAGES } from '../data/marrakechData';
import type {
  AnalysisRequestParams,
  DetectionAnalysisResult,
  DetectionBox,
  PollutionStatus,
  TimelinePoint,
} from '../types/surveillance';

export type {
  AnalysisRequestParams,
  DetectionAnalysisResult,
  PollutionStatus,
  TimelinePoint,
};

const API_URL_STORAGE_KEY = 'nadhafa_yolo_api_base_url';

function loadInitialApiBaseUrl(): string {
  try {
    const saved = window.localStorage.getItem(API_URL_STORAGE_KEY);
    if (saved && saved.trim().length > 0) {
      return saved.trim().replace(/\/+$/, '');
    }
  } catch {
    // Ignore si localStorage indisponible
  }
  return (
    (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
    'http://localhost:8000'
  );
}

/** URL configurable du backend FastAPI / YOLOv8s ONNX */
export let API_BASE_URL: string = loadInitialApiBaseUrl();

/** Met à jour dynamiquement l'URL du backend et la mémorise dans localStorage */
export function setApiBaseUrl(url: string): void {
  const normalized = url.trim().replace(/\/+$/, '') || 'http://localhost:8000';
  API_BASE_URL = normalized;
  try {
    window.localStorage.setItem(API_URL_STORAGE_KEY, normalized);
  } catch {
    // Ignore si localStorage indisponible
  }
}

/** Vérifie si le navigateur risque de bloquer l'appel (page HTTPS vers serveur HTTP local) */
export function isMixedContentUrl(targetUrl: string): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.protocol === 'https:' &&
    targetUrl.trim().toLowerCase().startsWith('http://')
  );
}

export interface BackendHealthResult {
  ok: boolean;
  message: string;
  isMixedContent?: boolean;
}

/**
 * Teste la joignabilité du serveur FastAPI via /openapi.json (exposé par défaut par FastAPI).
 */
export async function testBackendConnection(
  urlToTest: string = API_BASE_URL
): Promise<BackendHealthResult> {
  const cleanUrl = urlToTest.trim().replace(/\/+$/, '');
  if (!cleanUrl) {
    return { ok: false, message: 'URL du serveur vide.' };
  }

  const mixed = isMixedContentUrl(cleanUrl);
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(`${cleanUrl}/openapi.json`, {
      method: 'GET',
      headers: {
        'ngrok-skip-browser-warning': 'true',
      },
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);

    if (!res.ok) {
      return {
        ok: false,
        message: `Le serveur a répondu avec le statut HTTP ${res.status}.`,
      };
    }

    return {
      ok: true,
      message: `Serveur FastAPI connecté (${cleanUrl}).`,
    };
  } catch {
    window.clearTimeout(timeoutId);
    if (mixed) {
      return {
        ok: false,
        isMixedContent: true,
        message:
          'Bloqué par le navigateur (page HTTPS → serveur HTTP local). Exposez votre port 8000 en HTTPS (ex. cloudflared ou ngrok) et collez l’URL https:// ici.',
      };
    }
    return {
      ok: false,
      message: `Impossible de joindre ${cleanUrl}. Vérifiez qu’Uvicorn tourne et autorise CORS.`,
    };
  }
}

/**
 * Calcule le statut de pollution municipal (Rouge / Jaune / Vert)
 * à partir des 2 classes YOLOv8s.
 */
export function classifyPollutionStatus(
  uniqueIsoleCount: number,
  uniqueNonIsoleCount: number,
  yellowThreshold = 1,
  redThreshold = 4
): PollutionStatus {
  if (uniqueNonIsoleCount >= 1 || uniqueIsoleCount >= redThreshold) {
    return 'red';
  }
  if (uniqueNonIsoleCount === 0 && uniqueIsoleCount >= yellowThreshold) {
    return 'yellow';
  }
  return 'green';
}

function formatCurrentTimeFr(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `Aujourd’hui à ${hh}:${mm}`;
}

function seededRandom(seedStr: string): () => number {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return () => {
    hash += 0x6d2b79f5;
    let t = Math.imul(hash ^ (hash >>> 15), 1 | hash);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Rééchantillonne une timeline très dense (ex. 30 images/sec = 900 points)
 * en conservant les pics de détection par intervalle afin que Recharts reste fluide.
 */
function downsampleTimeline(points: TimelinePoint[], maxPoints = 60): TimelinePoint[] {
  if (points.length <= maxPoints) return points;
  const bucketSize = Math.ceil(points.length / maxPoints);
  const sampled: TimelinePoint[] = [];

  for (let i = 0; i < points.length; i += bucketSize) {
    const slice = points.slice(i, i + bucketSize);
    const maxIsole = Math.max(...slice.map((p) => p.dechet_isole));
    const maxNonIsole = Math.max(...slice.map((p) => p.dechet_non_isole));
    sampled.push({
      time_sec: Number(slice[0].time_sec.toFixed(1)),
      dechet_isole: maxIsole,
      dechet_non_isole: maxNonIsole,
    });
  }
  return sampled;
}

/**
 * Résout l'URL de la vidéo annotée renvoyée par FastAPI.
 * Si server.py renvoie http://localhost:8000/outputs/... mais que l'utilisateur
 * passe par un tunnel HTTPS (ngrok / cloudflared) ou 127.0.0.1, réécrit l'origine
 * automatiquement vers API_BASE_URL.
 */
function resolveAnnotatedVideoUrl(
  rawVideoUrl: unknown,
  fallbackVideoUrl?: string
): string | undefined {
  if (typeof rawVideoUrl !== 'string' || rawVideoUrl.trim().length === 0) {
    return fallbackVideoUrl;
  }

  const trimmed = rawVideoUrl.trim();
  if (trimmed.startsWith('blob:')) {
    return trimmed;
  }

  if (trimmed.startsWith('/')) {
    return `${API_BASE_URL}${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    const isLocalOrigin =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (isLocalOrigin) {
      return `${API_BASE_URL}${parsed.pathname}${parsed.search}`;
    }
    return trimmed;
  } catch {
    return `${API_BASE_URL}/${trimmed.replace(/^\/+/, '')}`;
  }
}

function buildIntelligentFallback(
  seedInput: string,
  durationSec: number,
  params: AnalysisRequestParams,
  fallbackReason: string,
  localVideoUrl?: string
): DetectionAnalysisResult {
  const rand = seededRandom(
    `${seedInput}-${params.name}-${params.zone}-${params.lat.toFixed(4)}`
  );
  const safeDuration = Math.max(10, Math.min(60, Math.round(durationSec || 20)));
  const lowerHint = `${seedInput} ${params.name} ${params.zone}`.toLowerCase();

  let uniqueIsoleCount: number;
  let uniqueNonIsoleCount: number;

  if (
    lowerHint.includes('propre') ||
    lowerHint.includes('clean') ||
    lowerHint.includes('jardin')
  ) {
    uniqueIsoleCount = 0;
    uniqueNonIsoleCount = 0;
  } else if (
    lowerHint.includes('tas') ||
    lowerHint.includes('benne') ||
    lowerHint.includes('alerte') ||
    lowerHint.includes('souk') ||
    lowerHint.includes('medina') ||
    lowerHint.includes('médina')
  ) {
    uniqueNonIsoleCount = 1 + Math.floor(rand() * 3);
    uniqueIsoleCount = 3 + Math.floor(rand() * 6);
  } else if (lowerHint.includes('surveillance') || lowerHint.includes('jaune')) {
    uniqueNonIsoleCount = 0;
    const maxYellow = Math.max(params.yellowThreshold, params.redThreshold - 1);
    uniqueIsoleCount =
      params.yellowThreshold +
      Math.floor(rand() * Math.max(1, maxYellow - params.yellowThreshold + 1));
  } else {
    const roll = rand();
    if (roll < 0.2) {
      uniqueIsoleCount = 0;
      uniqueNonIsoleCount = 0;
    } else if (roll < 0.52) {
      uniqueNonIsoleCount = 0;
      const maxYellow = Math.max(params.yellowThreshold, params.redThreshold - 1);
      uniqueIsoleCount =
        params.yellowThreshold +
        Math.floor(rand() * Math.max(1, maxYellow - params.yellowThreshold + 1));
    } else {
      const hasHeap = rand() > 0.25;
      uniqueNonIsoleCount = hasHeap ? 1 + Math.floor(rand() * 3) : 0;
      uniqueIsoleCount = hasHeap
        ? 2 + Math.floor(rand() * 7)
        : params.redThreshold + Math.floor(rand() * 5);
    }
  }

  const status = classifyPollutionStatus(
    uniqueIsoleCount,
    uniqueNonIsoleCount,
    params.yellowThreshold,
    params.redThreshold
  );

  const step = safeDuration <= 20 ? 2 : Math.ceil(safeDuration / 10);
  const timeline: TimelinePoint[] = [];
  let maxSimultaneousIsole = 0;
  let maxSimultaneousNonIsole = 0;

  for (let sec = 0; sec <= safeDuration; sec += step) {
    const wave =
      0.55 + 0.45 * Math.sin((sec / safeDuration) * Math.PI * 1.4 + rand() * 0.7);

    const isoleAtSec =
      uniqueIsoleCount === 0
        ? 0
        : Math.max(
            1,
            Math.min(
              uniqueIsoleCount,
              Math.round(uniqueIsoleCount * 0.65 * wave + (rand() - 0.35) * 1.3)
            )
          );

    const nonIsoleAtSec =
      uniqueNonIsoleCount === 0
        ? 0
        : Math.max(
            sec === 0 && uniqueNonIsoleCount === 1 ? 1 : 0,
            Math.min(
              uniqueNonIsoleCount,
              Math.round(uniqueNonIsoleCount * (0.7 + 0.3 * wave))
            )
          );

    maxSimultaneousIsole = Math.max(maxSimultaneousIsole, isoleAtSec);
    maxSimultaneousNonIsole = Math.max(maxSimultaneousNonIsole, nonIsoleAtSec);

    timeline.push({
      time_sec: sec,
      dechet_isole: isoleAtSec,
      dechet_non_isole: nonIsoleAtSec,
    });
  }

  if (uniqueNonIsoleCount > 0 && maxSimultaneousNonIsole === 0) {
    maxSimultaneousNonIsole = 1;
    if (timeline.length > 0) {
      timeline[Math.floor(timeline.length / 2)].dechet_non_isole = 1;
    }
  }
  if (uniqueIsoleCount > 0 && maxSimultaneousIsole === 0) {
    maxSimultaneousIsole = 1;
    if (timeline.length > 0) {
      timeline[Math.floor(timeline.length / 2)].dechet_isole = 1;
    }
  }

  const avgConfidence = Number((87.5 + rand() * 8.2).toFixed(1));

  const detections: DetectionBox[] = [];
  let boxId = 1;

  for (let i = 0; i < Math.min(4, maxSimultaneousNonIsole); i++) {
    detections.push({
      id: boxId++,
      classId: 1,
      wasteClass: 'dechet_non_isole',
      x: Math.min(0.72, 0.44 + i * 0.14 + (rand() - 0.5) * 0.04),
      y: Math.min(0.68, 0.56 + (i % 2) * 0.1 + (rand() - 0.5) * 0.04),
      w: 0.11 + rand() * 0.05,
      h: 0.12 + rand() * 0.05,
      label: 'dechet_non_isole',
      confidence: Number((0.89 + rand() * 0.08).toFixed(2)),
      startSec: 0,
      endSec: safeDuration,
    });
  }

  for (let i = 0; i < Math.min(6, maxSimultaneousIsole); i++) {
    detections.push({
      id: boxId++,
      classId: 0,
      wasteClass: 'dechet_isole',
      x: Math.min(0.84, 0.18 + (i % 4) * 0.17 + (rand() - 0.5) * 0.05),
      y: Math.min(0.82, 0.68 + Math.floor(i / 4) * 0.12 + (rand() - 0.5) * 0.04),
      w: 0.055 + rand() * 0.035,
      h: 0.065 + rand() * 0.04,
      label: 'dechet_isole',
      confidence: Number((0.84 + rand() * 0.11).toFixed(2)),
      startSec: i < 2 ? 0 : Math.floor(rand() * Math.max(2, safeDuration * 0.3)),
      endSec: safeDuration,
    });
  }

  const previewImageUrl =
    status === 'green'
      ? STREET_PREVIEW_IMAGES.hivernage
      : status === 'yellow'
        ? STREET_PREVIEW_IMAGES.gueliz
        : uniqueNonIsoleCount >= 2
          ? STREET_PREVIEW_IMAGES.babDoukkala
          : STREET_PREVIEW_IMAGES.babAgnaou;

  return {
    status,
    unique_isole_count: uniqueIsoleCount,
    unique_non_isole_count: uniqueNonIsoleCount,
    max_simultaneous_isole: maxSimultaneousIsole,
    max_simultaneous_non_isole: maxSimultaneousNonIsole,
    avg_confidence: avgConfidence,
    annotated_video_url: localVideoUrl,
    timeline,
    detections,
    preview_image_url: previewImageUrl,
    duration_sec: safeDuration,
    analyzed_at: formatCurrentTimeFr(),
    is_demo_fallback: true,
    fallback_reason: fallbackReason,
  };
}

function parseBackendResponse(
  payload: Record<string, unknown>,
  params: AnalysisRequestParams,
  fallbackDurationSec: number,
  fallbackVideoUrl?: string
): DetectionAnalysisResult {
  const uniqueIsole = Number(payload.unique_isole_count ?? 0);
  const uniqueNonIsole = Number(payload.unique_non_isole_count ?? 0);
  const maxSimIsole = Number(payload.max_simultaneous_isole ?? uniqueIsole);
  const maxSimNonIsole = Number(
    payload.max_simultaneous_non_isole ?? uniqueNonIsole
  );

  const rawConf = Number(payload.avg_confidence ?? 0);
  const avgConfidence =
    rawConf > 0 && rawConf <= 1
      ? Number((rawConf * 100).toFixed(1))
      : Number(rawConf.toFixed(1));

  const rawTimeline = Array.isArray(payload.timeline) ? payload.timeline : [];
  const fullTimeline: TimelinePoint[] = rawTimeline.map(
    (point: Record<string, unknown>, idx: number) => ({
      time_sec: Number(point.time_sec ?? point.second ?? idx),
      dechet_isole: Number(point.dechet_isole ?? 0),
      dechet_non_isole: Number(point.dechet_non_isole ?? 0),
    })
  );

  const timeline = downsampleTimeline(fullTimeline, 60);

  const computedStatus = classifyPollutionStatus(
    uniqueIsole,
    uniqueNonIsole,
    params.yellowThreshold,
    params.redThreshold
  );

  const rawStatus = payload.status;
  const status: PollutionStatus =
    rawStatus === 'red' || rawStatus === 'yellow' || rawStatus === 'green'
      ? rawStatus
      : computedStatus;

  const annotatedVideoUrl = resolveAnnotatedVideoUrl(
    payload.annotated_video_url,
    fallbackVideoUrl
  );

  const lastTimeSec =
    fullTimeline.length > 0
      ? fullTimeline[fullTimeline.length - 1].time_sec
      : fallbackDurationSec;

  return {
    status,
    unique_isole_count: uniqueIsole,
    unique_non_isole_count: uniqueNonIsole,
    max_simultaneous_isole: maxSimIsole,
    max_simultaneous_non_isole: maxSimNonIsole,
    avg_confidence: avgConfidence,
    annotated_video_url: annotatedVideoUrl,
    timeline,
    duration_sec: Math.max(1, Math.round(lastTimeSec) || fallbackDurationSec),
    analyzed_at: formatCurrentTimeFr(),
    is_demo_fallback: false,
  };
}

function describeFetchError(error: unknown, targetUrl: string): string {
  if (isMixedContentUrl(targetUrl)) {
    return 'Bloqué par le navigateur (HTTPS → HTTP local). Utilisez un tunnel HTTPS (cloudflared / ngrok) dans « Serveur YOLOv8 ».';
  }
  if (error instanceof DOMException && error.name === 'AbortError') {
    return 'Délai d’attente dépassé lors de l’inférence YOLOv8s.';
  }
  if (error instanceof Error && error.message.startsWith('HTTP ')) {
    return `Erreur backend ${error.message} sur ${targetUrl}.`;
  }
  return `Serveur ${targetUrl} injoignable (vérifiez qu’Uvicorn est démarré).`;
}

/**
 * Envoie une vidéo locale (.mp4, .avi, .mov) au backend FastAPI YOLOv8s
 * via POST ${API_BASE_URL}/api/analyze-video en multipart/form-data.
 * Timeout étendu à 5 minutes pour laisser le temps à YOLOv8s + FFmpeg H.264.
 */
export async function analyzeVideoSimulation(
  file: File,
  params: {
    name: string;
    zone: string;
    lat: number;
    lon: number;
    yellowThreshold: number;
    redThreshold: number;
    allowFallback?: boolean;
  }
): Promise<DetectionAnalysisResult> {
  const localVideoUrl = file.size > 0 ? URL.createObjectURL(file) : undefined;
  const allowFallback = params.allowFallback ?? true;

  const formData = new FormData();
  formData.append('file', file);
  formData.append('name', params.name);
  formData.append('zone', params.zone);
  formData.append('lat', String(params.lat));
  formData.append('lon', String(params.lon));
  formData.append('yellow_threshold', String(params.yellowThreshold));
  formData.append('red_threshold', String(params.redThreshold));

  const controller = new AbortController();
  // 5 minutes : l'inférence YOLOv8s imgsz=1024 + réencodage FFmpeg peut durer plusieurs dizaines de secondes
  const timeoutId = window.setTimeout(() => controller.abort(), 300_000);

  try {
    const response = await fetch(`${API_BASE_URL}/api/analyze-video`, {
      method: 'POST',
      headers: {
        'ngrok-skip-browser-warning': 'true',
      },
      body: formData,
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    return parseBackendResponse(data, params, 20, localVideoUrl);
  } catch (err) {
    window.clearTimeout(timeoutId);
    const reason = describeFetchError(err, API_BASE_URL);
    if (!allowFallback) {
      throw new Error(reason);
    }
    return buildIntelligentFallback(file.name, 20, params, reason, localVideoUrl);
  }
}

/**
 * Lance l'analyse d'un flux caméra temps réel (RTSP/HTTP ou index webcam)
 * via POST ${API_BASE_URL}/api/analyze-stream en JSON.
 */
export async function analyzeCameraStream(
  streamUrl: string,
  durationSec: number,
  params: {
    name: string;
    zone: string;
    lat: number;
    lon: number;
    yellowThreshold: number;
    redThreshold: number;
    allowFallback?: boolean;
  }
): Promise<DetectionAnalysisResult> {
  const allowFallback = params.allowFallback ?? true;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 300_000);

  try {
    const response = await fetch(`${API_BASE_URL}/api/analyze-stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
      },
      body: JSON.stringify({
        stream_url: streamUrl,
        duration_sec: durationSec,
        name: params.name,
        zone: params.zone,
        lat: params.lat,
        lon: params.lon,
        yellow_threshold: params.yellowThreshold,
        red_threshold: params.redThreshold,
      }),
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    return parseBackendResponse(data, params, durationSec);
  } catch (err) {
    window.clearTimeout(timeoutId);
    const reason = describeFetchError(err, API_BASE_URL);
    if (!allowFallback) {
      throw new Error(reason);
    }
    return buildIntelligentFallback(
      streamUrl || params.name,
      durationSec,
      params,
      reason
    );
  }
}
