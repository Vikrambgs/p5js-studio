import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Code2, Play } from 'lucide-react';
import { useRuntimeStore } from '../../stores/useRuntimeStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { DEFAULT_SETTINGS } from '../../types/settings';

interface WorkspaceLayoutProps {
  header: ReactNode;
  sidebarPane?: ReactNode;
  editorPane: ReactNode;
  previewPane: ReactNode;
  consolePane?: ReactNode;
}

export function WorkspaceLayout({
  header,
  sidebarPane,
  editorPane,
  previewPane,
  consolePane,
}: WorkspaceLayoutProps) {
  const splitPercent = useSettingsStore((s) => s.settings.panelSplitPercent);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const isFullscreen = useRuntimeStore((s) => s.isFullscreen);
  const explorerOpen = useRuntimeStore((s) => s.explorerOpen);
  const mobileView = useRuntimeStore((s) => s.mobileView);
  const setMobileView = useRuntimeStore((s) => s.setMobileView);
  const consoleOpen = useRuntimeStore((s) => s.consoleOpen);

  const containerRef = useRef<HTMLDivElement>(null);
  const rootRowRef = useRef<HTMLDivElement>(null);
  const [dragMode, setDragMode] = useState<'split' | 'explorer' | null>(null);

  const handleSplitDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setDragMode('split');
  }, []);

  const handleExplorerDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setDragMode('explorer');
  }, []);

  useEffect(() => {
    if (!dragMode) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (dragMode === 'split') {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width <= 0) return;
        const rawPercent = ((e.clientX - rect.left) / rect.width) * 100;
        const clamped = Math.min(
          80,
          Math.max(20, Math.round(rawPercent * 10) / 10),
        );
        updateSettings({ panelSplitPercent: clamped });
      } else if (dragMode === 'explorer') {
        if (!rootRowRef.current) return;
        const rect = rootRowRef.current.getBoundingClientRect();
        const rawWidth = Math.round(e.clientX - rect.left);
        const clamped = Math.min(420, Math.max(160, rawWidth));
        updateSettings({ explorerWidth: clamped });
      }
    };

    const handleMouseUp = () => {
      setDragMode(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [dragMode, updateSettings]);

  const handleDividerReset = useCallback(() => {
    updateSettings({ panelSplitPercent: 50 });
  }, [updateSettings]);

  const handleExplorerWidthReset = useCallback(() => {
    updateSettings({ explorerWidth: DEFAULT_SETTINGS.explorerWidth });
  }, [updateSettings]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--app-bg)] text-[var(--text-primary)] overflow-hidden">
      {!isFullscreen && header}

      {/* Mobile / Small tablet switcher */}
      {!isFullscreen && (
        <div className="flex md:hidden items-center border-b border-[var(--border-subtle)] bg-[var(--surface-bg)] px-2 h-8 shrink-0">
          <button
            type="button"
            onClick={() => setMobileView('editor')}
            className={`flex-1 flex items-center justify-center gap-1.5 h-6 rounded-[3px] text-[11px] font-medium transition-colors cursor-pointer ${
              mobileView === 'editor'
                ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            Editor
          </button>
          <button
            type="button"
            onClick={() => setMobileView('preview')}
            className={`flex-1 flex items-center justify-center gap-1.5 h-6 rounded-[3px] text-[11px] font-medium transition-colors cursor-pointer ${
              mobileView === 'preview'
                ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            Preview
          </button>
        </div>
      )}

      {/* Main workspace row: optional resizable Left File Explorer + Editor/Preview split */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div ref={rootRowRef} className="flex-1 min-h-0 flex relative overflow-hidden">
          {!isFullscreen && explorerOpen && (
            <>
              {sidebarPane}
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize file explorer"
                title="Drag to resize file explorer (double-click to reset)"
                onMouseDown={handleExplorerDragStart}
                onDoubleClick={handleExplorerWidthReset}
                className={`hidden md:flex items-center justify-center w-1 shrink-0 cursor-col-resize select-none relative z-20 transition-colors ${
                  dragMode === 'explorer'
                    ? 'bg-[var(--accent-focus)]'
                    : 'bg-transparent hover:bg-[var(--accent-focus)]/70'
                }`}
              />
            </>
          )}

          <div
            ref={containerRef}
            className="flex-1 min-w-0 min-h-0 flex relative overflow-hidden"
          >
            {/* Left: Code Editor */}
            {!isFullscreen && (
              <section
                aria-label="Code Editor"
                style={{
                  width: `${splitPercent}%`,
                }}
                className={`min-w-0 h-full flex-col bg-[var(--surface-bg)] max-md:w-full! ${
                  mobileView === 'editor' ? 'flex' : 'hidden'
                } md:flex`}
              >
                {editorPane}
              </section>
            )}

            {/* Draggable vertical divider */}
            {!isFullscreen && (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize editor and preview panels"
                title="Drag to resize panels (double-click to reset 50/50)"
                onMouseDown={handleSplitDragStart}
                onDoubleClick={handleDividerReset}
                className={`hidden md:flex items-center justify-center w-1.5 shrink-0 cursor-col-resize select-none group relative z-20 transition-colors ${
                  dragMode === 'split'
                    ? 'bg-[var(--accent-focus)]'
                    : 'bg-[var(--border-subtle)] hover:bg-[var(--accent-focus)]/70'
                }`}
              >
                <div className="w-px h-8 bg-[var(--border-strong)] group-hover:bg-white/70 rounded-full" />
              </div>
            )}

            {/* Right: Live Preview */}
            <section
              aria-label="Live Preview"
              style={
                isFullscreen
                  ? { width: '100%' }
                  : { width: `${100 - splitPercent}%` }
              }
              className={`min-w-0 h-full flex-col bg-[var(--app-bg)] max-md:w-full! ${
                isFullscreen
                  ? 'flex w-full!'
                  : mobileView === 'preview'
                    ? 'flex'
                    : 'hidden'
              } md:flex`}
            >
              {previewPane}
            </section>
          </div>

          {dragMode !== null && (
            <div className="fixed inset-0 z-50 cursor-col-resize" />
          )}
        </div>

        {/* Collapsible bottom Console & Errors panel */}
        {!isFullscreen && consoleOpen && consolePane && (
          <div className="h-44 shrink-0 border-t border-[var(--border-subtle)] bg-[var(--surface-bg)]">
            {consolePane}
          </div>
        )}
      </div>
    </div>
  );
}
