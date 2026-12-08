import { CheckCircle2, Cpu, GitMerge, ShieldAlert } from 'lucide-react';
import type { ActiveView, CampusIssue, IssueAnalysisResponse } from '../types/campus';
import { PriorityLabel } from './StatusIndicator';

interface TriageResultPanelProps {
  submittedRecord: {
    issue: CampusIssue;
    analysis: IssueAnalysisResponse;
  } | null;
  onNavigate: (view: ActiveView) => void;
}

/**
 * Displays live post-submission triage breakdown or pre-submission scoring guide.
 */
export function TriageResultPanel({ submittedRecord, onNavigate }: TriageResultPanelProps) {
  if (!submittedRecord) {
    return (
      <div className="neo-surface rounded-2xl p-6 space-y-4">
        <h3 className="text-sm font-display font-semibold text-slate-900">
          How CampusMind Triage Works
        </h3>
        <ol className="space-y-3 text-xs text-slate-600 leading-relaxed">
          <li>
            <strong className="text-slate-800">1. Validation &amp; Persistence:</strong> Inputs are
            validated against schema constraints before processing and saved cleanly to Firestore
            without PII.
          </li>
          <li>
            <strong className="text-slate-800">2. Structured AI + Fallback Engine:</strong> Gemini 4
            Hydrogen extracts category, summary, and dispatcher steps; if unavailable, deterministic
            rules take over automatically.
          </li>
          <li>
            <strong className="text-slate-800">3. Transparent Priority Scoring:</strong> Every
            ticket receives an explainable 0–100 score combining Urgency (40), Scope (25), Category
            Risk (20), and Hazard Signals (15).
          </li>
          <li>
            <strong className="text-slate-800">4. Human-in-the-Loop Safety &amp; Duplicates:</strong>{' '}
            Potential duplicate reports and safety escalations are flagged for administrator
            confirmation—never auto-merged or silently closed.
          </li>
        </ol>
      </div>
    );
  }

  return (
    <div className="neo-surface rounded-2xl p-6 space-y-5">
      <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 pb-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>Persisted to Firestore · {submittedRecord.issue.id}</span>
          </p>
          <h3 className="text-base font-display font-semibold text-slate-900">
            {submittedRecord.issue.title}
          </h3>
        </div>
        <span className="text-[11px] font-medium text-indigo-700 inline-flex items-center gap-1 shrink-0">
          <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
          {submittedRecord.analysis.analysisSource === 'gemini' ? 'Gemini AI' : 'Rule-Based Engine'}
        </span>
      </div>

      {submittedRecord.analysis.fallbackReason && (
        <p className="text-xs text-slate-600 bg-slate-100 rounded-xl px-3 py-2">
          {submittedRecord.analysis.fallbackReason}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div className="neo-inset rounded-xl p-3 space-y-1">
          <span className="text-slate-500">Detected Category</span>
          <p className="font-semibold text-slate-900">{submittedRecord.analysis.detectedCategory}</p>
        </div>
        <div className="neo-inset rounded-xl p-3 space-y-1">
          <span className="text-slate-500">Assigned Department</span>
          <p className="font-semibold text-slate-900">
            {submittedRecord.analysis.recommendedDepartment}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-700">Calculated Priority</span>
          <PriorityLabel
            priority={submittedRecord.analysis.priority}
            score={submittedRecord.analysis.priorityScore}
          />
        </div>
        <div className="space-y-1.5">
          {submittedRecord.analysis.priorityBreakdown.map((factor) => (
            <div
              key={factor.label}
              className="flex items-center justify-between text-xs text-slate-600"
            >
              <span>
                {factor.label} <span className="text-slate-500">({factor.detail})</span>
              </span>
              <span className="font-mono-data font-semibold text-slate-800">
                {factor.points}/{factor.maxPoints}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-1.5 text-xs">
        <p className="font-semibold text-slate-700">Operational Summary</p>
        <p className="text-slate-600 leading-relaxed">{submittedRecord.analysis.conciseSummary}</p>
      </div>

      <div className="space-y-1.5 text-xs">
        <p className="font-semibold text-slate-700">Recommended Action</p>
        <p className="text-slate-600 leading-relaxed">
          {submittedRecord.analysis.actionRecommendation}
        </p>
      </div>

      {submittedRecord.analysis.safetyNotice && (
        <div className="flex items-start gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl p-3">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{submittedRecord.analysis.safetyNotice}</span>
        </div>
      )}

      {submittedRecord.analysis.duplicateCandidates.length > 0 && (
        <div className="border border-amber-200 bg-amber-50/70 rounded-xl p-3 space-y-2 text-xs">
          <p className="font-semibold text-amber-900 flex items-center gap-1.5">
            <GitMerge className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {submittedRecord.analysis.duplicateCandidates.length} Similar Report(s) Flagged for
              Admin Review
            </span>
          </p>
          {submittedRecord.analysis.duplicateCandidates.map((cand) => (
            <p key={cand.issueId} className="text-amber-900 font-mono-data">
              {cand.issueId}: {cand.title} ({Math.round(cand.similarity * 100)}% match)
            </p>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => onNavigate('issues')}
        className="neo-btn w-full py-2.5 rounded-xl text-xs font-semibold text-indigo-700 cursor-pointer"
      >
        Manage This Issue in Issue Management
      </button>
    </div>
  );
}
