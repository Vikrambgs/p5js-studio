import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  FileArchive,
  FileJson,
  FolderOpen,
  Globe,
  HelpCircle,
  Maximize2,
  Minimize2,
  Moon,
  MoreVertical,
  PanelLeft,
  Pause,
  Play,
  RotateCcw,
  Save,
  Search,
  Settings,
  Sparkles,
  Square,
  Sun,
  Terminal,
  Upload,
} from 'lucide-react';
import { buildStandalonePreviewHtml } from '../../p5/sandbox/iframeTemplate';
import {
  createProjectFromImportedJs,
  downloadJsFile,
  exportProjectAsJson,
  exportProjectAsZip,
  parseImportedProjectJson,
} from '../../services/export/projectExport';
import { useProjectStore } from '../../stores/useProjectStore';
import { useRuntimeStore } from '../../stores/useRuntimeStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { Dropdown } from '../common/Dropdown';
import { TooltipButton } from '../common/TooltipButton';

interface HeaderBarProps {
  onRun: () => void;
  onRestart: () => void;
  onOpenProjects: () => void;
  onOpenSettings: () => void;
  onOpenInfo: () => void;
  onFormatCode: () => void;
  onToggleSearch: () => void;
}

export function HeaderBar({
  onRun,
  onRestart,
  onOpenProjects,
  onOpenSettings,
  onOpenInfo,
  onFormatCode,
  onToggleSearch,
}: HeaderBarProps) {
  const project = useProjectStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? null,
  );
  const saveStatus = useProjectStore((s) => s.saveStatus);
  const renameProject = useProjectStore((s) => s.renameProject);
  const saveActiveProjectNow = useProjectStore((s) => s.saveActiveProjectNow);
  const importProject = useProjectStore((s) => s.importProject);

  const status = useRuntimeStore((s) => s.status);
  const runMode = useRuntimeStore((s) => s.runMode);
  const consoleEntries = useRuntimeStore((s) => s.consoleEntries);
  const consoleOpen = useRuntimeStore((s) => s.consoleOpen);
  const explorerOpen = useRuntimeStore((s) => s.explorerOpen);
  const isFullscreen = useRuntimeStore((s) => s.isFullscreen);
  const setRunMode = useRuntimeStore((s) => s.setRunMode);
  const requestPause = useRuntimeStore((s) => s.requestPause);
  const requestStop = useRuntimeStore((s) => s.requestStop);
  const toggleConsole = useRuntimeStore((s) => s.toggleConsole);
  const toggleExplorer = useRuntimeStore((s) => s.toggleExplorer);
  const setFullscreen = useRuntimeStore((s) => s.setFullscreen);

  const theme = useSettingsStore((s) => s.settings.theme);
  const updateSettings = useSettingsStore((s) => s.updateSettings);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [justSaved, setJustSaved] = useState(false);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const errorCount = consoleEntries.filter((e) => e.level === 'error').length;
  const activeFile =
    project?.files.find((f) => f.id === project.activeFileId) ??
    project?.files[0] ??
    null;

  // Fixed status enablement rules (all buttons always stay mounted so nothing shifts)
  const isRunning = status === 'running';
  const canStop =
    status === 'running' || status === 'paused' || status === 'error';
  const canRestart =
    status === 'running' || status === 'paused' || status === 'error';

  const handleSave = async () => {
    await saveActiveProjectNow();
    setJustSaved(true);
    if (savedTimerRef.current !== null) {
      clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = setTimeout(() => {
      setJustSaved(false);
      savedTimerRef.current = null;
    }, 1400);
  };

  const commitTitle = async () => {
    if (project && titleDraft.trim()) {
      await renameProject(project.id, titleDraft.trim());
    }
    setEditingTitle(false);
  };

  const handleOpenPreviewInNewTab = () => {
    if (!project) return;
    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    const html = buildStandalonePreviewHtml(
      project.files,
      origin,
      project.name,
      runMode,
      activeFile?.name ?? null,
      import.meta.env.BASE_URL,
    );
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (file.name.endsWith('.json')) {
        await importProject(parseImportedProjectJson(text));
      } else if (file.name.endsWith('.js')) {
        await importProject(createProjectFromImportedJs(file.name, text));
      } else {
        throw new Error('Unsupported project import file. Please select a .js or .json file.');
      }
    } catch (err) {
      const runtime = useRuntimeStore.getState();
      runtime.appendConsoleEntry({
        level: 'error',
        message: err instanceof Error ? err.message : 'Failed to import project file.',
      });
      runtime.setConsoleOpen(true);
      runtime.setActiveConsoleTab('errors');
    } finally {
      e.target.value = '';
    }
  };

  const activeFileShortName = activeFile?.name.split('/').pop() ?? 'sketch0.js';

  return (
    <header className="h-9 shrink-0 flex items-center justify-between px-2.5 border-b border-[var(--border-subtle)] bg-[var(--surface-bg)] select-none gap-2">
      {/* Left: Logo + Fixed-width Double-Click Editable Project Title */}
      <div className="flex items-center gap-1.5 min-w-0">
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="w-5 h-5 rounded-[3px] bg-[var(--accent-run)]/15 border border-[var(--accent-run)]/45 flex items-center justify-center">
            <span className="font-mono text-[10px] font-bold text-[var(--accent-focus)]">
              p5
            </span>
          </div>
          <span className="text-[11px] font-semibold tracking-tight text-[var(--text-primary)] hidden lg:inline">
            p5.studio
          </span>
        </div>

        <span className="text-[var(--border-strong)] text-xs hidden sm:inline">
          /
        </span>

        {/* Fixed width container prevents UI controls from shifting left/right; edits only on double-click */}
        <div className="w-24 sm:w-40 h-[26px] shrink-0 flex items-center">
          {project && editingTitle ? (
            <form
              className="w-full"
              onSubmit={(e) => {
                e.preventDefault();
                void commitTitle();
              }}
            >
              <input
                type="text"
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => void commitTitle()}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setEditingTitle(false);
                }}
                aria-label="Project title"
                className="w-full h-[26px] px-2 rounded-[3px] text-[11px] font-medium bg-[var(--app-bg)] border border-[var(--accent-focus)] text-[var(--text-primary)] outline-none"
              />
            </form>
          ) : (
            <button
              type="button"
              onDoubleClick={() => {
                if (!project) return;
                setTitleDraft(project.name);
                setEditingTitle(true);
              }}
              className="w-full h-[26px] px-2 rounded-[3px] text-[11px] font-medium text-[var(--text-primary)] border border-transparent hover:border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] truncate cursor-pointer text-left"
            >
              {project?.name ?? 'Untitled Sketch'}
            </button>
          )}
        </div>

        <span
          className={`hidden xl:inline-block w-12 text-[10px] truncate ${
            saveStatus === 'error'
              ? 'text-red-400'
              : saveStatus === 'saving'
                ? 'text-amber-400'
                : 'text-[var(--text-muted)]'
          }`}
        >
          {saveStatus === 'saving'
            ? 'Saving...'
            : saveStatus === 'error'
              ? 'Error'
              : saveStatus === 'saved'
                ? 'Saved'
                : ''}
        </span>
      </div>

      {/* Center: Execution Group (Merged Play/Pause on far left, Stop, Restart always shown, never shifting) */}
      <div className="flex items-center gap-1 shrink-0">
        <TooltipButton
          label={isRunning ? 'Pause' : status === 'paused' ? 'Resume' : 'Run'}
          shortcut="Ctrl+Enter"
          variant={isRunning ? 'default' : 'primary'}
          active={isRunning}
          icon={
            isRunning ? (
              <Pause className="w-3.5 h-3.5 fill-current text-amber-400" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )
          }
          onClick={isRunning ? requestPause : onRun}
        />

        <TooltipButton
          label="Stop"
          variant={canStop ? 'danger' : 'default'}
          disabled={!canStop}
          icon={<Square className="w-3.5 h-3.5 fill-current" />}
          onClick={requestStop}
        />

        <TooltipButton
          label="Restart"
          disabled={!canRestart}
          icon={<RotateCcw className="w-3.5 h-3.5" />}
          onClick={onRestart}
        />

        <span className="w-px h-4 bg-[var(--border-subtle)] mx-0.5" />

        <TooltipButton
          label={justSaved ? 'Saved' : 'Save'}
          shortcut="Ctrl+S"
          icon={
            justSaved ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )
          }
          onClick={() => void handleSave()}
        />

        <TooltipButton
          label="Open preview in new tab"
          icon={<ExternalLink className="w-3.5 h-3.5" />}
          onClick={handleOpenPreviewInNewTab}
        />
      </div>

      {/* Right: Terminal (fixed size, non-shifting error dot), Theme, 3-Dot Menu */}
      <div className="flex items-center gap-1 shrink-0">
        <TooltipButton
          label="Terminal & Console"
          active={consoleOpen}
          onClick={toggleConsole}
          className="w-[28px] px-0!"
          icon={
            <span className="relative inline-flex items-center justify-center">
              <Terminal className="w-3.5 h-3.5" />
              {errorCount > 0 && (
                <span
                  aria-label={`${errorCount} errors`}
                  className="pointer-events-none absolute -top-1 -right-1 w-2 h-2 rounded-full bg-red-500 ring-1 ring-[var(--surface-bg)]"
                />
              )}
            </span>
          }
        />

        <TooltipButton
          label={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
          tooltipAlign="right"
          icon={
            theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5" />
            ) : (
              <Moon className="w-3.5 h-3.5" />
            )
          }
          onClick={() =>
            updateSettings({ theme: theme === 'dark' ? 'light' : 'dark' })
          }
        />

        <input
          ref={importInputRef}
          type="file"
          accept=".js,.json"
          onChange={handleImportFile}
          className="hidden"
        />

        <Dropdown
          widthClass="w-56"
          trigger={({ isOpen, toggle }) => (
            <TooltipButton
              label="Menu"
              tooltipAlign="right"
              active={isOpen}
              icon={<MoreVertical className="w-3.5 h-3.5" />}
              onClick={toggle}
            />
          )}
        >
          {(close) => (
            <div className="py-1">
              <button
                type="button"
                onClick={() => {
                  toggleExplorer();
                  close();
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-black/15 text-left cursor-pointer"
              >
                <PanelLeft className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>{explorerOpen ? 'Hide File Explorer' : 'Show File Explorer'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenProjects();
                  close();
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-black/15 text-left cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Projects...</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenSettings();
                  close();
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-black/15 text-left cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Editor Settings...</span>
              </button>
              <div className="my-1 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                onClick={() => {
                  setRunMode(runMode === 'index' ? 'active-file' : 'index');
                  close();
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-black/15 text-left cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>
                  {runMode === 'index'
                    ? `Switch Run Target to ${activeFileShortName}`
                    : 'Switch Run Target to index.html'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleSearch();
                  close();
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-1.5 hover:bg-black/15 text-left cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                  <span>Find & Replace</span>
                </span>
                <kbd className="font-mono text-[10px] text-[var(--text-muted)]">
                  Ctrl+F
                </kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  onFormatCode();
                  close();
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-1.5 hover:bg-black/15 text-left cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                  <span>Format Code</span>
                </span>
                <kbd className="font-mono text-[10px] text-[var(--text-muted)]">
                  Shift+Alt+F
                </kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFullscreen(!isFullscreen);
                  close();
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-black/15 text-left cursor-pointer"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                )}
                <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Preview'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleOpenPreviewInNewTab();
                  close();
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-black/15 text-left cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Open Preview in New Tab</span>
              </button>
              <div className="my-1 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                onClick={() => {
                  importInputRef.current?.click();
                  close();
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-black/15 text-left cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Import .js / .json Project</span>
              </button>
              {activeFile && (
                <button
                  type="button"
                  onClick={() => {
                    downloadJsFile(activeFile);
                    close();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-black/15 text-left cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                  <span>Download {activeFileShortName}</span>
                </button>
              )}
              {project && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      exportProjectAsJson(project);
                      close();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-black/15 text-left cursor-pointer"
                  >
                    <FileJson className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    <span>Export Project JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void exportProjectAsZip(project);
                      close();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-black/15 text-left cursor-pointer"
                  >
                    <FileArchive className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    <span>Export Project ZIP</span>
                  </button>
                </>
              )}
              <div className="my-1 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                onClick={() => {
                  onOpenInfo();
                  close();
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-black/15 text-left cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Reference & Shortcuts</span>
              </button>
            </div>
          )}
        </Dropdown>
      </div>
    </header>
  );
}
