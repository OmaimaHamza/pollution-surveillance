import { CameraPoint, PollutionStatus } from '../types/surveillance';

interface KpiBarProps {
  cameras: CameraPoint[];
  statusFilter: PollutionStatus | 'all';
  onFilterChange: (filter: PollutionStatus | 'all') => void;
}

export function KpiBar({ cameras, statusFilter, onFilterChange }: KpiBarProps) {
  const totalCameras = cameras.length;
  const redCount = cameras.filter((c) => c.status === 'red').length;
  const yellowCount = cameras.filter((c) => c.status === 'yellow').length;
  const greenCount = cameras.filter((c) => c.status === 'green').length;
  const totalIsole = cameras.reduce((acc, c) => acc + c.uniqueIsoleCount, 0);
  const totalNonIsole = cameras.reduce((acc, c) => acc + c.uniqueNonIsoleCount, 0);
  const totalWaste = totalIsole + totalNonIsole;

  const toggleFilter = (target: PollutionStatus | 'all') => {
    if (statusFilter === target) {
      onFilterChange('all');
    } else {
      onFilterChange(target);
    }
  };

  return (
    <section aria-label="Indicateurs globaux de propreté">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {/* KPI 1 : Total caméras actives */}
        <button
          type="button"
          onClick={() => onFilterChange('all')}
          className={`flex flex-col justify-between rounded-xl border bg-white p-4 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
            statusFilter === 'all'
              ? 'border-slate-900 shadow-[0_1px_3px_rgba(15,23,42,0.08)]'
              : 'border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300'
          }`}
        >
          <span className="text-xs font-medium text-slate-500">
            Caméras actives
          </span>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {totalCameras}
            </span>
            <span className="text-xs text-slate-500">Marrakech</span>
          </div>
        </button>

        {/* KPI 2 : Zones Rouges */}
        <button
          type="button"
          onClick={() => toggleFilter('red')}
          className={`flex flex-col justify-between rounded-xl border bg-white p-4 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC2626] ${
            statusFilter === 'red'
              ? 'border-[#DC2626] ring-1 ring-[#DC2626]/20 shadow-[0_1px_3px_rgba(220,38,38,0.12)]'
              : 'border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-red-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Zones Rouges
            </span>
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#DC2626]"
              aria-hidden="true"
            />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tracking-tight text-[#DC2626] tabular-nums">
              {redCount}
            </span>
            <span className="text-xs font-medium text-[#DC2626]">
              Alertes urgentes
            </span>
          </div>
        </button>

        {/* KPI 3 : Zones Jaunes */}
        <button
          type="button"
          onClick={() => toggleFilter('yellow')}
          className={`flex flex-col justify-between rounded-xl border bg-white p-4 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B] ${
            statusFilter === 'yellow'
              ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/25 shadow-[0_1px_3px_rgba(245,158,11,0.14)]'
              : 'border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Zones Jaunes
            </span>
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#F59E0B]"
              aria-hidden="true"
            />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tracking-tight text-amber-600 tabular-nums">
              {yellowCount}
            </span>
            <span className="text-xs font-medium text-amber-700">
              Surveillance
            </span>
          </div>
        </button>

        {/* KPI 4 : Zones Vertes */}
        <button
          type="button"
          onClick={() => toggleFilter('green')}
          className={`flex flex-col justify-between rounded-xl border bg-white p-4 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16A34A] ${
            statusFilter === 'green'
              ? 'border-[#16A34A] ring-1 ring-[#16A34A]/20 shadow-[0_1px_3px_rgba(22,163,74,0.12)]'
              : 'border-[#E2E8F0] shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Zones Vertes
            </span>
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#16A34A]"
              aria-hidden="true"
            />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tracking-tight text-[#16A34A] tabular-nums">
              {greenCount}
            </span>
            <span className="text-xs font-medium text-[#16A34A]">
              Rues propres
            </span>
          </div>
        </button>

        {/* KPI 5 : Total des déchets repérés (2 classes) */}
        <div className="col-span-2 flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:col-span-1">
          <span className="text-xs font-medium text-slate-500">
            Déchets repérés (ville)
          </span>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {totalWaste}
            </span>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
              {totalIsole} isolés · {totalNonIsole} tas
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
