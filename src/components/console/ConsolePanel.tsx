import { AlertTriangle, Ban, Info, Terminal, Trash2, X } from 'lucide-react';
import { useProjectStore } from '../../stores/useProjectStore';
import { useRuntimeStore } from '../../stores/useRuntimeStore';
import { formatClockTime } from '../../utils/formatTime';

export function ConsolePanel() {
  const consoleEntries = useRuntimeStore((s) => s.consoleEntries);
  const activeTab = useRuntimeStore((s) => s.activeConsoleTab);
  const status = useRuntimeStore((s) => s.status);
  const canvasMetrics = useRuntimeStore((s) => s.canvasMetrics);
  const setActiveTab = useRuntimeStore((s) => s.setActiveConsoleTab);
  const clearConsole = useRuntimeStore((s) => s.clearConsole);
  const setConsoleOpen = useRuntimeStore((s) => s.setConsoleOpen);
  const jumpToLocation = useRuntimeStore((s) => s.jumpToLocation);

  const project = useProjectStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? null,
  );
  const setActiveFile = useProjectStore((s) => s.setActiveFile);

  const errors = consoleEntries.filter((e) => e.level === 'error');
  const visibleEntries =
    activeTab === 'errors' ? errors : consoleEntries;

  const handleEntryClick = (line?: number, column?: number, fileName?: string) => {
    if (!line) return;
    if (fileName && project) {
      const lowerTarget = fileName.toLowerCase();
      const targetFile = project.files.find(
        (f) =>
          f.name.toLowerCase() === lowerTarget ||
          f.name.split('/').pop()?.toLowerCase() === lowerTarget,
      );
      if (targetFile && targetFile.id !== project.activeFileId) {
        setActiveFile(targetFile.id);
      }
    }
    jumpToLocation(line, column, fileName);
  };

  return (
    <div className="h-full flex flex-col bg-[var(--surface-bg)] text-xs">
      <div className="h-8 shrink-0 flex items-center justify-between px-3 border-b border-[var(--border-subtle)] select-none">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('console')}
            className={`inline-flex items-center gap-1.5 h-6 px-2 rounded text-xs cursor-pointer ${
              activeTab === 'console'
                ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Terminal className="w-3 h-3" />
            Console
            <span className="text-[10px] text-[var(--text-muted)]">
              ({consoleEntries.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('errors')}
            className={`inline-flex items-center gap-1.5 h-6 px-2 rounded text-xs cursor-pointer ${
              activeTab === 'errors'
                ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <AlertTriangle className="w-3 h-3" />
            Errors
            {errors.length > 0 && (
              <span className="px-1 rounded-full bg-red-500/80 text-white text-[10px] font-mono">
                {errors.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('info')}
            className={`inline-flex items-center gap-1.5 h-6 px-2 rounded text-xs cursor-pointer ${
              activeTab === 'info'
                ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Info className="w-3 h-3" />
            Information
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={clearConsole}
            title="Clear console"
            aria-label="Clear console"
            className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setConsoleOpen(false)}
            title="Close console panel"
            aria-label="Close console panel"
            className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto font-mono text-[11px] divide-y divide-[var(--border-subtle)]/50">
        {activeTab === 'info' ? (
          <div className="p-3 space-y-1.5 font-sans text-xs text-[var(--text-secondary)]">
            <div>
              <span className="text-[var(--text-muted)]">Execution status: </span>
              <span className="text-[var(--text-primary)] capitalize">{status}</span>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">Canvas: </span>
              <span className="text-[var(--text-primary)] font-mono">
                {canvasMetrics && canvasMetrics.width > 0
                  ? `${canvasMetrics.width}×${canvasMetrics.height} (${canvasMetrics.renderer ?? '2D'}, ${canvasMetrics.fps} FPS)`
                  : 'No active canvas'}
              </span>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">Runtime: </span>
              <span className="text-[var(--text-primary)]">
                p5.js 2.4.0 (isolated iframe sandbox)
              </span>
            </div>
          </div>
        ) : visibleEntries.length === 0 ? (
          <div className="h-full flex items-center justify-center text-[var(--text-muted)] font-sans text-xs gap-1.5">
            <Ban className="w-3.5 h-3.5" />
            <span>
              {activeTab === 'errors' ? 'No runtime or syntax errors' : 'Console output is empty'}
            </span>
          </div>
        ) : (
          visibleEntries.map((entry) => {
            const isError = entry.level === 'error';
            const isWarn = entry.level === 'warn';
            const clickable = Boolean(entry.line);
            return (
              <div
                key={entry.id}
                onClick={() =>
                  clickable &&
                  handleEntryClick(entry.line, entry.column, entry.fileName)
                }
                className={`px-3 py-1.5 flex items-start justify-between gap-3 ${
                  isError
                    ? 'bg-red-500/10 text-[var(--error-text)]'
                    : isWarn
                      ? 'bg-amber-500/10 text-[var(--warn-text)]'
                      : 'text-[var(--text-primary)]'
                } ${clickable ? 'cursor-pointer hover:bg-[var(--hover-surface)]' : ''}`}
              >
                <div className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                  <span className="text-[var(--text-muted)] mr-2">
                    [{formatClockTime(entry.timestamp)}]
                  </span>
                  {entry.message}
                </div>
                {entry.line && (
                  <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded-[2px] bg-black/25 text-[var(--accent-focus)] underline">
                    {entry.fileName ?? 'sketch0.js'}:{entry.line}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
