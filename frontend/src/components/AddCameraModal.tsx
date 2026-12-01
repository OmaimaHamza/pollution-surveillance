import { DragEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { Film, Loader2, MapPin, Radio, Upload, X } from 'lucide-react';
import { MARRAKECH_DISTRICTS } from '../data/marrakechData';
import {
  analyzeCameraStream,
  analyzeVideoSimulation,
  API_BASE_URL,
  DetectionAnalysisResult,
} from '../services/wasteApiService';
import { CameraPoint, SourceMode } from '../types/surveillance';

interface AddCameraModalProps {
  isOpen: boolean;
  cameraCount: number;
  initialCoords: { lat: number; lng: number } | null;
  onClose: () => void;
  onCameraAdded: (newCamera: CameraPoint) => void;
}

export function AddCameraModal({
  isOpen,
  cameraCount,
  initialCoords,
  onClose,
  onCameraAdded,
}: AddCameraModalProps) {
  const [name, setName] = useState('');
  const [sourceMode, setSourceMode] = useState<SourceMode>('simulation');
  const [streamUrl, setStreamUrl] = useState(
    'rtsp://10.24.12.108:554/marrakech/flux-direct'
  );
  const [analysisDuration, setAnalysisDuration] = useState<number>(15);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [selectedDistrictId, setSelectedDistrictId] = useState<string>(
    MARRAKECH_DISTRICTS[0].id
  );
  const [latitude, setLatitude] = useState<string>(
    String(MARRAKECH_DISTRICTS[0].latitude)
  );
  const [longitude, setLongitude] = useState<string>(
    String(MARRAKECH_DISTRICTS[0].longitude)
  );

  const [yellowThreshold, setYellowThreshold] = useState<number>(1);
  const [redThreshold, setRedThreshold] = useState<number>(4);
  const [allowFallback, setAllowFallback] = useState<boolean>(true);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    const nextNum = String(cameraCount + 1).padStart(2, '0');

    if (initialCoords) {
      setSelectedDistrictId('custom');
      setLatitude(initialCoords.lat.toFixed(5));
      setLongitude(initialCoords.lng.toFixed(5));
      setName(`Caméra ${nextNum} — Point personnalisé`);
    } else {
      const preset = MARRAKECH_DISTRICTS[0];
      setSelectedDistrictId(preset.id);
      setLatitude(String(preset.latitude));
      setLongitude(String(preset.longitude));
      setName(`Caméra ${nextNum} — Avenue Mohammed V`);
    }
    setSelectedFile(null);
  }, [isOpen, initialCoords, cameraCount]);

  if (!isOpen) return null;

  const handleDistrictChange = (districtId: string) => {
    setSelectedDistrictId(districtId);
    const preset = MARRAKECH_DISTRICTS.find((d) => d.id === districtId);
    if (preset) {
      setLatitude(String(preset.latitude));
      setLongitude(String(preset.longitude));
      const nextNum = String(cameraCount + 1).padStart(2, '0');
      const shortPart = preset.label.includes('—')
        ? preset.label.split('—')[1].trim()
        : preset.label;
      setName(`Caméra ${nextNum} — ${shortPart}`);
    }
  };

  const handleFilePick = (file: File | null) => {
    if (!file) return;
    const validExt = /\.(mp4|avi|mov|webm)$/i.test(file.name);
    if (!validExt && !file.type.startsWith('video/')) {
      setErrorMessage(
        'Format non supporté. Importez un fichier .mp4, .avi ou .mov.'
      );
      return;
    }
    setErrorMessage(null);
    setSelectedFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    handleFilePick(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage('Veuillez saisir un nom pour le point de surveillance.');
      return;
    }

    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      setErrorMessage('Veuillez renseigner des coordonnées GPS valides.');
      return;
    }

    if (redThreshold <= yellowThreshold) {
      setErrorMessage(
        'Le seuil Rouge (déchets isolés) doit être strictement supérieur au seuil Jaune.'
      );
      return;
    }

    if (sourceMode === 'stream' && !streamUrl.trim()) {
      setErrorMessage(
        'Veuillez saisir une URL de flux RTSP/HTTP ou un index de webcam (ex. 0).'
      );
      return;
    }

    if (sourceMode === 'simulation' && !selectedFile && !allowFallback) {
      setErrorMessage(
        'Importez un fichier vidéo (.mp4, .avi, .mov) pour l’envoyer au serveur YOLOv8s.'
      );
      return;
    }

    const districtPreset = MARRAKECH_DISTRICTS.find(
      (d) => d.id === selectedDistrictId
    );
    const zoneLabel = districtPreset
      ? districtPreset.label
      : 'Secteur Marrakech (GPS carte)';

    setIsAnalyzing(true);
    try {
      const params = {
        name: trimmedName,
        zone: zoneLabel,
        lat: latNum,
        lon: lngNum,
        yellowThreshold,
        redThreshold,
        allowFallback,
      };

      let result: DetectionAnalysisResult;
      if (sourceMode === 'simulation') {
        if (selectedFile) {
          result = await analyzeVideoSimulation(selectedFile, params);
        } else {
          const syntheticBlob = new Blob([], { type: 'video/mp4' });
          const demoFile = new File(
            [syntheticBlob],
            `simulation_${trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.mp4`,
            { type: 'video/mp4' }
          );
          result = await analyzeVideoSimulation(demoFile, params);
        }
      } else {
        result = await analyzeCameraStream(
          streamUrl.trim(),
          analysisDuration,
          params
        );
      }

      const newCamera: CameraPoint = {
        id: `cam-${Date.now()}`,
        name: trimmedName,
        district: zoneLabel,
        latitude: latNum,
        longitude: lngNum,
        sourceMode,
        streamUrl: sourceMode === 'stream' ? streamUrl.trim() : undefined,
        annotatedVideoUrl: result.annotated_video_url,
        videoFileName:
          sourceMode === 'simulation'
            ? selectedFile?.name ?? 'simulation_demo_marrakech.mp4'
            : undefined,
        previewImageUrl: result.preview_image_url,
        durationSec: result.duration_sec ?? analysisDuration,
        uniqueIsoleCount: result.unique_isole_count,
        uniqueNonIsoleCount: result.unique_non_isole_count,
        maxSimultaneousIsole: result.max_simultaneous_isole,
        maxSimultaneousNonIsole: result.max_simultaneous_non_isole,
        totalUniqueWaste:
          result.unique_isole_count + result.unique_non_isole_count,
        avgConfidence: result.avg_confidence,
        status: result.status,
        yellowThreshold,
        redThreshold,
        timeline: result.timeline,
        detections: result.detections ?? [],
        lastAnalyzedAt: result.analyzed_at ?? 'À l’instant',
        isDemoFallback: Boolean(result.is_demo_fallback),
        fallbackReason: result.fallback_reason,
      };

      onCameraAdded(newCamera);
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Une erreur est survenue lors de l’analyse du flux vidéo. Veuillez réessayer.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-end bg-slate-900/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-camera-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isAnalyzing) {
          onClose();
        }
      }}
    >
      <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        {/* En-tête du tiroir */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4">
          <div>
            <h2
              id="add-camera-modal-title"
              className="text-lg font-semibold text-slate-900"
            >
              Ajouter une caméra ou simulation
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Détection YOLOv8s 2 classes :{' '}
              <span className="font-mono text-slate-700">dechet_isole</span> &amp;{' '}
              <span className="font-mono text-slate-700">dechet_non_isole</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isAnalyzing}
            aria-label="Fermer le formulaire"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Formulaire */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col overflow-y-auto"
        >
          <div className="flex-1 space-y-6 px-6 py-5">
            {/* Nom du point de surveillance */}
            <div>
              <label
                htmlFor="camera-name"
                className="block text-sm font-medium text-slate-800"
              >
                Nom du point de surveillance
              </label>
              <input
                id="camera-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex. Caméra 05 — Avenue Mohammed VI"
                className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>

            {/* Mode d'acquisition */}
            <div>
              <span className="block text-sm font-medium text-slate-800">
                Mode d’acquisition vidéo
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setSourceMode('stream')}
                  className={`flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                    sourceMode === 'stream'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  Caméra Temps Réel
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('simulation')}
                  className={`flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                    sourceMode === 'simulation'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Film className="h-3.5 w-3.5" aria-hidden="true" />
                  Simulation (Vidéo)
                </button>
              </div>

              {sourceMode === 'stream' ? (
                <div className="mt-4 space-y-4 rounded-lg border border-[#E2E8F0] bg-[#FAF9F6] p-4">
                  <div>
                    <label
                      htmlFor="stream-url"
                      className="block text-xs font-medium text-slate-700"
                    >
                      URL du flux RTSP / HTTP ou index webcam (ex. 0)
                    </label>
                    <input
                      id="stream-url"
                      type="text"
                      value={streamUrl}
                      onChange={(e) => setStreamUrl(e.target.value)}
                      placeholder="rtsp://192.168.1.45:554/stream1 ou 0"
                      className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="stream-duration"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Durée d’analyse du flux (en secondes)
                    </label>
                    <input
                      id="stream-duration"
                      type="number"
                      min={5}
                      max={60}
                      value={analysisDuration}
                      onChange={(e) =>
                        setAnalysisDuration(
                          Math.max(5, Math.min(60, Number(e.target.value) || 15))
                        )
                      }
                      className="mt-1.5 w-32 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="mt-4">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-7 text-center transition-colors ${
                      isDragging
                        ? 'border-slate-900 bg-slate-100'
                        : 'border-slate-300 bg-[#FAF9F6] hover:border-slate-400 hover:bg-slate-50'
                    }`}
                  >
                    <Upload
                      className="h-6 w-6 text-slate-500"
                      aria-hidden="true"
                    />
                    {selectedFile ? (
                      <div className="mt-2.5">
                        <p className="text-sm font-semibold text-slate-900">
                          {selectedFile.name}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                          {(selectedFile.size / (1024 * 1024)).toFixed(2)} Mo ·
                          Cliquez pour remplacer
                        </p>
                      </div>
                    ) : (
                      <div className="mt-2.5">
                        <p className="text-sm font-medium text-slate-800">
                          Glissez-déposez une vidéo ici ou cliquez pour parcourir
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Formats acceptés : .mp4, .avi, .mov (ou lancez
                          directement en mode démo)
                        </p>
                      </div>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".mp4,.avi,.mov,video/*"
                      className="hidden"
                      onChange={(e) =>
                        handleFilePick(e.target.files?.[0] ?? null)
                      }
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Zone géographique de Marrakech */}
            <div className="space-y-3 border-t border-[#E2E8F0] pt-5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="district-select"
                  className="text-sm font-medium text-slate-800"
                >
                  Zone géographique — Marrakech
                </label>
                {initialCoords && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    Point capturé sur la carte
                  </span>
                )}
              </div>

              <select
                id="district-select"
                value={selectedDistrictId}
                onChange={(e) => handleDistrictChange(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {MARRAKECH_DISTRICTS.map((district) => (
                  <option key={district.id} value={district.id}>
                    {district.label} ({district.latitude}, {district.longitude})
                  </option>
                ))}
                <option value="custom">
                  Coordonnées personnalisées (clic carte ou saisie manuelle)
                </option>
              </select>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="camera-lat"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Latitude
                  </label>
                  <input
                    id="camera-lat"
                    type="number"
                    step="0.0001"
                    required
                    value={latitude}
                    onChange={(e) => {
                      setLatitude(e.target.value);
                      setSelectedDistrictId('custom');
                    }}
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="camera-lng"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Longitude
                  </label>
                  <input
                    id="camera-lng"
                    type="number"
                    step="0.0001"
                    required
                    value={longitude}
                    onChange={(e) => {
                      setLongitude(e.target.value);
                      setSelectedDistrictId('custom');
                    }}
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Seuils de classification municipale (2 classes) */}
            <div className="space-y-3 border-t border-[#E2E8F0] pt-5">
              <span className="block text-sm font-medium text-slate-800">
                Seuils de classification municipale
              </span>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="yellow-threshold"
                    className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]"
                      aria-hidden="true"
                    />
                    Seuil Jaune (isolés)
                  </label>
                  <input
                    id="yellow-threshold"
                    type="number"
                    min={1}
                    max={50}
                    value={yellowThreshold}
                    onChange={(e) =>
                      setYellowThreshold(
                        Math.max(1, Number(e.target.value) || 1)
                      )
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="red-threshold"
                    className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full bg-[#DC2626]"
                      aria-hidden="true"
                    />
                    Seuil Rouge (isolés)
                  </label>
                  <input
                    id="red-threshold"
                    type="number"
                    min={2}
                    max={100}
                    value={redThreshold}
                    onChange={(e) =>
                      setRedThreshold(Math.max(2, Number(e.target.value) || 4))
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>
              <p className="text-xs leading-relaxed text-slate-500">
                Règle municipale :{' '}
                <strong className="font-medium text-[#DC2626]">Rouge</strong> dès{' '}
                <span className="font-mono">dechet_non_isole ≥ 1</span> ou{' '}
                <span className="font-mono">dechet_isole ≥ {redThreshold}</span>{' '}
                · <strong className="font-medium text-amber-700">Jaune</strong>{' '}
                si 0 tas et {yellowThreshold} à {Math.max(yellowThreshold, redThreshold - 1)}{' '}
                isolés ·{' '}
                <strong className="font-medium text-[#16A34A]">Vert</strong> si
                0 déchet.
              </p>
            </div>

            {/* Options de connexion au backend YOLOv8s */}
            <div className="space-y-2 border-t border-[#E2E8F0] pt-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                <span>Serveur cible :</span>
                <span className="font-mono text-[11px] font-medium text-slate-900">
                  {API_BASE_URL}
                </span>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-slate-600">
                <input
                  type="checkbox"
                  checked={allowFallback}
                  onChange={(e) => setAllowFallback(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
                />
                <span>
                  Basculer en mode démo si le serveur FastAPI est inaccessible
                </span>
              </label>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#DC2626]"
              >
                {errorMessage}
              </div>
            )}
          </div>

          {/* Pied du tiroir */}
          <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] bg-[#FAF9F6] px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isAnalyzing}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isAnalyzing}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-70"
            >
              {isAnalyzing ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  Analyse YOLOv8s en cours…
                </>
              ) : (
                <span>Lancer l’analyse et ajouter</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
