import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Clock, Layers, MapPin, PlusCircle } from 'lucide-react';
import type {
  ActiveView,
  CampusIssue,
  DepartmentConfig,
  IssueHistoryEntry,
} from '../types/campus';
import {
  computeCampusMetrics,
  computeCategoryBreakdown,
  computeDailyTrends,
  computeDepartmentStats,
  computeLocationHotspots,
} from '../utils/analytics';
import { DataOriginLabel, PriorityLabel, StatusLabel } from '../components/StatusIndicator';

interface OverviewPageProps {
  issues: CampusIssue[];
  departments: DepartmentConfig[];
  history: IssueHistoryEntry[];
  onSelectIssue: (issue: CampusIssue) => void;
  onNavigate: (view: ActiveView) => void;
}

export function OverviewPage({
  issues,
  departments,
  history,
  onSelectIssue,
  onNavigate,
}: OverviewPageProps) {
  const [originFilter, setOriginFilter] = useState<'all' | 'user' | 'sample'>('all');

  const filteredIssues = useMemo(() => {
    if (originFilter === 'all') return issues;
    return issues.filter((i) => i.dataOrigin === originFilter);
  }, [issues, originFilter]);

  const metrics = useMemo(() => computeCampusMetrics(filteredIssues), [filteredIssues]);
  const categoryData = useMemo(
    () => computeCategoryBreakdown(filteredIssues),
    [filteredIssues]
  );
  const departmentData = useMemo(
    () => computeDepartmentStats(filteredIssues, departments),
    [filteredIssues, departments]
  );
  const locationHotspots = useMemo(
    () => computeLocationHotspots(filteredIssues).slice(0, 5),
    [filteredIssues]
  );
  const dailyTrends = useMemo(() => computeDailyTrends(filteredIssues), [filteredIssues]);

  return (
    <div className="space-y-6">
      {/* Scope & Origin Filter Toolbar */}
      <div className="neo-surface rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-slate-900">
            Campus Operations Command Center
          </p>
          <p className="text-xs text-slate-600 font-mono-data tabular-nums">
            Showing {filteredIssues.length} records ({metrics.userReports} user-submitted ·{' '}
            {metrics.sampleReports} labeled sample)
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 neo-inset rounded-xl self-start sm:self-auto">
          {(
            [
              { id: 'all', label: 'All Data' },
              { id: 'user', label: 'User Submitted' },
              { id: 'sample', label: 'Sample Only' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setOriginFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                originFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Grid */}
      <section aria-label="Key Campus Operational Metrics">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          <div className="neo-surface rounded-2xl p-4 space-y-1">
            <p className="text-xs text-slate-500 font-medium">Total Reports</p>
            <p className="text-2xl font-display font-bold font-mono-data text-slate-900">
              {metrics.totalReports}
            </p>
            <p className="text-[11px] text-slate-500">Tracked in Firestore</p>
          </div>

          <div className="neo-surface rounded-2xl p-4 space-y-1">
            <p className="text-xs text-slate-500 font-medium">Pending Triage</p>
            <p className="text-2xl font-display font-bold font-mono-data text-indigo-700">
              {metrics.pendingIssues}
            </p>
            <p className="text-[11px] text-slate-500">Submitted / Assigned</p>
          </div>

          <div className="neo-surface rounded-2xl p-4 space-y-1">
            <p className="text-xs text-slate-500 font-medium">In Progress</p>
            <p className="text-2xl font-display font-bold font-mono-data text-amber-700">
              {metrics.inProgressIssues}
            </p>
            <p className="text-[11px] text-slate-500">Active field dispatch</p>
          </div>

          <div className="neo-surface rounded-2xl p-4 space-y-1">
            <p className="text-xs text-slate-500 font-medium">Resolved & Closed</p>
            <p className="text-2xl font-display font-bold font-mono-data text-emerald-700">
              {metrics.resolvedIssues}
            </p>
            <p className="text-[11px] text-slate-500">Completed tickets</p>
          </div>

          <div className="neo-surface rounded-2xl p-4 space-y-1">
            <p className="text-xs text-slate-500 font-medium">Critical Open</p>
            <p className="text-2xl font-display font-bold font-mono-data text-rose-700">
              {metrics.criticalIssues}
            </p>
            <p className="text-[11px] text-slate-500">Immediate attention</p>
          </div>

          <div className="neo-surface rounded-2xl p-4 space-y-1">
            <p className="text-xs text-slate-500 font-medium">Avg Resolution</p>
            <p className="text-2xl font-display font-bold font-mono-data text-slate-900">
              {metrics.avgResolutionHours !== null ? `${metrics.avgResolutionHours}h` : '—'}
            </p>
            <p className="text-[11px] text-slate-500">From resolved timestamps</p>
          </div>
        </div>
      </section>

      {filteredIssues.length === 0 ? (
        <div className="neo-surface rounded-2xl p-10 text-center space-y-3">
          <Layers className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">
            No issues match the selected data filter
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Submit a new campus infrastructure issue or switch back to All Data to inspect existing records.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="neo-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" aria-hidden="true" />
            <span>Submit First Issue</span>
          </button>
        </div>
      ) : (
        <>
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="neo-surface rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Reports by Category</h2>
                  <p className="text-xs text-slate-500">Open vs resolved volume per infrastructure type</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('analytics')}
                  className="text-xs font-medium text-indigo-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Full Analytics</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="h-64 w-full" aria-hidden="true">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryData} margin={{ top: 8, right: 12, left: -16, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="category"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      tickFormatter={(v: string) => (v.length > 12 ? `${v.slice(0, 11)}…` : v)}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(255,255,255,0.96)',
                        border: '1px solid #e2e8f0',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="open" name="Open" stackId="a" fill="#4f46e5" radius={[0, 0, 4, 4]} />
                    <Bar dataKey="resolved" name="Resolved" stackId="a" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <table className="sr-only">
                <caption>Reports by Category Summary</caption>
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Open</th>
                    <th>Resolved</th>
                  </tr>
                </thead>
                <tbody>
                  {categoryData.map((row) => (
                    <tr key={row.category}>
                      <td>{row.category}</td>
                      <td>{row.open}</td>
                      <td>{row.resolved}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="neo-surface rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">7-Day Issue & Resolution Trend</h2>
                  <p className="text-xs text-slate-500">Submitted vs resolved volume by creation day</p>
                </div>
              </div>
              <div className="h-64 w-full" aria-hidden="true">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailyTrends} margin={{ top: 8, right: 12, left: -16, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(255,255,255,0.96)',
                        border: '1px solid #e2e8f0',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="submitted"
                      name="Submitted"
                      stroke="#4f46e5"
                      fill="#e0e7ff"
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="resolved"
                      name="Resolved"
                      stroke="#059669"
                      fill="#d1fae5"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <table className="sr-only">
                <caption>7-Day Issue and Resolution Trend Summary</caption>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Submitted</th>
                    <th>Resolved</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyTrends.map((day) => (
                    <tr key={day.label}>
                      <td>{day.label}</td>
                      <td>{day.submitted}</td>
                      <td>{day.resolved}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>

          {/* Department Performance & Hotspots */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="neo-surface rounded-2xl p-5 space-y-4 lg:col-span-2">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Department Workload & Performance</h2>
                  <p className="text-xs text-slate-500">Active queues and resolution rates across 6 campus teams</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('departments')}
                  className="text-xs font-medium text-indigo-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Workspaces</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-4 font-semibold">Department</th>
                      <th className="py-2.5 px-3 font-semibold text-right">SLA Target</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Open Queue</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Resolved</th>
                      <th className="py-2.5 pl-3 font-semibold text-right">Resolution Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {departmentData.map((dept) => (
                      <tr key={dept.department} className="border-b border-slate-100 last:border-0">
                        <td className="py-2.5 pr-4 font-medium text-slate-800">{dept.department}</td>
                        <td className="py-2.5 px-3 text-right font-mono-data text-slate-600">
                          {dept.slaHours}h
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-data font-semibold text-slate-900">
                          {dept.openTotal}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-data text-emerald-700">
                          {dept.resolved}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono-data text-slate-700">
                          {dept.resolutionRate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="neo-surface rounded-2xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Frequently Reported Locations</h2>
                <p className="text-xs text-slate-500">Top campus buildings by incident count</p>
              </div>

              <ul className="space-y-3">
                {locationHotspots.map((loc) => (
                  <li
                    key={loc.location}
                    className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 last:border-0"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
                        <span className="truncate">{loc.location}</span>
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Primary: {loc.topCategory} · {loc.open} open
                      </p>
                    </div>
                    <span className="font-mono-data text-sm font-bold text-slate-900 shrink-0">
                      {loc.total}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Priority Queue & Recent Audit Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="neo-surface rounded-2xl p-5 space-y-4 lg:col-span-2">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Priority Issue Queue</h2>
                  <p className="text-xs text-slate-500">Click any issue to inspect triage details or update status</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('issues')}
                  className="text-xs font-medium text-indigo-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>View All</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {[...filteredIssues]
                  .sort((a, b) => b.priorityScore - a.priorityScore)
                  .slice(0, 5)
                  .map((issue) => (
                    <button
                      key={issue.id}
                      type="button"
                      onClick={() => onSelectIssue(issue)}
                      className="w-full text-left py-3 px-2 rounded-xl hover:bg-slate-50/90 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="font-mono-data">{issue.id}</span>
                          <span aria-hidden="true">·</span>
                          <DataOriginLabel origin={issue.dataOrigin} />
                          <span aria-hidden="true">·</span>
                          <span>{issue.location}</span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 truncate">{issue.title}</p>
                      </div>
                      <div className="flex items-center gap-4 shrink-0">
                        <PriorityLabel priority={issue.priority} score={issue.priorityScore} />
                        <StatusLabel status={issue.status} />
                      </div>
                    </button>
                  ))}
              </div>
            </section>

            <section className="neo-surface rounded-2xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Recent Operational Activity</h2>
                <p className="text-xs text-slate-500">Latest audit events persisted in Firestore</p>
              </div>
              {history.length === 0 ? (
                <p className="text-xs text-slate-500">No recent operational history logged.</p>
              ) : (
                <ul className="space-y-3">
                  {history.slice(0, 6).map((entry) => (
                    <li
                      key={entry.id}
                      className="text-xs border-b border-slate-100 pb-2.5 last:border-0 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">{entry.action}</span>
                        <span className="font-mono-data text-[11px] text-slate-400 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {new Date(entry.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-slate-600 line-clamp-2">{entry.note}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
