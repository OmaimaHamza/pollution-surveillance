import { useMemo, useState } from 'react';
import { Loader2, Plus, SlidersHorizontal, X } from 'lucide-react';
import { AddCameraModal } from './components/AddCameraModal';
import { AnalyticsCharts } from './components/AnalyticsCharts';
import { CameraDetailPanel } from './components/CameraDetailPanel';
import { InterventionLogSection } from './components/InterventionLogSection';
import { KpiBar } from './components/KpiBar';
import { MarrakechMap } from './components/MarrakechMap';
import { INITIAL_CAMERAS, MARRAKECH_DISTRICTS } from './data/marrakechData';
import {
  API_BASE_URL,
  BackendHealthResult,
  setApiBaseUrl,
  testBackendConnection,
} from './services/wasteApiService';
import {
  CameraPoint,
  InterventionLog,
  PollutionStatus,
} from './types/surveillance';

function formatTimestampFr(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${day}/${month}/${year} · ${hh}:${mm}:${ss}`;
}

export default function App() {
  const [cameras, setCameras] = useState<CameraPoint[]>(INITIAL_CAMERAS);
  const [selectedCameraId, setSelectedCameraId] = useState<string>(
    INITIAL_CAMERAS[0].id
  );
  const [statusFilter, setStatusFilter] = useState<PollutionStatus | 'all'>(
    'all'
  );
  const [pickedCoords, setPickedCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [modalInitialCoords, setModalInitialCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [interventionLogs, setInterventionLogs] = useState<InterventionLog[]>(
    []
  );

  // Configuration et test de connexion du backend Python YOLOv8s / ONNX
  const [isApiConfigOpen, setIsApiConfigOpen] = useState(false);
  const [apiUrlInput, setApiUrlInput] = useState(API_BASE_URL);
  const [isTestingApi, setIsTestingApi] = useState(false);
  const [apiHealth, setApiHealth] = useState<BackendHealthResult | null>(null);

  const selectedCamera = useMemo(() => {
    return (
      cameras.find((c) => c.id === selectedCameraId) ?? cameras[0]
    );
  }, [cameras, selectedCameraId]);

  const handleOpenAddModal = (coords: { lat: number; lng: number } | null) => {
    setModalInitialCoords(coords);
    setIsAddModalOpen(true);
  };

  const handleCameraAdded = (newCamera: CameraPoint) => {
    setCameras((prev) => [newCamera, ...prev]);
    setSelectedCameraId(newCamera.id);
    setStatusFilter('all');
    setPickedCoords(null);
  };

  const handleNotifyTeam = (camera: CameraPoint) => {
    const now = new Date();
    const formatted = formatTimestampFr(now);
    const shortTime = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

    const matchedDistrict = MARRAKECH_DISTRICTS.find(
      (d) => d.label === camera.district
    );
    const teamUnit =
      matchedDistrict?.defaultTeam ?? 'Brigade Propreté Marrakech Centre';

    setCameras((prev) =>
      prev.map((c) =>
        c.id === camera.id ? { ...c, notifiedAt: shortTime } : c
      )
    );

    const newLog: InterventionLog = {
      id: `log-${Date.now()}`,
      cameraId: camera.id,
      cameraName: camera.name,
      district: camera.district,
      statusAtDispatch: camera.status,
      isoleCount: camera.uniqueIsoleCount,
      nonIsoleCount: camera.uniqueNonIsoleCount,
      dispatchedAt: formatted,
      teamUnit,
      dispatchState: 'Équipe notifiée',
    };

    setInterventionLogs((prev) => [newLog, ...prev]);
  };

  const handleSaveAndTestApiUrl = async () => {
    setApiBaseUrl(apiUrlInput);
    setIsTestingApi(true);
    const res = await testBackendConnection(apiUrlInput);
    setApiHealth(res);
    setIsTestingApi(false);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-slate-900">
      {/* En-tête institutionnel */}
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-4 lg:px-8">
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
              Nadhafa.AI — Surveillance Municipale des Déchets
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              Supervision géospatiale par IA — Municipalité de Marrakech
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsApiConfigOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-slate-50"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Serveur YOLOv8</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenAddModal(pickedCoords)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 sm:text-sm"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Ajouter une caméra / simulation</span>
            </button>
          </div>
        </div>

        {/* Panneau de configuration et diagnostic du backend FastAPI YOLOv8s */}
        {isApiConfigOpen && (
          <div className="border-t border-[#E2E8F0] bg-[#FAF9F6]">
            <div className="mx-auto max-w-[1440px] space-y-2.5 px-5 py-3.5 lg:px-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <label
                    htmlFor="api-base-url-input"
                    className="font-medium text-slate-700"
                  >
                    URL API FastAPI (YOLOv8s .onnx) :
                  </label>
                  <input
                    id="api-base-url-input"
                    type="url"
                    value={apiUrlInput}
                    onChange={(e) => {
                      setApiUrlInput(e.target.value);
                      setApiHealth(null);
                    }}
                    placeholder="https://votre-tunnel.trycloudflare.com ou http://127.0.0.1:8000"
                    className="w-80 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveAndTestApiUrl}
                    disabled={isTestingApi}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
                  >
                    {isTestingApi && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    )}
                    <span>Enregistrer et tester</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsApiConfigOpen(false)}
                  aria-label="Fermer la configuration API"
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {apiHealth && (
                <p
                  className={`text-xs font-medium ${
                    apiHealth.ok ? 'text-[#16A34A]' : 'text-[#DC2626]'
                  }`}
                >
                  {apiHealth.message}
                </p>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Contenu principal — 4 blocs structurés */}
      <main className="mx-auto max-w-[1440px] space-y-6 px-5 py-6 lg:px-8">
        {/* Bloc 1 : Barre d'indicateurs KPIs globaux */}
        <KpiBar
          cameras={cameras}
          statusFilter={statusFilter}
          onFilterChange={setStatusFilter}
        />

        {/* Bloc 2 (Gauche) & Bloc 3 (Droite) : Carte Marrakech + Détail caméra */}
        <section
          aria-label="Supervision cartographique et flux caméra"
          className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12"
        >
          <div className="lg:col-span-7">
            <MarrakechMap
              cameras={cameras}
              selectedCameraId={selectedCamera.id}
              statusFilter={statusFilter}
              pickedCoords={pickedCoords}
              onSelectCamera={setSelectedCameraId}
              onPickCoordinates={setPickedCoords}
              onOpenAddWithCoords={(coords) => handleOpenAddModal(coords)}
            />
          </div>

          <div className="lg:col-span-5">
            <CameraDetailPanel
              camera={selectedCamera}
              onNotifyTeam={handleNotifyTeam}
            />
          </div>
        </section>

        {/* Bloc 4 : Graphiques analytiques (Recharts) */}
        <AnalyticsCharts
          cameras={cameras}
          selectedCamera={selectedCamera}
          onSelectCamera={setSelectedCameraId}
        />

        {/* Journal des interventions municipales */}
        <InterventionLogSection
          logs={interventionLogs}
          onSelectCamera={setSelectedCameraId}
        />
      </main>

      {/* Tiroir modal d'ajout de caméra (Stream réel ou Simulation vidéo) */}
      <AddCameraModal
        isOpen={isAddModalOpen}
        cameraCount={cameras.length}
        initialCoords={modalInitialCoords}
        onClose={() => setIsAddModalOpen(false)}
        onCameraAdded={handleCameraAdded}
      />
    </div>
  );
}
