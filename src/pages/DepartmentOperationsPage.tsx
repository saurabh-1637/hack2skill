import { useMemo, useState } from 'react';
import { Building2, Clock, Play, Wrench } from 'lucide-react';
import {
  DEPARTMENTS,
  type CampusIssue,
  type DepartmentConfig,
  type DepartmentName,
  type IssueStatus,
} from '../types/campus';
import { computeDepartmentStats, computeIssueSlaStatus } from '../utils/analytics';
import { DataOriginLabel, PriorityLabel, StatusLabel } from '../components/StatusIndicator';

interface DepartmentOperationsPageProps {
  issues: CampusIssue[];
  departments: DepartmentConfig[];
  onSelectIssue: (issue: CampusIssue) => void;
  onQuickTransition: (params: {
    issue: CampusIssue;
    nextStatus: IssueStatus;
    nextDepartment: DepartmentName;
    resolutionNotes: string;
  }) => Promise<void>;
}

export function DepartmentOperationsPage({
  issues,
  departments,
  onSelectIssue,
  onQuickTransition,
}: DepartmentOperationsPageProps) {
  const [selectedDept, setSelectedDept] = useState<DepartmentName>('IT Support');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [transitionError, setTransitionError] = useState<string | null>(null);

  const stats = useMemo(
    () => computeDepartmentStats(issues, departments),
    [issues, departments]
  );

  const activeStat = stats.find((s) => s.department === selectedDept) ?? stats[0];
  const activeConfig = departments.find((d) => d.name === selectedDept);

  const deptIssues = useMemo(() => {
    return issues
      .filter((i) => i.assignedDepartment === selectedDept)
      .sort((a, b) => b.priorityScore - a.priorityScore);
  }, [issues, selectedDept]);

  async function handleStartWork(issue: CampusIssue) {
    setBusyId(issue.id);
    setTransitionError(null);
    try {
      await onQuickTransition({
        issue,
        nextStatus: 'In Progress',
        nextDepartment: issue.assignedDepartment,
        resolutionNotes:
          issue.resolutionNotes || 'Technician dispatched and actively investigating.',
      });
    } catch (err) {
      setTransitionError(
        err instanceof Error ? err.message : 'Unable to start work on this issue.'
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {transitionError && (
        <div
          role="alert"
          className="neo-surface border border-rose-200 rounded-2xl px-5 py-3 text-xs font-medium text-rose-800"
        >
          {transitionError}
        </div>
      )}

      <div className="neo-surface rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Department Operational Workspaces
          </h2>
          <p className="text-xs text-slate-600">
            Open demonstration workspace view without role-based auth locks. Select a department to manage its live queue.
          </p>
        </div>
      </div>

      {/* Department Selector Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {DEPARTMENTS.map((deptName) => {
          const stat = stats.find((s) => s.department === deptName);
          const isSelected = selectedDept === deptName;
          return (
            <button
              key={deptName}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelectedDept(deptName)}
              className={`rounded-2xl p-3.5 text-left transition-all cursor-pointer ${
                isSelected ? 'neo-btn-primary text-white' : 'neo-surface hover:bg-white'
              }`}
            >
              <p className="text-xs font-semibold truncate">{deptName}</p>
              <div
                className={`mt-2 flex items-center justify-between text-[11px] font-mono-data ${
                  isSelected ? 'text-indigo-100' : 'text-slate-500'
                }`}
              >
                <span>{stat?.openTotal ?? 0} open</span>
                <span>{stat?.resolutionRate ?? 0}% done</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Department KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="neo-surface rounded-2xl p-4 space-y-1">
          <p className="text-xs text-slate-500">Pending Workload</p>
          <p className="text-2xl font-display font-bold font-mono-data text-indigo-700">
            {activeStat?.pending ?? 0}
          </p>
          <p className="text-[11px] text-slate-500">Awaiting active start</p>
        </div>

        <div className="neo-surface rounded-2xl p-4 space-y-1">
          <p className="text-xs text-slate-500">Work In Progress</p>
          <p className="text-2xl font-display font-bold font-mono-data text-amber-700">
            {activeStat?.inProgress ?? 0}
          </p>
          <p className="text-[11px] text-slate-500">Technicians on site</p>
        </div>

        <div className="neo-surface rounded-2xl p-4 space-y-1">
          <p className="text-xs text-slate-500">Resolution Rate</p>
          <p className="text-2xl font-display font-bold font-mono-data text-emerald-700">
            {activeStat?.resolutionRate ?? 0}%
          </p>
          <p className="text-[11px] text-slate-500">
            {activeStat?.resolved ?? 0} of {activeStat?.total ?? 0} closed/resolved
          </p>
        </div>

        <div className="neo-surface rounded-2xl p-4 space-y-1">
          <p className="text-xs text-slate-500">Department SLA Target</p>
          <p className="text-2xl font-display font-bold font-mono-data text-slate-900">
            {activeStat?.slaHours ?? 12}h
          </p>
          <p className="text-[11px] text-slate-500 truncate">
            {activeConfig?.leadTitle ?? 'Department Duty Lead'}
          </p>
        </div>
      </div>

      {/* Department Queue */}
      <section className="neo-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-600" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              {selectedDept} Assigned Queue ({deptIssues.length})
            </h3>
          </div>
          {activeConfig?.coverageAreas && (
            <p className="text-xs text-slate-500">
              Scope: {activeConfig.coverageAreas.join(' · ')}
            </p>
          )}
        </div>

        {deptIssues.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            No issues are currently assigned to {selectedDept}.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {deptIssues.map((issue) => {
              const sla = computeIssueSlaStatus(issue, activeStat?.slaHours ?? 12);
              return (
              <div
                key={issue.id}
                className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span className="font-mono-data">{issue.id}</span>
                    <span aria-hidden="true">·</span>
                    <DataOriginLabel origin={issue.dataOrigin} />
                    <span aria-hidden="true">·</span>
                    <span>{issue.location}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono-data">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {new Date(issue.createdAt).toLocaleDateString()}
                    </span>
                    {sla.isOpen && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-mono-data font-semibold ${
                            sla.breached ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {sla.breached
                            ? `Over SLA (${sla.ageHours}h / ${sla.slaHours}h)`
                            : `${sla.hoursRemaining}h SLA left`}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{issue.title}</p>
                  <p className="text-xs text-slate-600 line-clamp-2">{issue.aiRecommendation}</p>
                  {issue.resolutionNotes && (
                    <p className="text-xs text-slate-700 font-medium">
                      Latest note: {issue.resolutionNotes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <PriorityLabel priority={issue.priority} score={issue.priorityScore} />
                  <StatusLabel status={issue.status} />

                  {(issue.status === 'Submitted' ||
                    issue.status === 'Under Review' ||
                    issue.status === 'Assigned') && (
                    <button
                      type="button"
                      disabled={busyId === issue.id}
                      onClick={() => handleStartWork(issue)}
                      className="neo-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-indigo-700 cursor-pointer disabled:opacity-60"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{busyId === issue.id ? 'Updating...' : 'Start Work'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectIssue(issue)}
                    className="neo-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Manage</span>
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
