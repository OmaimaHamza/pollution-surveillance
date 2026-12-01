import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { STATUS_CONFIG, WASTE_CLASS_CONFIG } from '../data/marrakechData';
import { CameraPoint } from '../types/surveillance';

interface AnalyticsChartsProps {
  cameras: CameraPoint[];
  selectedCamera: CameraPoint;
  onSelectCamera: (cameraId: string) => void;
}

export function AnalyticsCharts({
  cameras,
  selectedCamera,
  onSelectCamera,
}: AnalyticsChartsProps) {
  const comparisonData = cameras.map((cam) => {
    const shortStreet = cam.district.includes('—')
      ? cam.district.split('—')[1].trim()
      : cam.district;
    return {
      id: cam.id,
      name: cam.name,
      shortName:
        shortStreet.length > 18 ? `${shortStreet.slice(0, 17)}…` : shortStreet,
      district: cam.district,
      dechet_isole: cam.uniqueIsoleCount,
      dechet_non_isole: cam.uniqueNonIsoleCount,
      total: cam.totalUniqueWaste,
      status: cam.status,
      statusLabel: STATUS_CONFIG[cam.status].shortLabel,
      statusHex: STATUS_CONFIG[cam.status].hex,
    };
  });

  const maxTimelineY = Math.max(
    selectedCamera.redThreshold + 1,
    ...selectedCamera.timeline.map(
      (p) => Math.max(p.dechet_isole, p.dechet_non_isole) + 1
    )
  );

  return (
    <section
      aria-label="Analyses temporelles et comparatives des 2 classes YOLOv8s"
      className="grid grid-cols-1 gap-5 lg:grid-cols-2"
    >
      {/* Graphique 1 : Courbe temporelle séparée (dechet_isole & dechet_non_isole) */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Évolution temporelle par classe
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Suivi sur <span className="font-mono">time_sec</span> — {selectedCamera.name}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]"
                aria-hidden="true"
              />
              <span className="font-mono text-[11px]">dechet_isole</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full bg-[#DC2626]"
                aria-hidden="true"
              />
              <span className="font-mono text-[11px]">dechet_non_isole</span>
            </span>
          </div>
        </div>

        <div className="h-[265px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={selectedCamera.timeline}
              margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
            >
              <defs>
                <linearGradient id="isoleFill" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor={WASTE_CLASS_CONFIG.dechet_isole.hex}
                    stopOpacity={0.22}
                  />
                  <stop
                    offset="95%"
                    stopColor={WASTE_CLASS_CONFIG.dechet_isole.hex}
                    stopOpacity={0.01}
                  />
                </linearGradient>
                <linearGradient id="nonIsoleFill" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor={WASTE_CLASS_CONFIG.dechet_non_isole.hex}
                    stopOpacity={0.26}
                  />
                  <stop
                    offset="95%"
                    stopColor={WASTE_CLASS_CONFIG.dechet_non_isole.hex}
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="time_sec"
                tickFormatter={(v) => `${v}s`}
                tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                domain={[0, maxTimelineY]}
                tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                  fontSize: '12px',
                }}
                formatter={(value: unknown, name: unknown) => {
                  const key = String(name);
                  const count = Number(value);
                  if (key === 'dechet_non_isole') {
                    return [`${count}`, 'Déchets non isolés / Tas (Cl. 1)'];
                  }
                  return [`${count}`, 'Déchets isolés (Cl. 0)'];
                }}
                labelFormatter={(label) => `Instant vidéo : ${label}s`}
              />
              <ReferenceLine
                y={selectedCamera.redThreshold}
                stroke="#DC2626"
                strokeDasharray="5 5"
                strokeWidth={1.5}
                label={{
                  value: `Seuil isolés (${selectedCamera.redThreshold})`,
                  position: 'insideTopRight',
                  fill: '#DC2626',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              />
              <Area
                type="monotone"
                dataKey="dechet_isole"
                name="dechet_isole"
                stroke={WASTE_CLASS_CONFIG.dechet_isole.hex}
                strokeWidth={2.25}
                fillOpacity={1}
                fill="url(#isoleFill)"
                activeDot={{
                  r: 4.5,
                  fill: WASTE_CLASS_CONFIG.dechet_isole.hex,
                  stroke: '#FFFFFF',
                  strokeWidth: 2,
                }}
              />
              <Area
                type="monotone"
                dataKey="dechet_non_isole"
                name="dechet_non_isole"
                stroke={WASTE_CLASS_CONFIG.dechet_non_isole.hex}
                strokeWidth={2.25}
                fillOpacity={1}
                fill="url(#nonIsoleFill)"
                activeDot={{
                  r: 4.5,
                  fill: WASTE_CLASS_CONFIG.dechet_non_isole.hex,
                  stroke: '#FFFFFF',
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Graphique 2 : Histogramme comparatif par zone/caméra de Marrakech (2 classes empilées) */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Comparaison par zone et caméra à Marrakech
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Répartition des déchets isolés et tas par secteur (cliquez sur une barre pour sélectionner)
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {cameras.length} secteurs
          </span>
        </div>

        <div className="h-[265px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={comparisonData}
              margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
              onClick={(state) => {
                const activePayload = (
                  state as unknown as {
                    activePayload?: Array<{ payload?: { id?: string } }>;
                  }
                )?.activePayload;
                const camId = activePayload?.[0]?.payload?.id;
                if (camId) {
                  onSelectCamera(camId);
                }
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="shortName"
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
                interval={0}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: '#F8FAFC' }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const row = payload[0].payload as (typeof comparisonData)[number];
                  return (
                    <div className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs shadow-md">
                      <p className="font-semibold text-slate-900">{row.name}</p>
                      <p
                        className="mt-0.5 font-medium"
                        style={{ color: row.statusHex }}
                      >
                        {row.statusLabel} — {STATUS_CONFIG[row.status].label}
                      </p>
                      <div className="mt-2 space-y-1 border-t border-slate-100 pt-1.5 font-mono text-[11px] tabular-nums">
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-slate-600">dechet_isole (Cl. 0)</span>
                          <span className="font-semibold text-amber-600">
                            {row.dechet_isole}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-slate-600">dechet_non_isole (Cl. 1)</span>
                          <span className="font-semibold text-[#DC2626]">
                            {row.dechet_non_isole}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }}
              />
              <Bar
                dataKey="dechet_isole"
                stackId="waste"
                name="Déchets isolés"
                fill={WASTE_CLASS_CONFIG.dechet_isole.hex}
                maxBarSize={46}
                radius={[0, 0, 0, 0]}
                className="cursor-pointer"
              />
              <Bar
                dataKey="dechet_non_isole"
                stackId="waste"
                name="Déchets non isolés / Tas"
                fill={WASTE_CLASS_CONFIG.dechet_non_isole.hex}
                maxBarSize={46}
                radius={[6, 6, 0, 0]}
                className="cursor-pointer"
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
