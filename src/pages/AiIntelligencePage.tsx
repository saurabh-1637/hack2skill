import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bot,
  Cpu,
  GitMerge,
  Scale,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { queryAssistantViaApi } from '../services/apiClient';
import type { AssistantResponse, CampusIssue } from '../types/campus';
import { PriorityLabel, StatusLabel } from '../components/StatusIndicator';

interface AiIntelligencePageProps {
  issues: CampusIssue[];
  geminiConfigured: boolean | null;
  onSelectIssue: (issue: CampusIssue) => void;
}

const SUGGESTED_QUESTIONS = [
  'Which department has the highest pending workload?',
  'Which campus location has the most reports?',
  'What are the most common reported problems?',
  'Which issues need administrative attention?',
  'What operational improvements would you recommend?',
];

interface ChatTurn {
  id: string;
  question: string;
  response: AssistantResponse;
}

export function AiIntelligencePage({
  issues,
  geminiConfigured,
  onSelectIssue,
}: AiIntelligencePageProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);

  const pendingDuplicates = useMemo(() => {
    return issues.filter(
      (i) => i.duplicateReviewStatus === 'pending_review' && i.duplicateCandidates.length > 0
    );
  }, [issues]);

  const issueById = useMemo(() => new Map(issues.map((i) => [i.id, i])), [issues]);

  async function askAssistant(promptText: string) {
    const trimmed = promptText.trim();
    if (trimmed.length < 3) {
      setError('Please enter at least 3 characters.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const response = await queryAssistantViaApi(trimmed, issues);
      setTurns((prev) => [
        {
          id: `${Date.now()}`,
          question: trimmed,
          response,
        },
        ...prev,
      ]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void askAssistant(question);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 cols: Contextual AI Administrator Assistant */}
      <section className="neo-surface rounded-2xl p-6 space-y-5 lg:col-span-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 pb-4">
          <div className="space-y-1">
            <h2 className="text-lg font-display font-semibold text-slate-900 flex items-center gap-2">
              <Bot className="w-5 h-5 text-indigo-600" aria-hidden="true" />
              <span>AI Operations Administrator Assistant</span>
            </h2>
            <p className="text-xs text-slate-600">
              Queries live Firestore campus records ({issues.length} active records) and never invents statistics.
            </p>
          </div>

          <span className="text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 shrink-0">
            <Cpu className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
            <span>
              {geminiConfigured
                ? 'Gemini 4 Hydrogen Connected'
                : 'Rule-Based Analytics Fallback'}
            </span>
          </span>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500">Suggested Operational Queries</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => void askAssistant(q)}
                className="neo-btn px-3 py-1.5 rounded-xl text-xs font-medium text-slate-700 hover:text-indigo-700 cursor-pointer disabled:opacity-60 text-left"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <label htmlFor="assistant-question" className="sr-only">
            Ask a question about campus operations data
          </label>
          <input
            id="assistant-question"
            type="text"
            maxLength={500}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about pending workload, building hotspots, critical issues..."
            className="flex-1 neo-inset rounded-xl px-4 py-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-indigo-600"
          />
          <button
            type="submit"
            disabled={loading}
            className="neo-btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{loading ? 'Analyzing...' : 'Ask Assistant'}</span>
          </button>
        </form>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-4 pt-2">
          {turns.length === 0 ? (
            <div className="neo-inset rounded-xl p-6 text-center text-xs text-slate-600">
              Select a suggested operational question or type your own above to inspect live campus metrics.
            </div>
          ) : (
            turns.map((turn) => (
              <article
                key={turn.id}
                className="border border-slate-200/80 bg-white/80 rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <p className="text-xs font-semibold text-slate-900">{turn.question}</p>
                  <span className="text-[11px] font-medium text-indigo-700 shrink-0">
                    {turn.response.source === 'gemini' ? 'Gemini AI' : 'Deterministic Engine'}
                  </span>
                </div>

                {turn.response.fallbackReason && (
                  <p className="text-[11px] text-slate-500">{turn.response.fallbackReason}</p>
                )}

                <p className="text-sm text-slate-700 leading-relaxed">{turn.response.answer}</p>

                {turn.response.highlights.length > 0 && (
                  <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4">
                    {turn.response.highlights.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                )}

                {turn.response.referencedIssueIds.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-slate-500">Referenced issues:</span>
                    {turn.response.referencedIssueIds.map((refId) => {
                      const target = issueById.get(refId);
                      return (
                        <button
                          key={refId}
                          type="button"
                          onClick={() => target && onSelectIssue(target)}
                          disabled={!target}
                          className="neo-btn px-2.5 py-1 rounded-lg text-[11px] font-mono-data text-indigo-700 cursor-pointer disabled:opacity-50"
                        >
                          {refId}
                        </button>
                      );
                    })}
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      </section>

      {/* Right 5 cols: Duplicate Review Queue & Scoring Transparency */}
      <aside className="space-y-6 lg:col-span-5">
        <section className="neo-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <GitMerge className="w-4 h-4 text-amber-700" aria-hidden="true" />
              <span>Duplicate Review Queue ({pendingDuplicates.length})</span>
            </h3>
          </div>
          <p className="text-xs text-slate-600">
            Similar reports are flagged automatically using token & trigram similarity, never merged without administrator confirmation.
          </p>

          {pendingDuplicates.length === 0 ? (
            <div className="neo-inset rounded-xl p-4 text-xs text-slate-500">
              All flagged duplicate candidates have been reviewed.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingDuplicates.map((issue) => (
                <div
                  key={issue.id}
                  className="border border-amber-200 bg-amber-50/50 rounded-xl p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <PriorityLabel priority={issue.priority} score={issue.priorityScore} />
                    <StatusLabel status={issue.status} />
                  </div>
                  <p className="text-xs font-semibold text-slate-900">{issue.title}</p>
                  <p className="text-[11px] text-slate-600 font-mono-data">
                    Matches {issue.duplicateCandidates[0]?.issueId} (
                    {Math.round((issue.duplicateCandidates[0]?.similarity ?? 0) * 100)}% similarity)
                  </p>
                  <button
                    type="button"
                    onClick={() => onSelectIssue(issue)}
                    className="neo-btn w-full py-1.5 rounded-lg text-xs font-medium text-amber-900 cursor-pointer"
                  >
                    Review & Confirm Action
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="neo-surface rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Scale className="w-4 h-4 text-indigo-600" aria-hidden="true" />
            <span>Transparent Priority Scoring Algorithm</span>
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Priority is calculated deterministically out of 100 points so every administrator sees why an issue was escalated:
          </p>
          <ul className="space-y-2 text-xs text-slate-700 font-mono-data">
            <li className="flex justify-between border-b border-slate-100 pb-1">
              <span>Reporter Urgency (Low 10 → Crit 40)</span>
              <span>40 pts</span>
            </li>
            <li className="flex justify-between border-b border-slate-100 pb-1">
              <span>Operational Impact Scope</span>
              <span>25 pts</span>
            </li>
            <li className="flex justify-between border-b border-slate-100 pb-1">
              <span>Category Risk Weight</span>
              <span>20 pts</span>
            </li>
            <li className="flex justify-between">
              <span>Acute Hazard Keyword Signals</span>
              <span>15 pts</span>
            </li>
          </ul>
          <div className="neo-inset rounded-xl p-3 text-xs text-slate-600 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Guardrail: AI never overrides safety flags or auto-closes issues; safety-related tickets enforce human supervisor verification.
            </span>
          </div>
        </section>
      </aside>
    </div>
  );
}
