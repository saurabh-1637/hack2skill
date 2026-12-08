import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  GitMerge,
  History,
  Save,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  DEPARTMENTS,
  FIELD_LIMITS,
  ISSUE_STATUSES,
  type CampusIssue,
  type DepartmentName,
  type IssueHistoryEntry,
  type IssueStatus,
} from '../types/campus';
import {
  AnalysisSourceLabel,
  DataOriginLabel,
  PriorityLabel,
  StatusLabel,
} from './StatusIndicator';

import { computeIssueSlaStatus } from '../utils/analytics';

interface IssueDetailModalProps {
  issue: CampusIssue | null;
  historyEntries: IssueHistoryEntry[];
  slaHours?: number;
  onClose: () => void;
  onSave: (params: {
    issue: CampusIssue;
    nextStatus: IssueStatus;
    nextDepartment: DepartmentName;
    resolutionNotes: string;
    duplicateReviewStatus?: CampusIssue['duplicateReviewStatus'];
    linkedDuplicateId?: string;
  }) => Promise<void>;
}

export function IssueDetailModal({
  issue,
  historyEntries,
  slaHours = 12,
  onClose,
  onSave,
}: IssueDetailModalProps) {
  const [status, setStatus] = useState<IssueStatus>('Submitted');
  const [department, setDepartment] = useState<DepartmentName>('Administration');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [duplicateReviewStatus, setDuplicateReviewStatus] =
    useState<CampusIssue['duplicateReviewStatus']>('none');
  const [linkedDuplicateId, setLinkedDuplicateId] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!issue) return;
    setStatus(issue.status);
    setDepartment(issue.assignedDepartment);
    setResolutionNotes(issue.resolutionNotes);
    setDuplicateReviewStatus(issue.duplicateReviewStatus);
    setLinkedDuplicateId(issue.linkedDuplicateId);
    setFormError(null);
  }, [issue]);

  useEffect(() => {
    if (!issue) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const focusableSelector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const focusFirst = () => {
      const first = dialogRef.current?.querySelector<HTMLElement>(focusableSelector);
      first?.focus();
    };
    const timer = window.setTimeout(focusFirst, 0);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = [
          ...dialogRef.current.querySelectorAll<HTMLElement>(focusableSelector),
        ];
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKey);
      previousFocusRef.current?.focus();
    };
  }, [issue, onClose]);

  if (!issue) return null;

  const issueHistory = historyEntries.filter((h) => h.issueId === issue.id);
  const slaStatus = computeIssueSlaStatus(issue, slaHours);

  async function handleSave() {
    if (!issue) return;
    setFormError(null);
    setSaving(true);
    try {
      await onSave({
        issue,
        nextStatus: status,
        nextDepartment: department,
        resolutionNotes,
        duplicateReviewStatus,
        linkedDuplicateId,
      });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save issue update.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="issue-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="neo-surface rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 md:p-8 text-slate-900"
      >
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200/80">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono-data">{issue.id}</span>
              <span aria-hidden="true">·</span>
              <DataOriginLabel origin={issue.dataOrigin} />
              <span aria-hidden="true">·</span>
              <AnalysisSourceLabel source={issue.analysisSource} />
              {slaStatus.isOpen && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-mono-data font-semibold ${
                      slaStatus.breached ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {slaStatus.breached
                      ? `Over SLA (${slaStatus.ageHours}h / ${slaStatus.slaHours}h)`
                      : `${slaStatus.hoursRemaining}h SLA left`}
                  </span>
                </>
              )}
            </div>
            <h2 id="issue-modal-title" className="text-xl font-semibold text-slate-900">
              {issue.title}
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span>{issue.location}</span>
              <span aria-hidden="true">·</span>
              <span>{issue.category}</span>
              <span aria-hidden="true">·</span>
              <PriorityLabel priority={issue.priority} score={issue.priorityScore} />
              <span aria-hidden="true">·</span>
              <StatusLabel status={issue.status} />
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close issue details"
            className="neo-btn p-2 rounded-xl text-slate-600 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-600 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="py-6 space-y-6">
          <div>
            <h3 className="text-xs font-semibold text-slate-500 mb-1.5">Reported Description</h3>
            <p className="text-sm text-slate-700 leading-relaxed">{issue.description}</p>
            {issue.attachmentName && (
              <p className="mt-2 text-xs text-slate-500 font-mono-data">
                Attachment inspected at intake: {issue.attachmentName} ({issue.attachmentMimeType})
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-200/70">
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-500">
                Operational Summary ({issue.analysisSource === 'gemini' ? 'Gemini AI' : 'Rule Engine'})
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">{issue.aiSummary}</p>
            </div>
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-500">Priority Rationale</h3>
              <p className="text-sm text-slate-700 font-mono-data leading-relaxed">
                {issue.priorityRationale}
              </p>
            </div>
          </div>

          <div className="neo-inset rounded-xl p-4 space-y-1.5">
            <h3 className="text-xs font-semibold text-indigo-800">Recommended Dispatcher Action</h3>
            <p className="text-sm text-slate-700 leading-relaxed">{issue.aiRecommendation}</p>
            {issue.category === 'Safety' && (
              <p className="text-xs text-rose-700 font-medium flex items-center gap-1.5 pt-1">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Safety-classified issue: human supervisor verification required before closure.
              </p>
            )}
          </div>

          {issue.duplicateCandidates.length > 0 && (
            <div className="border border-amber-200 bg-amber-50/60 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-amber-800 text-sm font-semibold">
                  <GitMerge className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Potential Duplicate Reports (Admin Confirmation Required)</span>
                </div>
                <span className="text-xs font-medium text-amber-800">
                  {duplicateReviewStatus === 'linked_duplicate'
                    ? `Linked to ${linkedDuplicateId}`
                    : duplicateReviewStatus === 'confirmed_unique'
                      ? 'Confirmed Unique'
                      : 'Pending Review'}
                </span>
              </div>

              <div className="space-y-2">
                {issue.duplicateCandidates.map((cand) => (
                  <div
                    key={cand.issueId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/80 border border-amber-200/80 rounded-lg px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 truncate">{cand.title}</p>
                      <p className="text-slate-500 font-mono-data">
                        {cand.issueId} · {cand.location} · {Math.round(cand.similarity * 100)}% match
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setDuplicateReviewStatus('linked_duplicate');
                          setLinkedDuplicateId(cand.issueId);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                          duplicateReviewStatus === 'linked_duplicate' &&
                          linkedDuplicateId === cand.issueId
                            ? 'neo-btn-primary text-white'
                            : 'neo-btn text-amber-900'
                        }`}
                      >
                        Link Duplicate
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDuplicateReviewStatus('confirmed_unique');
                          setLinkedDuplicateId(undefined);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                          duplicateReviewStatus === 'confirmed_unique'
                            ? 'neo-btn-primary text-white'
                            : 'neo-btn text-slate-700'
                        }`}
                      >
                        Keep Separate
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200/80 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Administrative Workflow Update</h3>
              {issue.status === 'Closed' && (
                <span className="text-xs font-medium text-amber-800">
                  Closed ticket: select &quot;Under Review&quot; to reopen before making edits.
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="modal-status-select"
                  className="block text-xs font-medium text-slate-600 mb-1.5"
                >
                  Workflow Status
                </label>
                <select
                  id="modal-status-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as IssueStatus)}
                  className="w-full neo-inset rounded-xl px-3 py-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-indigo-600"
                >
                  {ISSUE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="modal-dept-select"
                  className="block text-xs font-medium text-slate-600 mb-1.5"
                >
                  Assigned Department (Recommended: {issue.recommendedDepartment})
                </label>
                <select
                  id="modal-dept-select"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value as DepartmentName)}
                  className="w-full neo-inset rounded-xl px-3 py-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-indigo-600"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="modal-resolution-notes"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Resolution & Field Notes (required when marking Resolved or Closed)
              </label>
              <textarea
                id="modal-resolution-notes"
                rows={3}
                maxLength={FIELD_LIMITS.resolutionNotesMax}
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="Document technician findings, parts replaced, or verification steps..."
                className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-indigo-600"
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="neo-btn px-4 py-2.5 rounded-xl text-sm font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="neo-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium cursor-pointer disabled:opacity-60"
              >
                {saving ? (
                  <span>Saving...</span>
                ) : (
                  <>
                    <Save className="w-4 h-4" aria-hidden="true" />
                    <span>Save Operational Update</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200/80">
            <h3 className="text-xs font-semibold text-slate-500 flex items-center gap-1.5 mb-3">
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Audit History ({issueHistory.length})</span>
            </h3>
            {issueHistory.length === 0 ? (
              <p className="text-xs text-slate-500">No audit trail entries recorded yet.</p>
            ) : (
              <ol className="space-y-2.5">
                {issueHistory.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-start justify-between gap-4 text-xs py-2 border-b border-slate-100 last:border-0"
                  >
                    <div className="space-y-0.5">
                      <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <Check className="w-3 h-3 text-indigo-600" aria-hidden="true" />
                        <span>{entry.action}</span>
                      </p>
                      <p className="text-slate-600">{entry.note}</p>
                    </div>
                    <div className="text-right text-slate-500 shrink-0 font-mono-data">
                      <div>{new Date(entry.createdAt).toLocaleString()}</div>
                      <div>{entry.actorLabel}</div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
