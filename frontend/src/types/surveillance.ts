export type PollutionStatus = 'green' | 'yellow' | 'red';

export type SourceMode = 'stream' | 'simulation';

/** Classes du modèle YOLOv8s : Classe 0 = dechet_isole, Classe 1 = dechet_non_isole */
export type WasteClass = 'dechet_isole' | 'dechet_non_isole';

export type TimelinePoint = {
  time_sec: number;
  dechet_isole: number;
  dechet_non_isole: number;
};

export interface DetectionBox {
  id: number;
  /** Classe 0 : dechet_isole | Classe 1 : dechet_non_isole */
  classId: 0 | 1;
  wasteClass: WasteClass;
  /** Coordonnées normalisées entre 0 et 1 par rapport aux dimensions du cadre */
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  confidence: number;
  /** Fenêtre temporelle en secondes (pour la simulation dynamique sur canvas) */
  startSec?: number;
  endSec?: number;
}

export interface DetectionAnalysisResult {
  status: PollutionStatus;
  unique_isole_count: number;
  unique_non_isole_count: number;
  max_simultaneous_isole: number;
  max_simultaneous_non_isole: number;
  avg_confidence: number;
  annotated_video_url?: string;
  timeline: TimelinePoint[];
  /** Métadonnées complémentaires pour le rendu canvas / aperçu en mode fallback */
  detections?: DetectionBox[];
  preview_image_url?: string;
  duration_sec?: number;
  analyzed_at?: string;
  is_demo_fallback?: boolean;
  fallback_reason?: string;
}

export interface AnalysisRequestParams {
  name: string;
  zone: string;
  lat: number;
  lon: number;
  yellowThreshold: number;
  redThreshold: number;
  /** Si false, lève une erreur explicite au lieu de basculer en mode démo */
  allowFallback?: boolean;
}

export interface CameraPoint {
  id: string;
  name: string;
  district: string;
  latitude: number;
  longitude: number;
  sourceMode: SourceMode;
  streamUrl?: string;
  annotatedVideoUrl?: string;
  videoFileName?: string;
  previewImageUrl?: string;
  durationSec: number;
  uniqueIsoleCount: number;
  uniqueNonIsoleCount: number;
  maxSimultaneousIsole: number;
  maxSimultaneousNonIsole: number;
  /** Somme unique_isole_count + unique_non_isole_count */
  totalUniqueWaste: number;
  avgConfidence: number; // Pourcentage 0..100
  status: PollutionStatus;
  yellowThreshold: number;
  redThreshold: number;
  timeline: TimelinePoint[];
  detections: DetectionBox[];
  lastAnalyzedAt: string;
  isDemoFallback: boolean;
  fallbackReason?: string;
  notifiedAt?: string;
}

export interface InterventionLog {
  id: string;
  cameraId: string;
  cameraName: string;
  district: string;
  statusAtDispatch: PollutionStatus;
  isoleCount: number;
  nonIsoleCount: number;
  dispatchedAt: string;
  teamUnit: string;
  dispatchState: 'Équipe notifiée' | 'En cours d’intervention';
}

export interface DistrictPreset {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  defaultTeam: string;
}
