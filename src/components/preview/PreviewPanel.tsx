import { Play, AlertCircle, Terminal, Pause } from 'lucide-react';
import { SandboxFrame } from '../../p5/sandbox/SandboxFrame';
import { useProjectStore } from '../../stores/useProjectStore';
import { useRuntimeStore } from '../../stores/useRuntimeStore';
import { useSettingsStore } from '../../stores/useSettingsStore';

interface PreviewPanelProps {
  onRun: () => void;
}

export function PreviewPanel({ onRun }: PreviewPanelProps) {
  const project = useProjectStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? null,
  );
  const status = useRuntimeStore((s) => s.status);
  const runningTargetLabel = useRuntimeStore((s) => s.runningTargetLabel);
  const consoleEntries = useRuntimeStore((s) => s.consoleEntries);
  const setConsoleOpen = useRuntimeStore((s) => s.setConsoleOpen);
  const setActiveConsoleTab = useRuntimeStore((s) => s.setActiveConsoleTab);
  const previewBackground = useSettingsStore((s) => s.settings.previewBackground);

  const errorEntries = consoleEntries.filter((e) => e.level === 'error');
  const latestError = errorEntries[errorEntries.length - 1];

  const isFrameVisible =
    status === 'running' || status === 'paused' || status === 'error';

  const bgClass =
    previewBackground === 'light'
      ? 'bg-[#f4f5f7]'
      : previewBackground === 'checker'
        ? 'bg-[#16181c]'
        : 'bg-[#111315]';

  return (
    <div className={`flex-1 min-h-0 relative overflow-hidden h-full ${bgClass}`}>
      {project && isFrameVisible ? (
        <SandboxFrame files={project.files} />
      ) : (
        <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center select-none">
          <div className="max-w-xs space-y-2.5">
            <div className="w-9 h-9 mx-auto rounded-[3px] border border-[var(--border-subtle)] bg-[var(--surface-bg)] flex items-center justify-center text-[var(--accent-run)]">
              <Play className="w-4 h-4 fill-current" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--text-primary)]">
                {status === 'stopped' ? 'Sketch stopped' : 'Ready to run'}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Press{' '}
                <kbd className="px-1 py-0.5 rounded-[2px] bg-[var(--surface-elevated)] border border-[var(--border-subtle)] font-mono text-[10px]">
                  Ctrl+Enter
                </kbd>{' '}
                or click Run to execute your sketch.
              </p>
            </div>
            <button
              type="button"
              onClick={onRun}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[3px] text-[11px] font-medium border border-emerald-500/40 bg-[var(--accent-run)] hover:bg-[var(--accent-run-hover)] text-white cursor-pointer transition-colors"
            >
              <Play className="w-3 h-3 fill-current" />
              Run Sketch
            </button>
          </div>
        </div>
      )}

      {status === 'paused' && (
        <div className="pointer-events-none absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-medium backdrop-blur-xs">
          <Pause className="w-2.5 h-2.5 fill-current" />
          Paused{runningTargetLabel ? ` · ${runningTargetLabel}` : ''}
        </div>
      )}

      {status === 'error' && latestError && (
        <div className="absolute bottom-3 left-3 right-3 bg-[#241416]/95 border border-red-500/45 rounded-[3px] px-3 py-2 text-[11px] text-red-200 shadow-lg flex items-start justify-between gap-3">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
            <div className="min-w-0 font-mono text-[11px] break-words">
              {latestError.fileName && latestError.line
                ? `${latestError.fileName}:${latestError.line} — `
                : ''}
              {latestError.message}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setConsoleOpen(true);
              setActiveConsoleTab('errors');
            }}
            className="inline-flex items-center gap-1 shrink-0 px-2 py-0.5 rounded-[3px] border border-red-400/30 bg-red-500/20 hover:bg-red-500/30 text-red-200 text-[11px] cursor-pointer"
          >
            <Terminal className="w-3 h-3" />
            Inspect
          </button>
        </div>
      )}
    </div>
  );
}
