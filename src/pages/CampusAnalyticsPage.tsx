import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, MapPin, Repeat } from 'lucide-react';
import type { CampusIssue, DepartmentConfig } from '../types/campus';
import {
  computeCampusMetrics,
  computeCategoryBreakdown,
  computeDailyTrends,
  computeDepartmentStats,
  computeLocationHotspots,
} from '../utils/analytics';
import { CHART_TOOLTIP_STYLE } from '../utils/issueFormatting';

interface CampusAnalyticsPageProps {
  issues: CampusIssue[];
  departments: DepartmentConfig[];
  onSelectIssue: (issue: CampusIssue) => void;
}

export function CampusAnalyticsPage({
  issues,
  departments,
  onSelectIssue,
}: CampusAnalyticsPageProps) {
  const [originScope, setOriginScope] = useState<'all' | 'user'>('all');

  const scopedIssues = useMemo(() => {
    if (originScope === 'user') {
      return issues.filter((i) => i.dataOrigin === 'user');
    }
    return issues;
  }, [issues, originScope]);

  const locationHotspots = useMemo(
    () => computeLocationHotspots(scopedIssues),
    [scopedIssues]
  );
  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(scopedIssues),
    [scopedIssues]
  );
  const deptStats = useMemo(
    () => computeDepartmentStats(scopedIssues, departments),
    [scopedIssues, departments]
  );
  const trends = useMemo(() => computeDailyTrends(scopedIssues), [scopedIssues]);

  const recurringClusters = useMemo(() => {
    const clusterMap = new Map<
      string,
      { location: string; category: string; count: number; openCount: number; latest: CampusIssue }
    >();
    for (const issue of scopedIssues) {
      const normalizedLoc = issue.location.trim().toLowerCase();
      const key = `${normalizedLoc}::${issue.category}`;
      const existing = clusterMap.get(key) ?? {
        location: issue.location.trim(),
        category: issue.category,
        count: 0,
        openCount: 0,
        latest: issue,
      };
      existing.count += 1;
      if (issue.status !== 'Resolved' && issue.status !== 'Closed') {
        existing.openCount += 1;
      }
      clusterMap.set(key, existing);
    }
    return [...clusterMap.values()]
      .filter((c) => c.count >= 2)
      .sort((a, b) => b.count - a.count);
  }, [scopedIssues]);

  const summaryMetrics = useMemo(() => computeCampusMetrics(scopedIssues), [scopedIssues]);
  const totalSlaBreaches = useMemo(
    () => deptStats.reduce((sum, dept) => sum + dept.slaBreaches, 0),
    [deptStats]
  );

  const topLocation = locationHotspots[0];
  const topCategory = categoryBreakdown[0];
  const busiestDept = [...deptStats].sort((a, b) => b.openTotal - a.openTotal)[0];

  return (
    <div className="space-y-6">
      <div className="neo-surface rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Operational Analytics & Recurring Pattern Detection
          </h2>
          <p className="text-xs text-slate-600">
            Computed directly from {scopedIssues.length} persisted Firestore issue records.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 neo-inset rounded-xl self-start sm:self-auto">
          <button
            type="button"
            aria-pressed={originScope === 'all'}
            onClick={() => setOriginScope('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
              originScope === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            All Records ({issues.length})
          </button>
          <button
            type="button"
            aria-pressed={originScope === 'user'}
            onClick={() => setOriginScope('user')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
              originScope === 'user' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            User Submitted Only ({issues.filter((i) => i.dataOrigin === 'user').length})
          </button>
        </div>
      </div>

      {scopedIssues.length === 0 ? (
        <div className="neo-surface rounded-2xl p-10 text-center text-sm text-slate-500">
          No records available in this scope yet. Submit a campus issue to generate analytics.
        </div>
      ) : (
        <>
          {/* Derived Operational Insights */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="neo-surface rounded-2xl p-4 space-y-1">
              <p className="text-xs text-slate-500">Most Problematic Building</p>
              <p className="text-base font-display font-bold text-slate-900 truncate">
                {topLocation ? topLocation.location : 'N/A'}
              </p>
              <p className="text-xs font-mono-data text-slate-600">
                {topLocation
                  ? `${topLocation.total} total · ${topLocation.open} open · ${topLocation.topCategory}`
                  : 'No location data'}
              </p>
            </div>

            <div className="neo-surface rounded-2xl p-4 space-y-1">
              <p className="text-xs text-slate-500">Most Frequent Issue Category</p>
              <p className="text-base font-display font-bold text-slate-900 truncate">
                {topCategory ? topCategory.category : 'N/A'}
              </p>
              <p className="text-xs font-mono-data text-slate-600">
                {topCategory
                  ? `${topCategory.total} total · ${topCategory.open} open · ${topCategory.resolved} resolved`
                  : 'No category data'}
              </p>
            </div>

            <div className="neo-surface rounded-2xl p-4 space-y-1">
              <p className="text-xs text-slate-500">Highest Department Backlog</p>
              <p className="text-base font-display font-bold text-slate-900 truncate">
                {busiestDept ? busiestDept.department : 'N/A'}
              </p>
              <p className="text-xs font-mono-data text-slate-600">
                {busiestDept
                  ? `${busiestDept.openTotal} open · ${busiestDept.resolutionRate}% resolved`
                  : 'No workload data'}
              </p>
            </div>

            <div className="neo-surface rounded-2xl p-4 space-y-1">
              <p className="text-xs text-slate-500">SLA &amp; Resolution Pace</p>
              <p className="text-base font-display font-bold text-slate-900 truncate">
                {totalSlaBreaches} open SLA {totalSlaBreaches === 1 ? 'breach' : 'breaches'}
              </p>
              <p className="text-xs font-mono-data text-slate-600">
                Avg resolution:{' '}
                {summaryMetrics.avgResolutionHours !== null
                  ? `${summaryMetrics.avgResolutionHours}h`
                  : 'No closed timestamps'}
              </p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="neo-surface rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Department Workload Distribution</h3>
                <p className="text-xs text-slate-500">Pending vs In Progress vs Resolved tickets per team</p>
              </div>
              <div className="h-72 w-full" aria-hidden="true">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptStats} margin={{ top: 8, right: 12, left: -16, bottom: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="shortName"
                      tick={{ fontSize: 11, fill: '#475569' }}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                    <Bar dataKey="pending" name="Pending" stackId="w" fill="#6366e1" />
                    <Bar dataKey="inProgress" name="In Progress" stackId="w" fill="#f59e0b" />
                    <Bar dataKey="resolved" name="Resolved" stackId="w" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <table className="sr-only">
                <caption>Department Workload Distribution Summary</caption>
                <thead>
                  <tr>
                    <th>Department</th>
                    <th>Pending</th>
                    <th>In Progress</th>
                    <th>Resolved</th>
                  </tr>
                </thead>
                <tbody>
                  {deptStats.map((d) => (
                    <tr key={d.department}>
                      <td>{d.department}</td>
                      <td>{d.pending}</td>
                      <td>{d.inProgress}</td>
                      <td>{d.resolved}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="neo-surface rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Unresolved vs Resolved Trends</h3>
                <p className="text-xs text-slate-500">7-day trajectory of open backlog vs completed work</p>
              </div>
              <div className="h-72 w-full" aria-hidden="true">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trends} margin={{ top: 8, right: 12, left: -16, bottom: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                    <Line
                      type="monotone"
                      dataKey="unresolved"
                      name="Still Unresolved"
                      stroke="#e11d48"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="resolved"
                      name="Resolved"
                      stroke="#059669"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <table className="sr-only">
                <caption>Unresolved versus Resolved Trends Summary</caption>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Still Unresolved</th>
                    <th>Resolved</th>
                  </tr>
                </thead>
                <tbody>
                  {trends.map((t) => (
                    <tr key={t.label}>
                      <td>{t.label}</td>
                      <td>{t.unresolved}</td>
                      <td>{t.resolved}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>

          {/* Location Ranking & Recurring Clusters */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="neo-surface rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900">Campus Location Breakdown</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Building</th>
                      <th className="py-2 px-2 font-semibold">Primary Category</th>
                      <th className="py-2 px-2 font-semibold text-right">Open</th>
                      <th className="py-2 px-2 font-semibold text-right">High/Crit</th>
                      <th className="py-2 pl-2 font-semibold text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {locationHotspots.map((loc) => (
                      <tr key={loc.location}>
                        <td className="py-2.5 pr-3 font-medium text-slate-800">{loc.location}</td>
                        <td className="py-2.5 px-2 text-slate-600">{loc.topCategory}</td>
                        <td className="py-2.5 px-2 text-right font-mono-data text-slate-700">{loc.open}</td>
                        <td className="py-2.5 px-2 text-right font-mono-data text-rose-700">{loc.critical}</td>
                        <td className="py-2.5 pl-2 text-right font-mono-data font-bold text-slate-900">{loc.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="neo-surface rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Repeat className="w-4 h-4 text-amber-700" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Recurring Problem Clusters (2+ Reports in Same Building & Category)
                </h3>
              </div>

              {recurringClusters.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                  <AlertCircle className="w-5 h-5 text-slate-500" aria-hidden="true" />
                  <span>No multi-report clusters detected in this dataset scope yet.</span>
                </div>
              ) : (
                <div className="space-y-3">
                  {recurringClusters.map((cluster) => (
                    <div
                      key={`${cluster.location}-${cluster.category}`}
                      className="neo-inset rounded-xl p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900">
                          {cluster.location} · {cluster.category}
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                          Latest: {cluster.latest.title}
                        </p>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <p className="font-mono-data text-xs font-bold text-amber-800">
                          {cluster.count} reports ({cluster.openCount} open)
                        </p>
                        <button
                          type="button"
                          onClick={() => onSelectIssue(cluster.latest)}
                          className="text-[11px] font-medium text-indigo-700 hover:underline cursor-pointer"
                        >
                          Inspect Latest
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
