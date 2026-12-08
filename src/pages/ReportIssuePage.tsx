import { useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, ImagePlus, Send, Trash2 } from 'lucide-react';
import { analyzeIssueViaApi } from '../services/apiClient';
import {
  AFFECTED_SCOPES,
  CAMPUS_BUILDINGS,
  CATEGORIES,
  FIELD_LIMITS,
  URGENCY_LEVELS,
  type ActiveView,
  type AffectedScope,
  type CampusIssue,
  type IssueAnalysisResponse,
  type IssueCategory,
  type UrgencyLevel,
} from '../types/campus';
import { TriageResultPanel } from '../components/TriageResultPanel';

interface ReportIssuePageProps {
  existingIssues: CampusIssue[];
  onSubmitIssue: (params: {
    title: string;
    description: string;
    location: string;
    reportedCategory: IssueCategory;
    urgency: UrgencyLevel;
    affectedScope: AffectedScope;
    analysis: IssueAnalysisResponse;
    attachmentName?: string;
    attachmentMimeType?: string;
  }) => Promise<CampusIssue>;
  onNavigate: (view: ActiveView) => void;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export function ReportIssuePage({
  existingIssues,
  onSubmitIssue,
  onNavigate,
}: ReportIssuePageProps) {
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState<string>(CAMPUS_BUILDINGS[0]);
  const [category, setCategory] = useState<IssueCategory>('Infrastructure');
  const [urgency, setUrgency] = useState<UrgencyLevel>('Medium');
  const [affectedScope, setAffectedScope] = useState<AffectedScope>('Classroom / Lab');
  const [description, setDescription] = useState('');

  const [attachment, setAttachment] = useState<{
    fileName: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    base64Data: string;
    previewUrl: string;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<{
    issue: CampusIssue;
    analysis: IssueAnalysisResponse;
  } | null>(null);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_TYPES)[number])) {
      setError('Supporting image must be JPEG, PNG, or WebP format.');
      return;
    }

    if (file.size > FIELD_LIMITS.maxAttachmentBytes) {
      setError('Supporting image must be 2 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64Part = result.split(',')[1] ?? '';
      if (!base64Part) {
        setError('Unable to read image file.');
        return;
      }
      setAttachment({
        fileName: file.name,
        mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
        base64Data: base64Part,
        previewUrl: result,
      });
    };
    reader.onerror = () => {
      setError('Failed to read the selected image file. Please try another photo.');
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    const trimmedLoc = location.trim();

    if (trimmedTitle.length < FIELD_LIMITS.titleMin) {
      setError(`Issue title must be at least ${FIELD_LIMITS.titleMin} characters.`);
      return;
    }
    if (trimmedLoc.length < FIELD_LIMITS.locationMin) {
      setError('Please enter a valid campus building or room location.');
      return;
    }
    if (trimmedDesc.length < FIELD_LIMITS.descriptionMin) {
      setError(`Detailed description must be at least ${FIELD_LIMITS.descriptionMin} characters.`);
      return;
    }

    setSubmitting(true);
    try {
      const analysis = await analyzeIssueViaApi({
        title: trimmedTitle,
        description: trimmedDesc,
        location: trimmedLoc,
        category,
        urgency,
        affectedScope,
        existingIssues,
        imageAttachment: attachment
          ? {
              fileName: attachment.fileName,
              mimeType: attachment.mimeType,
              base64Data: attachment.base64Data,
            }
          : undefined,
      });

      const created = await onSubmitIssue({
        title: trimmedTitle,
        description: trimmedDesc,
        location: trimmedLoc,
        reportedCategory: category,
        urgency,
        affectedScope,
        analysis,
        attachmentName: attachment?.fileName,
        attachmentMimeType: attachment?.mimeType,
      });

      setSubmittedRecord({ issue: created, analysis });
      setTitle('');
      setDescription('');
      setAttachment(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit issue report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Intake Form */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="neo-surface rounded-2xl p-6 md:p-7 space-y-5 lg:col-span-7"
      >
        <div className="space-y-1 border-b border-slate-200/80 pb-4">
          <h2 className="text-lg font-display font-semibold text-slate-900">
            Smart Campus Issue Intake
          </h2>
          <p className="text-xs text-slate-600">
            Submitted reports are persisted to Firestore and analyzed by Gemini AI (with deterministic rule fallback) for categorization, priority scoring, department routing, and duplicate checks.
          </p>
        </div>

        <div>
          <label htmlFor="issue-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Issue Title <span className="text-rose-600">*</span>
          </label>
          <input
            id="issue-title"
            type="text"
            required
            maxLength={FIELD_LIMITS.titleMax}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Flickering overhead lights and tripped outlet in Lecture Hall 202"
            className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-indigo-600"
          />
          <p className="mt-1 text-[11px] text-slate-500 font-mono-data">
            {title.length}/{FIELD_LIMITS.titleMax} characters
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="issue-location"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Campus Building / Location <span className="text-rose-600">*</span>
            </label>
            <input
              id="issue-location"
              type="text"
              list="campus-buildings-list"
              required
              maxLength={FIELD_LIMITS.locationMax}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Select or type building & room"
              className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-indigo-600"
            />
            <datalist id="campus-buildings-list">
              {CAMPUS_BUILDINGS.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </div>

          <div>
            <label
              htmlFor="issue-category"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Issue Category <span className="text-rose-600">*</span>
            </label>
            <select
              id="issue-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as IssueCategory)}
              className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-indigo-600"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="issue-urgency"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Urgency Level <span className="text-rose-600">*</span>
            </label>
            <select
              id="issue-urgency"
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as UrgencyLevel)}
              className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-indigo-600"
            >
              {URGENCY_LEVELS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="issue-scope"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Affected Operational Scope
            </label>
            <select
              id="issue-scope"
              value={affectedScope}
              onChange={(e) => setAffectedScope(e.target.value as AffectedScope)}
              className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-indigo-600"
            >
              {AFFECTED_SCOPES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="issue-description"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Detailed Description <span className="text-rose-600">*</span>
          </label>
          <textarea
            id="issue-description"
            rows={4}
            required
            maxLength={FIELD_LIMITS.descriptionMax}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe exact symptoms, room/floor details, safety observations, and impact on classes or operations..."
            className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-2 focus:outline-indigo-600"
          />
          <p className="mt-1 text-[11px] text-slate-500 font-mono-data">
            {description.length}/{FIELD_LIMITS.descriptionMax} characters (min {FIELD_LIMITS.descriptionMin})
          </p>
        </div>

        <div>
          <span
            id="issue-attachment-label"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Optional Supporting Image (JPEG, PNG, WebP · max 2 MB)
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="issue-attachment"
              aria-labelledby="issue-attachment-label"
              className="neo-btn inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-700 cursor-pointer"
            >
              <ImagePlus className="w-4 h-4 text-indigo-600" aria-hidden="true" />
              <span>{attachment ? 'Replace Image' : 'Attach Photo'}</span>
              <input
                id="issue-attachment"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
            {attachment && (
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span className="font-mono-data truncate max-w-[200px]">
                  {attachment.fileName}
                </span>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  aria-label="Remove attached image"
                  className="text-rose-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </div>
            )}
          </div>
          {attachment && (
            <div className="mt-3">
              <img
                src={attachment.previewUrl}
                alt="Preview of uploaded campus issue attachment"
                className="h-28 w-auto rounded-xl border border-slate-200 object-cover"
              />
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="neo-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium cursor-pointer disabled:opacity-60"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? 'Analyzing & Saving...' : 'Submit & Run Intelligent Triage'}</span>
          </button>
        </div>
      </form>

      {/* Right Column: Live Triage Result or Transparent Scoring Explanation */}
      <aside className="space-y-5 lg:col-span-5" aria-label="Triage analysis details">
        <TriageResultPanel submittedRecord={submittedRecord} onNavigate={onNavigate} />
      </aside>
    </div>
  );
}
