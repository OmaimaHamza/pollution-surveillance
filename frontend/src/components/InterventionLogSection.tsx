import { CheckCircle2, ClipboardList } from 'lucide-react';
import { STATUS_CONFIG } from '../data/marrakechData';
import { InterventionLog } from '../types/surveillance';

interface InterventionLogSectionProps {
  logs: InterventionLog[];
  onSelectCamera: (cameraId: string) => void;
}

export function InterventionLogSection({
  logs,
  onSelectCamera,
}: InterventionLogSectionProps) {
  return (
    <section
      aria-label="Journal des interventions municipales"
      className="rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Journal d’interventions municipales
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Historique des notifications envoyées aux équipes de collecte de Marrakech
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500 tabular-nums">
          {logs.length} {logs.length > 1 ? 'ordres émis' : 'ordre émis'}
        </span>
      </div>

      {logs.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
          <ClipboardList className="h-7 w-7 text-slate-300" aria-hidden="true" />
          <p className="mt-2.5 text-sm font-medium text-slate-700">
            Aucune équipe notifiée pour le moment
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            Sélectionnez une caméra en zone Rouge ou Jaune puis cliquez sur « Notifier l’équipe de nettoyage municipale » pour enregistrer une demande d’intervention.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#FAF9F6] text-xs font-medium text-slate-500">
                <th className="px-5 py-2.5">Horodatage</th>
                <th className="px-5 py-2.5">Point de surveillance</th>
                <th className="px-5 py-2.5">Quartier</th>
                <th className="px-5 py-2.5">Brigade assignée</th>
                <th className="px-5 py-2.5 text-right">Déchets</th>
                <th className="px-5 py-2.5 text-right">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {logs.map((entry) => {
                const statusInfo = STATUS_CONFIG[entry.statusAtDispatch];
                return (
                  <tr
                    key={entry.id}
                    onClick={() => onSelectCamera(entry.cameraId)}
                    className="cursor-pointer transition-colors hover:bg-slate-50"
                  >
                    <td className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {entry.dispatchedAt}
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {entry.cameraName}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      {entry.district}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-700">
                      {entry.teamUnit}
                    </td>
                    <td
                      className="px-5 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap"
                      style={{ color: statusInfo.hex }}
                    >
                      {entry.isoleCount} isolé{entry.isoleCount > 1 ? 's' : ''} ·{' '}
                      {entry.nonIsoleCount} tas
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#16A34A]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {entry.dispatchState}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
