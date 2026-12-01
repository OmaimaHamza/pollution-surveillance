import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import {
  MapContainer,
  Marker,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import { Crosshair, Plus, X } from 'lucide-react';
import {
  MARRAKECH_CENTER,
  MARRAKECH_DEFAULT_ZOOM,
  STATUS_CONFIG,
} from '../data/marrakechData';
import { CameraPoint, PollutionStatus } from '../types/surveillance';

interface MarrakechMapProps {
  cameras: CameraPoint[];
  selectedCameraId: string;
  statusFilter: PollutionStatus | 'all';
  pickedCoords: { lat: number; lng: number } | null;
  onSelectCamera: (cameraId: string) => void;
  onPickCoordinates: (coords: { lat: number; lng: number } | null) => void;
  onOpenAddWithCoords: (coords: { lat: number; lng: number }) => void;
}

type TileStyle = 'positron' | 'osm';

function createCameraDivIcon(camera: CameraPoint, isSelected: boolean): L.DivIcon {
  const color = STATUS_CONFIG[camera.status].hex;
  const pulseHtml =
    camera.status === 'red' ? '<span class="nadhafa-marker-pulse"></span>' : '';
  const selectedClass = isSelected ? ' is-selected' : '';

  return L.divIcon({
    className: 'nadhafa-marker-wrapper',
    html: `
      <div class="nadhafa-marker-pin${selectedClass}" style="background-color: ${color};">
        ${pulseHtml}
        <span style="position: relative; z-index: 2;">${camera.totalUniqueWaste}</span>
      </div>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    tooltipAnchor: [0, -18],
  });
}

function createPickedPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'nadhafa-marker-wrapper',
    html: `
      <div style="
        width: 22px;
        height: 22px;
        border-radius: 9999px;
        background-color: #0F172A;
        border: 3px solid #FFFFFF;
        box-shadow: 0 3px 10px rgba(15, 23, 42, 0.35);
      "></div>
    `,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    tooltipAnchor: [0, -14],
  });
}

function MapClickHandler({
  onPick,
}: {
  onPick: (coords: { lat: number; lng: number }) => void;
}) {
  useMapEvents({
    click(e) {
      onPick({
        lat: Number(e.latlng.lat.toFixed(5)),
        lng: Number(e.latlng.lng.toFixed(5)),
      });
    },
  });
  return null;
}

function MapFocusController({
  selectedCamera,
}: {
  selectedCamera: CameraPoint | undefined;
}) {
  const map = useMap();

  useEffect(() => {
    if (!selectedCamera) return;
    const currentZoom = map.getZoom();
    map.flyTo(
      [selectedCamera.latitude, selectedCamera.longitude],
      Math.max(currentZoom, 13),
      {
        duration: 0.65,
      }
    );
  }, [map, selectedCamera?.id, selectedCamera?.latitude, selectedCamera?.longitude]);

  return null;
}

export function MarrakechMap({
  cameras,
  selectedCameraId,
  statusFilter,
  pickedCoords,
  onSelectCamera,
  onPickCoordinates,
  onOpenAddWithCoords,
}: MarrakechMapProps) {
  const [tileStyle, setTileStyle] = useState<TileStyle>('positron');

  const visibleCameras = useMemo(() => {
    if (statusFilter === 'all') return cameras;
    return cameras.filter((cam) => cam.status === statusFilter);
  }, [cameras, statusFilter]);

  const selectedCamera = useMemo(
    () => cameras.find((c) => c.id === selectedCameraId),
    [cameras, selectedCameraId]
  );

  const pickedPinIcon = useMemo(() => createPickedPinIcon(), []);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      {/* En-tête de la carte */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Carte géospatiale de Marrakech
          </h2>
          <p className="text-xs text-slate-500">
            Cliquez sur un marqueur pour inspecter le flux, ou sur la carte pour capturer des coordonnées GPS
          </p>
        </div>

        {/* Sélecteur de fond de carte clair */}
        <div
          className="flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          role="group"
          aria-label="Fond de carte"
        >
          <button
            type="button"
            onClick={() => setTileStyle('positron')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
              tileStyle === 'positron'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            CartoDB Clair
          </button>
          <button
            type="button"
            onClick={() => setTileStyle('osm')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
              tileStyle === 'osm'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            OpenStreetMap
          </button>
        </div>
      </div>

      {/* Barre contextuelle lors de la capture de coordonnées GPS sur la carte */}
      {pickedCoords && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] bg-slate-50 px-5 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-slate-700">
            <Crosshair className="h-3.5 w-3.5 shrink-0 text-slate-900" aria-hidden="true" />
            <span>Coordonnées capturées :</span>
            <span className="font-mono font-medium text-slate-900 tabular-nums">
              {pickedCoords.lat.toFixed(5)}, {pickedCoords.lng.toFixed(5)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenAddWithCoords(pickedCoords)}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Placer une caméra ici
            </button>
            <button
              type="button"
              onClick={() => onPickCoordinates(null)}
              aria-label="Effacer le point GPS capturé"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Conteneur Leaflet */}
      <div className="relative min-h-[430px] flex-1 lg:min-h-[520px]">
        <MapContainer
          center={MARRAKECH_CENTER}
          zoom={MARRAKECH_DEFAULT_ZOOM}
          scrollWheelZoom={true}
          className="h-full w-full min-h-[430px] lg:min-h-[520px]"
        >
          {tileStyle === 'positron' ? (
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
              url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
            />
          ) : (
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          )}

          <MapClickHandler onPick={onPickCoordinates} />
          <MapFocusController selectedCamera={selectedCamera} />

          {visibleCameras.map((camera) => {
            const isSelected = camera.id === selectedCameraId;
            const statusInfo = STATUS_CONFIG[camera.status];

            return (
              <Marker
                key={camera.id}
                position={[camera.latitude, camera.longitude]}
                icon={createCameraDivIcon(camera, isSelected)}
                eventHandlers={{
                  click: (e) => {
                    L.DomEvent.stopPropagation(e);
                    onSelectCamera(camera.id);
                  },
                }}
              >
                <Tooltip
                  direction="top"
                  offset={[0, -4]}
                  className="nadhafa-tooltip"
                >
                  <div className="font-medium">{camera.name}</div>
                  <div className="mt-0.5 text-[11px] text-slate-300">
                    {statusInfo.label} · {camera.uniqueIsoleCount} isolé
                    {camera.uniqueIsoleCount > 1 ? 's' : ''} ·{' '}
                    {camera.uniqueNonIsoleCount} non isolé
                    {camera.uniqueNonIsoleCount > 1 ? 's' : ''}
                  </div>
                </Tooltip>
              </Marker>
            );
          })}

          {pickedCoords && (
            <Marker
              position={[pickedCoords.lat, pickedCoords.lng]}
              icon={pickedPinIcon}
            >
              <Tooltip
                direction="top"
                offset={[0, -4]}
                className="nadhafa-tooltip"
              >
                Nouveau point ({pickedCoords.lat.toFixed(4)},{' '}
                {pickedCoords.lng.toFixed(4)})
              </Tooltip>
            </Marker>
          )}
        </MapContainer>
      </div>

      {/* Légende institutionnelle claire en bas de la carte */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E8F0] bg-white px-5 py-3 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-3 w-3 rounded-full bg-[#DC2626]"
              aria-hidden="true"
            />
            <span>
              <strong className="font-semibold text-slate-800">Rouge</strong> — ≥ 1 tas ou ≥ 4 isolés
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-3 w-3 rounded-full bg-[#F59E0B]"
              aria-hidden="true"
            />
            <span>
              <strong className="font-semibold text-slate-800">Jaune</strong> — 1 à 3 isolés (0 tas)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-3 w-3 rounded-full bg-[#16A34A]"
              aria-hidden="true"
            />
            <span>
              <strong className="font-semibold text-slate-800">Vert</strong> — Propre (0 déchet)
            </span>
          </div>
        </div>

        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
          {visibleCameras.length} / {cameras.length} affichées
        </span>
      </div>
    </div>
  );
}
