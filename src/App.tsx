/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { IssueDetailModal } from './components/IssueDetailModal';
import { LoadingState } from './components/StatusIndicator';
import { useCampusOperations } from './hooks/useCampusOperations';
import { AppShell } from './layouts/AppShell';
import { OverviewPage } from './pages/OverviewPage';
import type { ActiveView, CampusIssue } from './types/campus';

const ReportIssuePage = lazy(() =>
  import('./pages/ReportIssuePage').then((m) => ({ default: m.ReportIssuePage }))
);
const IssueManagementPage = lazy(() =>
  import('./pages/IssueManagementPage').then((m) => ({ default: m.IssueManagementPage }))
);
const DepartmentOperationsPage = lazy(() =>
  import('./pages/DepartmentOperationsPage').then((m) => ({
    default: m.DepartmentOperationsPage,
  }))
);
const CampusAnalyticsPage = lazy(() =>
  import('./pages/CampusAnalyticsPage').then((m) => ({ default: m.CampusAnalyticsPage }))
);
const AiIntelligencePage = lazy(() =>
  import('./pages/AiIntelligencePage').then((m) => ({ default: m.AiIntelligencePage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

function CampusMindWorkspace() {
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [selectedIssue, setSelectedIssue] = useState<CampusIssue | null>(null);

  const {
    issues,
    departments,
    history,
    notifications,
    loading,
    refreshing,
    error,
    health,
    firestoreOnline,
    refreshWorkspace,
    submitIssue,
    updateIssue,
    dismissNotification,
    saveDepartmentSettings,
    loadSampleDataset,
    clearSampleDataset,
  } = useCampusOperations();

  const sampleCount = issues.filter((i) => i.dataOrigin === 'sample').length;
  const userCount = issues.length - sampleCount;

  function handleInspectIssueById(issueId: string) {
    const match = issues.find((i) => i.id === issueId);
    if (match) {
      setSelectedIssue(match);
    } else {
      setActiveView('issues');
    }
  }

  const selectedIssueSlaHours = selectedIssue
    ? departments.find((d) => d.name === selectedIssue.assignedDepartment)?.slaHours ?? 12
    : 12;

  return (
    <AppShell
      activeView={activeView}
      onNavigate={setActiveView}
      onRefresh={() => void refreshWorkspace()}
      refreshing={refreshing}
      notifications={notifications}
      onDismissNotification={(id) => void dismissNotification(id)}
      onInspectIssueById={handleInspectIssueById}
    >
      {error && (
        <div
          role="alert"
          className="mb-5 neo-surface border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-800"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void refreshWorkspace()}
            className="neo-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-800 cursor-pointer self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {loading ? (
        <LoadingState label="Connecting to Firestore and loading campus operations..." />
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={activeView}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            <Suspense fallback={<LoadingState label="Loading module..." />}>
              {activeView === 'overview' && (
                <OverviewPage
                  issues={issues}
                  departments={departments}
                  history={history}
                  onSelectIssue={setSelectedIssue}
                  onNavigate={setActiveView}
                />
              )}

              {activeView === 'report' && (
                <ReportIssuePage
                  existingIssues={issues}
                  onSubmitIssue={submitIssue}
                  onNavigate={setActiveView}
                />
              )}

              {activeView === 'issues' && (
                <IssueManagementPage
                  issues={issues}
                  onSelectIssue={setSelectedIssue}
                />
              )}

              {activeView === 'departments' && (
                <DepartmentOperationsPage
                  issues={issues}
                  departments={departments}
                  onSelectIssue={setSelectedIssue}
                  onQuickTransition={updateIssue}
                />
              )}

              {activeView === 'analytics' && (
                <CampusAnalyticsPage
                  issues={issues}
                  departments={departments}
                  onSelectIssue={setSelectedIssue}
                />
              )}

              {activeView === 'intelligence' && (
                <AiIntelligencePage
                  issues={issues}
                  geminiConfigured={health?.geminiConfigured ?? null}
                  onSelectIssue={setSelectedIssue}
                />
              )}

              {activeView === 'settings' && (
                <SettingsPage
                  departments={departments}
                  health={health}
                  firestoreOnline={firestoreOnline}
                  sampleCount={sampleCount}
                  userCount={userCount}
                  onSaveDepartment={saveDepartmentSettings}
                  onLoadSampleData={loadSampleDataset}
                  onClearSampleData={clearSampleDataset}
                />
              )}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      )}

      <IssueDetailModal
        issue={selectedIssue}
        historyEntries={history}
        slaHours={selectedIssueSlaHours}
        onClose={() => setSelectedIssue(null)}
        onSave={updateIssue}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <CampusMindWorkspace />
      </MotionConfig>
    </ErrorBoundary>
  );
}
