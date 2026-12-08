import { useState } from 'react';
import { Database, RotateCcw, Save, ShieldAlert, Trash2 } from 'lucide-react';
import type { HealthStatus } from '../services/apiClient';
import type { DepartmentConfig } from '../types/campus';

interface SettingsPageProps {
  departments: DepartmentConfig[];
  health: HealthStatus | null;
  firestoreOnline: boolean | null;
  sampleCount: number;
  userCount: number;
  onSaveDepartment: (departmentId: string, slaHours: number, leadTitle: string) => Promise<void>;
  onLoadSampleData: () => Promise<void>;
  onClearSampleData: () => Promise<void>;
}

export function SettingsPage({
  departments,
  health,
  firestoreOnline,
  sampleCount,
  userCount,
  onSaveDepartment,
  onLoadSampleData,
  onClearSampleData,
}: SettingsPageProps) {
  const [drafts, setDrafts] = useState<Record<string, { slaHours: number; leadTitle: string }>>({});
  const [savingDeptId, setSavingDeptId] = useState<string | null>(null);
  const [datasetBusy, setDatasetBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  function getDraft(dept: DepartmentConfig) {
    return (
      drafts[dept.id] ?? {
        slaHours: dept.slaHours,
        leadTitle: dept.leadTitle,
      }
    );
  }

  async function handleSaveDept(dept: DepartmentConfig) {
    const draft = getDraft(dept);
    const trimmedLead = (draft.leadTitle.trim() || dept.leadTitle).trim();
    if (trimmedLead.length < 2) {
      setFeedback('Department lead title must be at least 2 characters.');
      return;
    }
    setSavingDeptId(dept.id);
    setFeedback(null);
    try {
      await onSaveDepartment(
        dept.id,
        Math.max(1, Math.min(720, Number(draft.slaHours) || dept.slaHours)),
        trimmedLead.slice(0, 100)
      );
      setFeedback(`Updated SLA target for ${dept.name}.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update department SLA.');
    } finally {
      setSavingDeptId(null);
    }
  }

  async function handleLoadSample() {
    setDatasetBusy(true);
    setFeedback(null);
    try {
      await onLoadSampleData();
      setFeedback('Loaded 8 demonstration campus records into Firestore.');
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Unable to load sample demonstration records.'
      );
    } finally {
      setDatasetBusy(false);
    }
  }

  async function handleClearSample() {
    setDatasetBusy(true);
    setFeedback(null);
    try {
      await onClearSampleData();
      setFeedback('Cleared sample demonstration records while preserving user-submitted issues.');
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Unable to clear sample demonstration records.'
      );
    } finally {
      setDatasetBusy(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {feedback && (
        <div
          role="status"
          className="neo-surface rounded-2xl px-5 py-3 text-xs font-medium text-indigo-800"
        >
          {feedback}
        </div>
      )}

      {/* System Capability Summary */}
      <section className="neo-surface rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-display font-semibold text-slate-900">
          Platform Integration & AI Configuration
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="neo-inset rounded-xl p-4 space-y-1">
            <p className="text-slate-500 font-medium">Firestore Persistence</p>
            <p className="text-sm font-semibold text-slate-900">
              {firestoreOnline ? 'Connected to Firestore Enterprise' : 'Connection Check Pending / Offline'}
            </p>
            <p className="text-slate-600 font-mono-data">
              {userCount} user-submitted · {sampleCount} sample records
            </p>
          </div>

          <div className="neo-inset rounded-xl p-4 space-y-1">
            <p className="text-slate-500 font-medium">Server-Side Intelligence Engine</p>
            <p className="text-sm font-semibold text-slate-900">
              {health?.geminiConfigured
                ? 'Gemini 4 Hydrogen Active'
                : 'Deterministic Rule Fallback Active'}
            </p>
            <p className="text-slate-600">
              API credentials are managed server-side via environment configuration.
            </p>
          </div>
        </div>
      </section>

      {/* Sample Dataset Management */}
      <section className="neo-surface rounded-2xl p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-display font-semibold text-slate-900 flex items-center gap-2">
            <Database className="w-4 h-4 text-indigo-600" aria-hidden="true" />
            <span>Demonstration Dataset Controls</span>
          </h2>
          <p className="text-xs text-slate-600">
            Sample records are strictly tagged as <span className="font-mono-data">dataOrigin: &quot;sample&quot;</span> so judges and operators can distinguish demonstration scenarios from real user-submitted issues.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={datasetBusy}
            onClick={handleLoadSample}
            className="neo-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium text-slate-800 cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Load / Restore Sample Dataset (8 Issues)</span>
          </button>

          <button
            type="button"
            disabled={datasetBusy || sampleCount === 0}
            onClick={handleClearSample}
            className="neo-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium text-rose-700 cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear Sample Records Only</span>
          </button>
        </div>
      </section>

      {/* Department SLA Targets */}
      <section className="neo-surface rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-display font-semibold text-slate-900">
            Department SLA & Operations Leads
          </h2>
          <p className="text-xs text-slate-600">
            Updates persist directly to the Firestore <span className="font-mono-data">departments</span> collection.
          </p>
        </div>

        <div className="space-y-3">
          {departments.map((dept) => {
            const draft = getDraft(dept);
            return (
              <div
                key={dept.id}
                className="neo-inset rounded-xl p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
              >
                <div className="md:col-span-4">
                  <p className="text-xs font-semibold text-slate-900">{dept.name}</p>
                </div>
                <div className="md:col-span-4">
                  <label className="sr-only" htmlFor={`lead-${dept.id}`}>
                    Lead Title for {dept.name}
                  </label>
                  <input
                    id={`lead-${dept.id}`}
                    type="text"
                    maxLength={100}
                    value={draft.leadTitle}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [dept.id]: { ...draft, leadTitle: e.target.value },
                      }))
                    }
                    className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                  />
                </div>
                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="sr-only" htmlFor={`sla-${dept.id}`}>
                    SLA Hours for {dept.name}
                  </label>
                  <input
                    id={`sla-${dept.id}`}
                    type="number"
                    min={1}
                    max={720}
                    value={draft.slaHours}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [dept.id]: { ...draft, slaHours: Number(e.target.value) },
                      }))
                    }
                    className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono-data text-slate-900"
                  />
                  <span className="text-xs text-slate-500">h</span>
                </div>
                <div className="md:col-span-2 flex justify-end">
                  <button
                    type="button"
                    disabled={savingDeptId === dept.id}
                    onClick={() => void handleSaveDept(dept)}
                    className="neo-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-indigo-700 cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{savingDeptId === dept.id ? 'Saving' : 'Save'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Open Demonstration Disclosure */}
      <section className="neo-surface rounded-2xl p-6 space-y-2 border border-amber-200/80">
        <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-700" aria-hidden="true" />
          <span>Public Demonstration Security Notice</span>
        </h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Per demonstration requirements, CampusMind omits login screens so evaluators can immediately inspect every workflow. Do not enter personal, student, or confidential institutional data. Before production campus deployment, enable Firebase Authentication and role-based access controls on all administrative mutations.
        </p>
      </section>
    </div>
  );
}
