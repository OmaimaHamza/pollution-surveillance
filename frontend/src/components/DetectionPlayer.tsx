import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Pause, Play, RotateCcw, Video } from 'lucide-react';
import { STATUS_CONFIG, WASTE_CLASS_CONFIG } from '../data/marrakechData';
import { CameraPoint, DetectionBox } from '../types/surveillance';

interface DetectionPlayerProps {
  camera: CameraPoint;
}

/**
 * Dessine les boîtes englobantes YOLOv8s (2 classes : dechet_isole / dechet_non_isole)
 * et le compteur incrusté par classe sur un canvas.
 */
function drawYoloOverlays(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  detections: DetectionBox[],
  currentTimeSec: number,
  statusHex: string,
  cameraName: string,
  showBoxes: boolean,
  isLivePlaying: boolean
) {
  const activeBoxes = detections.filter((box) => {
    const start = box.startSec ?? 0;
    const end = box.endSec ?? 9999;
    return currentTimeSec >= start && currentTimeSec <= end;
  });

  const isoleCount = activeBoxes.filter(
    (b) => b.wasteClass === 'dechet_isole'
  ).length;
  const nonIsoleCount = activeBoxes.filter(
    (b) => b.wasteClass === 'dechet_non_isole'
  ).length;

  if (showBoxes) {
    activeBoxes.forEach((box, index) => {
      const boxHex = WASTE_CLASS_CONFIG[box.wasteClass].hex;
      const jitterX = isLivePlaying
        ? Math.sin(currentTimeSec * 4.5 + index * 1.7) * 0.0025
        : 0;
      const jitterY = isLivePlaying
        ? Math.cos(currentTimeSec * 3.8 + index * 2.1) * 0.0025
        : 0;

      const bx = (box.x + jitterX) * width;
      const by = (box.y + jitterY) * height;
      const bw = box.w * width;
      const bh = box.h * height;

      // Remplissage translucide selon la classe (Ambre = isolé, Rouge = non isolé / tas)
      ctx.fillStyle = `${boxHex}26`;
      ctx.fillRect(bx, by, bw, bh);

      ctx.strokeStyle = boxHex;
      ctx.lineWidth = box.classId === 1 ? 2.5 : 2;
      ctx.strokeRect(bx, by, bw, bh);

      // Coins renforcés
      const corner = Math.min(10, bw * 0.25, bh * 0.25);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bx, by + corner);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + corner, by);
      ctx.moveTo(bx + bw - corner, by);
      ctx.lineTo(bx + bw, by);
      ctx.lineTo(bx + bw, by + corner);
      ctx.moveTo(bx, by + bh - corner);
      ctx.lineTo(bx, by + bh);
      ctx.lineTo(bx + corner, by + bh);
      ctx.moveTo(bx + bw - corner, by + bh);
      ctx.lineTo(bx + bw, by + bh);
      ctx.lineTo(bx + bw, by + bh - corner);
      ctx.stroke();

      // Étiquette de classe exacte YOLOv8s + confiance
      const confPct = Math.round(box.confidence * 100);
      const labelText = `#${box.id} ${box.wasteClass} ${confPct}%`;
      ctx.font = '600 11px "JetBrains Mono", monospace';
      const textMetrics = ctx.measureText(labelText);
      const padX = 6;
      const labelW = textMetrics.width + padX * 2;
      const labelH = 19;
      const labelY = by > labelH + 4 ? by - labelH - 2 : by + 2;

      ctx.fillStyle = boxHex;
      ctx.fillRect(bx, labelY, labelW, labelH);

      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(labelText, bx + padX, labelY + 13);
    });
  }

  // Bandeau supérieur incrusté avec compteur distinct des 2 classes
  const counterText =
    activeBoxes.length === 0
      ? 'YOLOv8s · 0 isolé · 0 non isolé'
      : `YOLOv8s · Isolés : ${isoleCount} · Non isolés : ${nonIsoleCount}`;

  ctx.font = '600 12px "JetBrains Mono", monospace';
  const counterW = ctx.measureText(counterText).width + 28;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
  ctx.beginPath();
  ctx.roundRect(12, 12, counterW, 28, 6);
  ctx.fill();

  ctx.fillStyle = statusHex;
  ctx.beginPath();
  ctx.arc(24, 26, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(counterText, 35, 30);

  // Horodatage discret en haut à droite
  const secStr = `${currentTimeSec.toFixed(1).padStart(4, '0')}s`;
  const rightText = `${cameraName.split('—')[0].trim()} · ${secStr}`;
  ctx.font = '500 11px "JetBrains Mono", monospace';
  const rightW = ctx.measureText(rightText).width + 16;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  ctx.roundRect(width - rightW - 12, 12, rightW, 24, 6);
  ctx.fill();

  ctx.fillStyle = '#E2E8F0';
  ctx.fillText(rightText, width - rightW - 4, 28);
}

function drawStreetFallback(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.48);
  skyGrad.addColorStop(0, '#DBEAFE');
  skyGrad.addColorStop(1, '#F8FAFC');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h * 0.48);

  ctx.fillStyle = '#D99B78';
  ctx.fillRect(0, h * 0.24, w * 0.34, h * 0.28);
  ctx.fillStyle = '#C98965';
  ctx.fillRect(w * 0.66, h * 0.2, w * 0.34, h * 0.32);

  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(0, h * 0.48, w, h * 0.52);
  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.moveTo(w * 0.56, h * 0.48);
  ctx.lineTo(w, h * 0.48);
  ctx.lineTo(w, h);
  ctx.lineTo(w * 0.42, h);
  ctx.closePath();
  ctx.fill();
}

export function DetectionPlayer({ camera }: DetectionPlayerProps) {
  const hasRealVideo = Boolean(camera.annotatedVideoUrl);
  const [viewMode, setViewMode] = useState<'video' | 'canvas'>(
    hasRealVideo ? 'video' : 'canvas'
  );
  const [showBoxes, setShowBoxes] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [simTime, setSimTime] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const [imageReady, setImageReady] = useState(false);

  const statusHex = STATUS_CONFIG[camera.status].hex;

  useEffect(() => {
    setViewMode(camera.annotatedVideoUrl ? 'video' : 'canvas');
    setSimTime(0);
    setIsPlaying(true);
  }, [camera.id, camera.annotatedVideoUrl]);

  useEffect(() => {
    setImageReady(false);
    loadedImageRef.current = null;
    if (!camera.previewImageUrl) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      loadedImageRef.current = img;
      setImageReady(true);
    };
    img.onerror = () => {
      loadedImageRef.current = null;
      setImageReady(false);
    };
    img.src = camera.previewImageUrl;
  }, [camera.previewImageUrl]);

  useEffect(() => {
    if (viewMode !== 'canvas') return;

    let animId = 0;
    let lastTs = performance.now();
    let localTime = simTime;

    const renderFrame = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;

      if (isPlaying) {
        localTime = (localTime + dt) % Math.max(1, camera.durationSec);
        setSimTime(localTime);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          if (loadedImageRef.current && imageReady) {
            ctx.drawImage(loadedImageRef.current, 0, 0, w, h);
          } else {
            drawStreetFallback(ctx, w, h);
          }

          drawYoloOverlays(
            ctx,
            w,
            h,
            camera.detections,
            localTime,
            statusHex,
            camera.name,
            showBoxes,
            isPlaying
          );
        }
      }

      animId = requestAnimationFrame(renderFrame);
    };

    animId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(animId);
  }, [
    viewMode,
    isPlaying,
    imageReady,
    camera.detections,
    camera.durationSec,
    camera.name,
    statusHex,
    showBoxes,
  ]);

  useEffect(() => {
    if (viewMode !== 'video' || !hasRealVideo || !camera.isDemoFallback) return;

    let animId = 0;
    const renderOverlay = () => {
      const canvas = overlayCanvasRef.current;
      const video = videoRef.current;
      if (canvas && video) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          drawYoloOverlays(
            ctx,
            canvas.width,
            canvas.height,
            camera.detections,
            video.currentTime || 0,
            statusHex,
            camera.name,
            showBoxes,
            !video.paused
          );
        }
      }
      animId = requestAnimationFrame(renderOverlay);
    };

    animId = requestAnimationFrame(renderOverlay);
    return () => cancelAnimationFrame(animId);
  }, [
    viewMode,
    hasRealVideo,
    camera.isDemoFallback,
    camera.detections,
    camera.name,
    statusHex,
    showBoxes,
  ]);

  const handleScrub = (nextSec: number) => {
    setSimTime(nextSec);
    if (!isPlaying && canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        if (loadedImageRef.current && imageReady) {
          ctx.drawImage(
            loadedImageRef.current,
            0,
            0,
            canvasRef.current.width,
            canvasRef.current.height
          );
        } else {
          drawStreetFallback(ctx, canvasRef.current.width, canvasRef.current.height);
        }
        drawYoloOverlays(
          ctx,
          canvasRef.current.width,
          canvasRef.current.height,
          camera.detections,
          nextSec,
          statusHex,
          camera.name,
          showBoxes,
          false
        );
      }
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Barre de bascule entre lecteur HTML5 vidéo et aperçu détection Canvas */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          role="group"
          aria-label="Mode d'affichage vidéo"
        >
          <button
            type="button"
            onClick={() => setViewMode('canvas')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
              viewMode === 'canvas'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Aperçu IA (Canvas)
          </button>
          <button
            type="button"
            onClick={() => setViewMode('video')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
              viewMode === 'video'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Lecteur Vidéo HTML5
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowBoxes((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50"
        >
          {showBoxes ? (
            <>
              <EyeOff className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              Masquer boîtes IA
            </>
          ) : (
            <>
              <Eye className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              Afficher boîtes IA
            </>
          )}
        </button>
      </div>

      {/* Zone de rendu 16:9 */}
      <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-[#E2E8F0] bg-slate-950">
        {viewMode === 'video' ? (
          hasRealVideo ? (
            <>
              <video
                ref={videoRef}
                key={camera.annotatedVideoUrl}
                src={camera.annotatedVideoUrl}
                controls
                autoPlay
                muted
                loop
                playsInline
                className="h-full w-full object-cover"
              />
              {camera.isDemoFallback && (
                <canvas
                  ref={overlayCanvasRef}
                  width={960}
                  height={540}
                  className="pointer-events-none absolute inset-0 h-full w-full"
                />
              )}
            </>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-slate-900 px-6 text-center text-white">
              <Video className="h-8 w-8 text-slate-400" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium">
                Aucune vidéo annotée backend disponible pour ce point
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                Connectez le serveur FastAPI YOLOv8s ou importez un fichier local (.mp4, .avi, .mov), ou consultez l’aperçu des détections 2 classes sur canvas.
              </p>
              <button
                type="button"
                onClick={() => setViewMode('canvas')}
                className="mt-4 rounded-md bg-white px-3.5 py-1.5 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-100"
              >
                Afficher l’aperçu de détection simulé
              </button>
            </div>
          )
        ) : (
          <canvas
            ref={canvasRef}
            width={960}
            height={540}
            aria-label={`Aperçu des détections YOLOv8s 2 classes pour ${camera.name}`}
            className="h-full w-full object-cover"
          />
        )}
      </div>

      {/* Légende concise des 2 classes YOLOv8s + contrôles Canvas */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-xs bg-[#F59E0B]"
              aria-hidden="true"
            />
            <span className="font-mono text-slate-700">dechet_isole</span>
            <span>(Classe 0)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-xs bg-[#DC2626]"
              aria-hidden="true"
            />
            <span className="font-mono text-slate-700">dechet_non_isole</span>
            <span>(Classe 1 · Tas)</span>
          </span>
        </div>
      </div>

      {viewMode === 'canvas' && (
        <div className="flex items-center gap-3 rounded-lg border border-[#E2E8F0] bg-[#FAF9F6] px-3 py-2">
          <button
            type="button"
            onClick={() => setIsPlaying((prev) => !prev)}
            aria-label={isPlaying ? 'Mettre en pause' : 'Lire la simulation'}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-slate-800 transition-colors hover:bg-slate-100"
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleScrub(0)}
            aria-label="Recommencer la séquence"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <input
            type="range"
            min={0}
            max={camera.durationSec}
            step={0.5}
            value={Math.min(camera.durationSec, simTime)}
            onChange={(e) => handleScrub(Number(e.target.value))}
            aria-label="Progression de la séquence vidéo"
            className="h-1.5 flex-1 cursor-pointer accent-slate-900"
          />

          <span className="font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
            {simTime.toFixed(0).padStart(2, '0')}s / {camera.durationSec}s
          </span>
        </div>
      )}
    </div>
  );
}
