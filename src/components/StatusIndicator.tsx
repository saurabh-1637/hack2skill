import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  FlaskConical,
  Info,
  Loader2,
  UserCheck,
  Wrench,
} from 'lucide-react';
import type { IssueStatus, PriorityLevel } from '../types/campus';

export function PriorityLabel({ priority, score }: { priority: PriorityLevel; score?: number }) {
  const styles: Record<PriorityLevel, { text: string; Icon: typeof AlertOctagon }> = {
    Critical: { text: 'text-rose-700', Icon: AlertOctagon },
    High: { text: 'text-amber-700', Icon: AlertTriangle },
    Medium: { text: 'text-indigo-700', Icon: Info },
    Low: { text: 'text-slate-600', Icon: Clock },
  };
  const { text, Icon } = styles[priority];

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${text}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{priority}</span>
      {typeof score === 'number' && (
        <span className="font-mono-data text-[11px] font-medium opacity-80">({score})</span>
      )}
    </span>
  );
}

export function StatusLabel({ status }: { status: IssueStatus }) {
  const styles: Record<IssueStatus, { text: string; Icon: typeof CheckCircle2 }> = {
    Submitted: { text: 'text-slate-700', Icon: Clock },
    'Under Review': { text: 'text-indigo-700', Icon: Info },
    Assigned: { text: 'text-sky-700', Icon: UserCheck },
    'In Progress': { text: 'text-amber-700', Icon: Wrench },
    Resolved: { text: 'text-emerald-700', Icon: CheckCircle2 },
    Closed: { text: 'text-slate-500', Icon: CheckCircle2 },
  };
  const { text, Icon } = styles[status];

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${text}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function DataOriginLabel({ origin }: { origin: 'user' | 'sample' }) {
  if (origin === 'sample') {
    return (
      <span
        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500"
        title="Demonstration sample record"
      >
        <FlaskConical className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>Sample Data</span>
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700"
      title="Live user-submitted record"
    >
      <UserCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>User Submitted</span>
    </span>
  );
}

export function AnalysisSourceLabel({ source }: { source: 'gemini' | 'fallback' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-medium ${
        source === 'gemini' ? 'text-indigo-700' : 'text-slate-600'
      }`}
    >
      <Cpu className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{source === 'gemini' ? 'Gemini AI' : 'Rule-Based Engine'}</span>
    </span>
  );
}

export function LoadingState({ label = 'Loading campus records...' }: { label?: string }) {
  return (
    <div className="neo-surface rounded-2xl p-10 flex flex-col items-center justify-center text-slate-600 gap-3">
      <Loader2 className="w-6 h-6 animate-spin text-indigo-600" aria-hidden="true" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}
