import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Film,
  MapPin,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import { STATUS_CONFIG } from '../data/marrakechData';
import { CameraPoint } from '../types/surveillance';
import { DetectionPlayer } from './DetectionPlayer';

interface CameraDetailPanelProps {
  camera: CameraPoint;
  onNotifyTeam: (camera: CameraPoint) => void;
}

export function CameraDetailPanel({
  camera,
  onNotifyTeam,
}: CameraDetailPanelProps) {
  const statusInfo = STATUS_CONFIG[camera.status];
  const isNotified = Boolean(camera.notifiedAt);

  // Raison explicite de la classification municipale (2 classes)
  const classificationReason =
    camera.status === 'red'
      ? camera.uniqueNonIsoleCount >= 1
        ? `Alerte déclenchée : ${camera.uniqueNonIsoleCount} tas / déchet non isolé détecté`
        : `Alerte déclenchée : ${camera.uniqueIsoleCount} déchets isolés (seuil ≥ ${camera.redThreshold})`
      : camera.status === 'yellow'
        ? `Zone sous surveillance : 0 tas et ${camera.uniqueIsoleCount} déchet${camera.uniqueIsoleCount > 1 ? 's' : ''} isolé${camera.uniqueIsoleCount > 1 ? 's' : ''}`
        : 'Rue propre : aucun déchet isolé ni tas détecté';

  return (
    <aside className="flex h-full flex-col rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      {/* Identité de la caméra sélectionnée */}
      <div className="border-b border-[#E2E8F0] px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-slate-900">
              {camera.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {camera.district}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {camera.latitude.toFixed(4)}° N, {Math.abs(camera.longitude).toFixed(4)}° O
              </span>
            </div>
          </div>

          {/* Badge d'état coloré sémantique */}
          <div
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${statusInfo.bgClass} ${statusInfo.textClass} ${statusInfo.borderClass}`}
          >
            {camera.status === 'red' && (
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {camera.status === 'yellow' && (
              <span
                className="h-2 w-2 rounded-full bg-[#F59E0B]"
                aria-hidden="true"
              />
            )}
            {camera.status === 'green' && (
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{statusInfo.label}</span>
          </div>
        </div>

        {/* Mode d'acquisition et métadonnées */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#FAF9F6] px-2.5 py-1 font-medium text-slate-700">
            {camera.sourceMode === 'stream' ? (
              <>
                <Radio className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                <span>Caméra Temps Réel (Stream)</span>
              </>
            ) : (
              <>
                <Film className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                <span>Simulation (Vidéo)</span>
              </>
            )}
          </div>

          <span className="text-slate-500">
            Analysée : <span className="text-slate-700">{camera.lastAnalyzedAt}</span>
          </span>
        </div>

        {!camera.isDemoFallback ? (
          <p className="mt-2 text-[11px] font-medium text-[#16A34A]">
            Résultat issu de votre serveur YOLOv8s (.onnx)
          </p>
        ) : camera.fallbackReason ? (
          <p className="mt-2 text-[11px] text-amber-700">
            Mode démo utilisé — {camera.fallbackReason}
          </p>
        ) : null}
      </div>

      {/* Corps : Lecteur vidéo / Détections IA + Métriques 2 classes + Action municipale */}
      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        <DetectionPlayer camera={camera} />

        {/* Métriques distinctes des 2 classes YOLOv8s + Confiance moyenne */}
        <div className="space-y-2">
          <div className="grid grid-cols-3 divide-x divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-[#FAF9F6]">
            {/* Classe 0 : dechet_isole */}
            <div className="px-3.5 py-3">
              <div className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 shrink-0 rounded-full bg-[#F59E0B]"
                  aria-hidden="true"
                />
                <p className="truncate text-[11px] font-medium text-slate-600">
                  Déchets isolés
                </p>
              </div>
              <p className="mt-1 font-mono text-xl font-semibold text-amber-600 tabular-nums">
                {camera.uniqueIsoleCount}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
                Pic : {camera.maxSimultaneousIsole}/frame · Cl. 0
              </p>
            </div>

            {/* Classe 1 : dechet_non_isole */}
            <div className="px-3.5 py-3">
              <div className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 shrink-0 rounded-full bg-[#DC2626]"
                  aria-hidden="true"
                />
                <p className="truncate text-[11px] font-medium text-slate-600">
                  Non isolés / Tas
                </p>
              </div>
              <p
                className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                  camera.uniqueNonIsoleCount >= 1
                    ? 'text-[#DC2626]'
                    : 'text-slate-900'
                }`}
              >
                {camera.uniqueNonIsoleCount}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
                Pic : {camera.maxSimultaneousNonIsole}/frame · Cl. 1
              </p>
            </div>

            {/* Confiance moyenne IA */}
            <div className="px-3.5 py-3">
              <p className="truncate text-[11px] font-medium text-slate-600">
                Confiance IA
              </p>
              <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {camera.avgConfidence.toFixed(1)}%
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                YOLOv8s · 2 classes
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-500">{classificationReason}</p>
        </div>

        {/* Bouton d'action de notification municipale */}
        <div className="space-y-2">
          {isNotified ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-[#16A34A]"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold text-emerald-950">
                    Équipe notifiée
                  </p>
                  <p className="font-mono text-xs text-emerald-800 tabular-nums">
                    Ordre transmis à {camera.notifiedAt}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNotifyTeam(camera)}
                className="rounded-md border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 whitespace-nowrap transition-colors hover:bg-emerald-100"
              >
                Relancer
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNotifyTeam(camera)}
              className={`flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                camera.status === 'red'
                  ? 'bg-[#DC2626] hover:bg-red-700 focus-visible:outline-[#DC2626]'
                  : 'bg-slate-900 hover:bg-slate-800 focus-visible:outline-slate-900'
              }`}
            >
              <BellRing className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Notifier l’équipe de nettoyage municipale</span>
            </button>
          )}

          {camera.sourceMode === 'stream' && camera.streamUrl && (
            <p className="truncate font-mono text-[11px] text-slate-400">
              Source : {camera.streamUrl}
            </p>
          )}
          {camera.sourceMode === 'simulation' && camera.videoFileName && (
            <p className="truncate font-mono text-[11px] text-slate-400">
              Fichier : {camera.videoFileName}
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
