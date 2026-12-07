import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WorkspaceLayout } from './layout/WorkspaceLayout';
import { ConsolePanel } from '../components/console/ConsolePanel';
import { CodeEditor, type CodeEditorHandle } from '../components/editor/CodeEditor';
import { FileTabs } from '../components/editor/FileTabs';
import { FindReplaceBar } from '../components/editor/FindReplaceBar';
import { FileExplorer } from '../components/explorer/FileExplorer';
import { HeaderBar } from '../components/header/HeaderBar';
import { PreviewPanel } from '../components/preview/PreviewPanel';
import { formatCodeByLanguage } from '../editor/formatting/formatCode';
import { resolveRunPlan } from '../p5/sandbox/iframeTemplate';
import { useProjectStore } from '../stores/useProjectStore';
import { useRuntimeStore } from '../stores/useRuntimeStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { SketchFile } from '../types/project';
import { debounce } from '../utils/debounce';

const ProjectManagerModal = lazy(() =>
  import('../components/project-manager/ProjectManagerModal').then((m) => ({
    default: m.ProjectManagerModal,
  })),
);

const SettingsModal = lazy(() =>
  import('../components/settings/SettingsModal').then((m) => ({
    default: m.SettingsModal,
  })),
);

const InfoModal = lazy(() =>
  import('../components/header/InfoModal').then((m) => ({
    default: m.InfoModal,
  })),
);

export function App() {
  const editorRef = useRef<CodeEditorHandle>(null);

  const settingsHydrated = useSettingsStore((s) => s.hydrated);
  const hydrateSettings = useSettingsStore((s) => s.hydrateSettings);
  const autoSave = useSettingsStore((s) => s.settings.autoSave);
  const autoRun = useSettingsStore((s) => s.settings.autoRun);
  const tabSize = useSettingsStore((s) => s.settings.tabSize);
  const explorerWidth = useSettingsStore((s) => s.settings.explorerWidth);

  const projectsHydrated = useProjectStore((s) => s.hydrated);
  const hydrateProjects = useProjectStore((s) => s.hydrateProjects);
  const projects = useProjectStore((s) => s.projects);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const updateFileContent = useProjectStore((s) => s.updateFileContent);
  const saveActiveProjectNow = useProjectStore((s) => s.saveActiveProjectNow);

  const isFullscreen = useRuntimeStore((s) => s.isFullscreen);
  const runMode = useRuntimeStore((s) => s.runMode);
  const requestRun = useRuntimeStore((s) => s.requestRun);
  const requestRestart = useRuntimeStore((s) => s.requestRestart);
  const setFullscreen = useRuntimeStore((s) => s.setFullscreen);

  const [projectsOpen, setProjectsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [showReplace, setShowReplace] = useState(false);

  useEffect(() => {
    void Promise.all([hydrateSettings(), hydrateProjects()]);
  }, [hydrateSettings, hydrateProjects]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId],
  );

  const activeFile = useMemo(() => {
    if (!activeProject || !activeProject.activeFileId) return null;
    return (
      activeProject.files.find((f) => f.id === activeProject.activeFileId) ??
      null
    );
  }, [activeProject]);

  const triggerRun = useCallback(() => {
    const proj = useProjectStore.getState().getActiveProject();
    const file = useProjectStore.getState().getActiveFile();
    const state = useRuntimeStore.getState();
    if (!proj) return;

    if (state.status === 'paused') {
      state.requestRun();
      return;
    }

    const plan = resolveRunPlan(
      proj.files,
      state.runMode,
      file?.name ?? null,
    );
    requestRun({
      mode: plan.mode,
      targetFilePath: file?.name ?? null,
      runningFilePaths: plan.runningFilePaths,
      label: plan.targetLabel,
    });
  }, [requestRun]);

  const triggerRestart = useCallback(() => {
    const proj = useProjectStore.getState().getActiveProject();
    const file = useProjectStore.getState().getActiveFile();
    const mode = useRuntimeStore.getState().runMode;
    if (!proj) return;

    const plan = resolveRunPlan(proj.files, mode, file?.name ?? null);
    requestRestart({
      mode: plan.mode,
      targetFilePath: file?.name ?? null,
      runningFilePaths: plan.runningFilePaths,
      label: plan.targetLabel,
    });
  }, [requestRestart]);

  const handleRunSpecificFile = useCallback(
    (file: SketchFile) => {
      const proj = useProjectStore.getState().getActiveProject();
      if (!proj) return;
      useProjectStore.getState().setActiveFile(file.id);
      const plan = resolveRunPlan(proj.files, 'active-file', file.name);
      requestRestart({
        mode: 'active-file',
        targetFilePath: file.name,
        runningFilePaths: plan.runningFilePaths,
        label: plan.targetLabel,
      });
    },
    [requestRestart],
  );

  const debouncedAutoRun = useMemo(
    () =>
      debounce(() => {
        const proj = useProjectStore.getState().getActiveProject();
        const file = useProjectStore.getState().getActiveFile();
        const state = useRuntimeStore.getState();
        if (!proj) return;
        const plan = resolveRunPlan(proj.files, state.runMode, file?.name ?? null);
        state.requestRestart({
          mode: plan.mode,
          targetFilePath: file?.name ?? null,
          runningFilePaths: plan.runningFilePaths,
          label: plan.targetLabel,
        });
      }, 650),
    [],
  );

  useEffect(() => {
    return () => debouncedAutoRun.cancel();
  }, [debouncedAutoRun]);

  const handleEditorChange = useCallback(
    (content: string) => {
      if (!activeFile) return;
      updateFileContent(activeFile.id, content, autoSave);
      if (autoRun) {
        debouncedAutoRun();
      }
    },
    [activeFile, autoSave, autoRun, updateFileContent, debouncedAutoRun],
  );

  const handleFormatCode = useCallback(async () => {
    if (!activeFile) return;
    const formatted = await formatCodeByLanguage(
      activeFile.content,
      activeFile.language,
      tabSize,
    );
    editorRef.current?.setFormattedCode(formatted);
    updateFileContent(activeFile.id, formatted, autoSave);
  }, [activeFile, tabSize, autoSave, updateFileContent]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      useProjectStore.getState().flushPendingSave();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const handleToggleSearch = useCallback(() => {
    setSearchOpen((prev) => {
      if (!prev) {
        setShowReplace(false);
        return true;
      }
      return false;
    });
  }, []);

  const handleOpenFind = useCallback(() => {
    setSearchOpen(true);
    setShowReplace(false);
  }, []);

  const handleOpenReplace = useCallback(() => {
    setSearchOpen((prev) => {
      if (prev && showReplace) {
        setShowReplace(false);
        return false;
      }
      setShowReplace(true);
      return true;
    });
  }, [showReplace]);

  const getEditorView = useCallback(
    () => editorRef.current?.getView() ?? null,
    [],
  );

  // Global shortcuts (avoid browser Ctrl+S / Ctrl+F conflicts; F11 intentionally removed)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveActiveProjectNow();
        return;
      }
      if (mod && e.key === 'Enter') {
        e.preventDefault();
        triggerRun();
        return;
      }
      if (mod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleOpenFind();
        return;
      }
      if (mod && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        handleOpenReplace();
        return;
      }
      if (e.key === 'Escape' && isFullscreen) {
        setFullscreen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    saveActiveProjectNow,
    triggerRun,
    handleOpenFind,
    handleOpenReplace,
    isFullscreen,
    setFullscreen,
  ]);

  if (!settingsHydrated || !projectsHydrated || !activeProject) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#111315] text-[#9aa4b2] text-xs font-mono">
        Loading workspace...
      </div>
    );
  }

  void runMode;

  return (
    <>
      <WorkspaceLayout
        header={
          <HeaderBar
            onRun={triggerRun}
            onRestart={triggerRestart}
            onOpenProjects={() => setProjectsOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenInfo={() => setInfoOpen(true)}
            onFormatCode={() => void handleFormatCode()}
            onToggleSearch={handleToggleSearch}
          />
        }
        sidebarPane={
          <FileExplorer
            width={explorerWidth}
            onRunSpecificFile={handleRunSpecificFile}
          />
        }
        editorPane={
          <div className="flex-1 min-h-0 flex flex-col h-full">
            <FileTabs
              searchOpen={searchOpen}
              onFormat={() => void handleFormatCode()}
              onToggleSearch={handleToggleSearch}
            />
            <FindReplaceBar
              open={searchOpen && Boolean(activeFile)}
              showReplace={showReplace}
              onToggleReplace={() => setShowReplace((v) => !v)}
              onClose={() => setSearchOpen(false)}
              getEditorView={getEditorView}
            />
            {activeFile ? (
              <CodeEditor
                ref={editorRef}
                fileId={activeFile.id}
                language={activeFile.language}
                initialContent={activeFile.content}
                onChange={handleEditorChange}
                onRun={triggerRun}
                onSave={() => void saveActiveProjectNow()}
                onFormat={() => void handleFormatCode()}
                onOpenFind={handleOpenFind}
                onOpenReplace={handleOpenReplace}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-[11px] text-[var(--text-secondary)] gap-2.5 select-none">
                <p>No file tab is currently open.</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => useRuntimeStore.getState().setExplorerOpen(true)}
                    className="px-2.5 py-1 rounded-[3px] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--text-primary)] cursor-pointer"
                  >
                    Open File Explorer
                  </button>
                  {activeProject.files[0] && (
                    <button
                      type="button"
                      onClick={() =>
                        useProjectStore
                          .getState()
                          .setActiveFile(
                            (
                              activeProject.files.find(
                                (f) => f.name.toLowerCase() === 'sketch0.js',
                              ) ?? activeProject.files[0]
                            ).id,
                          )
                      }
                      className="px-2.5 py-1 rounded-[3px] border border-emerald-500/40 bg-[var(--accent-run)] hover:bg-[var(--accent-run-hover)] text-white cursor-pointer"
                    >
                      Open sketch0.js
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        }
        previewPane={<PreviewPanel onRun={triggerRun} />}
        consolePane={<ConsolePanel />}
      />

      {/* Floating Exit Fullscreen button when fullscreen preview was entered via menu */}
      {isFullscreen && (
        <button
          type="button"
          onClick={() => setFullscreen(false)}
          className="fixed top-3 right-3 z-50 px-2.5 py-1 rounded-[3px] bg-[var(--surface-elevated)]/90 border border-[var(--border-strong)] text-[11px] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] shadow-lg cursor-pointer"
        >
          Exit Fullscreen (Esc)
        </button>
      )}

      <Suspense fallback={null}>
        {projectsOpen && (
          <ProjectManagerModal
            open={projectsOpen}
            onClose={() => setProjectsOpen(false)}
          />
        )}
        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            onFormatCode={() => void handleFormatCode()}
          />
        )}
        {infoOpen && (
          <InfoModal open={infoOpen} onClose={() => setInfoOpen(false)} />
        )}
      </Suspense>
    </>
  );
}

export default App;
