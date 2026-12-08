import { useMemo, useState } from 'react';
import { ArrowUpDown, Download, GitMerge, Search } from 'lucide-react';
import {
  CATEGORIES,
  DEPARTMENTS,
  ISSUE_STATUSES,
  URGENCY_LEVELS,
  type CampusIssue,
} from '../types/campus';
import { serializeIssuesToCsv } from '../utils/issueFormatting';
import { DataOriginLabel, PriorityLabel, StatusLabel } from '../components/StatusIndicator';

interface IssueManagementPageProps {
  issues: CampusIssue[];
  onSelectIssue: (issue: CampusIssue) => void;
}

export function IssueManagementPage({ issues, onSelectIssue }: IssueManagementPageProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [locationFilter, setLocationFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [originFilter, setOriginFilter] = useState<'ALL' | 'user' | 'sample'>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'priority'>('newest');

  const locations = useMemo(() => {
    return [...new Set(issues.map((i) => i.location))].sort();
  }, [issues]);

  const filteredIssues = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const list = issues.filter((issue) => {
      if (categoryFilter !== 'ALL' && issue.category !== categoryFilter) return false;
      if (locationFilter !== 'ALL' && issue.location !== locationFilter) return false;
      if (priorityFilter !== 'ALL' && issue.priority !== priorityFilter) return false;
      if (departmentFilter !== 'ALL' && issue.assignedDepartment !== departmentFilter) return false;
      if (statusFilter !== 'ALL' && issue.status !== statusFilter) return false;
      if (originFilter !== 'ALL' && issue.dataOrigin !== originFilter) return false;

      if (q) {
        const hay = `${issue.id} ${issue.title} ${issue.description} ${issue.location} ${issue.assignedDepartment}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'priority') return b.priorityScore - a.priorityScore;
      const tA = new Date(a.createdAt).getTime();
      const tB = new Date(b.createdAt).getTime();
      return sortBy === 'oldest' ? tA - tB : tB - tA;
    });
  }, [
    issues,
    searchTerm,
    categoryFilter,
    locationFilter,
    priorityFilter,
    departmentFilter,
    statusFilter,
    originFilter,
    sortBy,
  ]);

  function resetFilters() {
    setSearchTerm('');
    setCategoryFilter('ALL');
    setLocationFilter('ALL');
    setPriorityFilter('ALL');
    setDepartmentFilter('ALL');
    setStatusFilter('ALL');
    setOriginFilter('ALL');
    setSortBy('newest');
  }

  function handleExportCsv() {
    const csv = serializeIssuesToCsv(filteredIssues);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `campusmind-issues-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Filter Controls */}
      <section className="neo-surface rounded-2xl p-5 space-y-4" aria-label="Search and filter issues">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search campus issues"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by title, ID, building, or description..."
              className="w-full neo-inset rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-indigo-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="sort-issues" className="text-xs font-medium text-slate-600 sr-only">
              Sort issues
            </label>
            <div className="inline-flex items-center gap-2 neo-inset rounded-xl px-3 py-2">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <select
                id="sort-issues"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'newest' | 'oldest' | 'priority')}
                className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
              >
                <option value="newest">Sort: Newest First</option>
                <option value="oldest">Sort: Oldest First</option>
                <option value="priority">Sort: Highest Priority Score</option>
              </select>
            </div>

            <button
              type="button"
              onClick={resetFilters}
              className="neo-btn px-3.5 py-2.5 rounded-xl text-xs font-medium text-slate-700 cursor-pointer whitespace-nowrap"
            >
              Reset Filters
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredIssues.length === 0}
              className="neo-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium text-indigo-700 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="neo-inset rounded-xl px-3 py-2 text-xs text-slate-800"
          >
            <option value="ALL">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by location"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="neo-inset rounded-xl px-3 py-2 text-xs text-slate-800"
          >
            <option value="ALL">All Locations</option>
            {locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="neo-inset rounded-xl px-3 py-2 text-xs text-slate-800"
          >
            <option value="ALL">All Priorities</option>
            {URGENCY_LEVELS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by department"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="neo-inset rounded-xl px-3 py-2 text-xs text-slate-800"
          >
            <option value="ALL">All Departments</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="neo-inset rounded-xl px-3 py-2 text-xs text-slate-800"
          >
            <option value="ALL">All Statuses</option>
            {ISSUE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by data origin"
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value as 'ALL' | 'user' | 'sample')}
            className="neo-inset rounded-xl px-3 py-2 text-xs text-slate-800"
          >
            <option value="ALL">All Origins</option>
            <option value="user">User Submitted</option>
            <option value="sample">Sample Data</option>
          </select>
        </div>
      </section>

      {/* Issues Table */}
      <section className="neo-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between text-xs text-slate-600">
          <span className="font-mono-data">
            Showing {filteredIssues.length} of {issues.length} total records
          </span>
          <span>Click a row to update status, department, notes, or duplicates</span>
        </div>

        {filteredIssues.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No campus issues match your current search or filter criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500">
                  <th className="py-3 px-4 font-semibold">Issue</th>
                  <th className="py-3 px-3 font-semibold">Location & Category</th>
                  <th className="py-3 px-3 font-semibold">Department</th>
                  <th className="py-3 px-3 font-semibold">Priority</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredIssues.map((issue) => (
                  <tr
                    key={issue.id}
                    onClick={() => onSelectIssue(issue)}
                    className="hover:bg-indigo-50/40 focus-within:bg-indigo-50/50 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 max-w-sm">
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-0.5">
                        <span className="font-mono-data">{issue.id}</span>
                        <span aria-hidden="true">·</span>
                        <DataOriginLabel origin={issue.dataOrigin} />
                        {issue.duplicateReviewStatus === 'pending_review' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 font-medium inline-flex items-center gap-1">
                              <GitMerge className="w-3 h-3" aria-hidden="true" />
                              Duplicate Flag
                            </span>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectIssue(issue);
                        }}
                        className="font-semibold text-slate-900 hover:text-indigo-700 truncate block max-w-full text-left cursor-pointer"
                      >
                        {issue.title}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-slate-700">
                      <p className="font-medium">{issue.location}</p>
                      <p className="text-slate-500">{issue.category}</p>
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-800">
                      {issue.assignedDepartment}
                    </td>
                    <td className="py-3 px-3">
                      <PriorityLabel priority={issue.priority} score={issue.priorityScore} />
                    </td>
                    <td className="py-3 px-3">
                      <StatusLabel status={issue.status} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono-data text-slate-500 whitespace-nowrap">
                      {new Date(issue.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
