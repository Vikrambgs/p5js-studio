import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  FileCode2,
  Link2,
  PanelLeft,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  findIndexHtmlFile,
  normalizeVirtualPath,
  parseLinkedFilesFromHtml,
} from '../../services/project/indexHtmlLinks';
import { getNextSketchFileName } from '../../services/project/projectTemplates';
import { useProjectStore } from '../../stores/useProjectStore';
import { useRuntimeStore } from '../../stores/useRuntimeStore';
import type { SketchFile } from '../../types/project';
import { Dropdown } from '../common/Dropdown';
import { TooltipButton } from '../common/TooltipButton';

interface FileTabsProps {
  searchOpen: boolean;
  onFormat: () => void;
  onToggleSearch: () => void;
}

export function FileTabs({
  searchOpen,
  onFormat,
  onToggleSearch,
}: FileTabsProps) {
  const project = useProjectStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? null,
  );
  const setActiveFile = useProjectStore((s) => s.setActiveFile);
  const addFile = useProjectStore((s) => s.addFile);
  const renameFile = useProjectStore((s) => s.renameFile);
  const closeFileTab = useProjectStore((s) => s.closeFileTab);

  const explorerOpen = useRuntimeStore((s) => s.explorerOpen);
  const toggleExplorer = useRuntimeStore((s) => s.toggleExplorer);
  const runtimeStatus = useRuntimeStore((s) => s.status);
  const runningFilePaths = useRuntimeStore((s) => s.runningFilePaths);

  const [editingFileId, setEditingFileId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [hasOverflow, setHasOverflow] = useState(false);

  const tabsScrollRef = useRef<HTMLDivElement>(null);
  const tabElementRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const linkedAll = useMemo(() => {
    if (!project) return new Set<string>();
    const html = findIndexHtmlFile(project.files);
    if (!html) return new Set<string>();
    return parseLinkedFilesFromHtml(html.content).linkedAll;
  }, [project]);

  const runningSet = useMemo(() => {
    if (runtimeStatus !== 'running' && runtimeStatus !== 'paused') {
      return new Set<string>();
    }
    return new Set(runningFilePaths.map((p) => normalizeVirtualPath(p).toLowerCase()));
  }, [runtimeStatus, runningFilePaths]);

  const activeFileId = project?.activeFileId ?? '';
  const openFileIdsKey = (project?.openFileIds ?? []).join(',');

  // Detect overflow cleanly without showing any scrollbar
  useEffect(() => {
    const el = tabsScrollRef.current;
    if (!el) return;

    const measure = () => {
      setHasOverflow(el.scrollWidth > el.clientWidth + 2);
    };
    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(measure);
      obs.observe(el);
      return () => obs.disconnect();
    }
    return undefined;
  }, [openFileIdsKey]);

  // Smoothly keep the active tab visible when switching files from Explorer or Overflow menu
  useEffect(() => {
    if (!activeFileId) return;
    const node = tabElementRefs.current.get(activeFileId);
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [activeFileId, openFileIdsKey]);

  if (!project) return null;

  const fileById = new Map(project.files.map((f) => [f.id, f]));
  const openTabs: SketchFile[] = (project.openFileIds ?? [])
    .map((id) => fileById.get(id))
    .filter((f): f is SketchFile => Boolean(f));

  const handleAddIncrementedFile = async () => {
    const nextName = getNextSketchFileName(project.files);
    await addFile(nextName, `// ${nextName}\n`);
  };

  const commitRename = async (fileId: string) => {
    if (nameDraft.trim()) {
      const existing = project.files.find((f) => f.id === fileId);
      const slashIdx = existing?.name.lastIndexOf('/') ?? -1;
      const parent =
        existing && slashIdx > 0 ? existing.name.slice(0, slashIdx) : '';
      const raw = nameDraft.trim();
      const targetPath =
        raw.includes('/') || !parent ? raw : `${parent}/${raw}`;
      await renameFile(fileId, targetPath);
    }
    setEditingFileId(null);
  };

  const handleTabsWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = tabsScrollRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
    }
  };

  return (
    <div className="h-[30px] shrink-0 flex items-center justify-between px-2 border-b border-[var(--border-subtle)] bg-[var(--surface-bg)] select-none gap-1">
      {/* Left fixed Explorer toggle outside scrollable strip */}
      <div className="flex items-center gap-1 shrink-0">
        <TooltipButton
          label={explorerOpen ? 'Hide File Explorer' : 'Show File Explorer'}
          tooltipAlign="left"
          active={explorerOpen}
          icon={<PanelLeft className="w-3 h-3" />}
          onClick={toggleExplorer}
          className="h-[22px]! px-1.5! shrink-0"
        />
        <span className="w-px h-3.5 bg-[var(--border-subtle)] mx-0.5" />
      </div>

      {/* Scrollbar-free tab strip (mouse wheel + auto scroll-into-view) */}
      <div
        ref={tabsScrollRef}
        onWheel={handleTabsWheel}
        className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto overflow-y-hidden no-scrollbar"
      >
        {openTabs.map((file) => {
          const active = file.id === project.activeFileId;
          const isEditing = editingFileId === file.id;
          const normPath = normalizeVirtualPath(file.name);
          const displayName = normPath.split('/').pop() ?? normPath;
          const isLinked =
            linkedAll.has(normPath) || normPath.toLowerCase() === 'index.html';
          const isRunning = runningSet.has(normPath.toLowerCase());

          return (
            <div
              key={file.id}
              ref={(el) => {
                if (el) tabElementRefs.current.set(file.id, el);
                else tabElementRefs.current.delete(file.id);
              }}
              onClick={() => setActiveFile(file.id)}
              onDoubleClick={() => {
                setEditingFileId(file.id);
                setNameDraft(displayName);
              }}
              className={`group flex items-center gap-1.5 h-[22px] px-2 rounded-[3px] text-[11px] cursor-pointer transition-colors shrink-0 border ${
                active
                  ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border-strong)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]/60 border-transparent'
              }`}
            >
              <FileCode2
                className={`w-3 h-3 shrink-0 ${
                  file.language === 'html'
                    ? 'text-orange-400'
                    : file.language === 'css'
                      ? 'text-sky-400'
                      : 'text-[var(--accent-focus)]'
                }`}
              />

              {isEditing ? (
                <form
                  className="w-24"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void commitRename(file.id);
                  }}
                >
                  <input
                    type="text"
                    autoFocus
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    onBlur={() => void commitRename(file.id)}
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setEditingFileId(null);
                      }
                    }}
                    className="w-full h-[18px] px-1 font-mono text-[10px] bg-[var(--app-bg)] border border-[var(--accent-focus)] rounded-[2px] text-[var(--text-primary)] outline-none"
                  />
                </form>
              ) : (
                <span className="font-mono text-[11px] max-w-[120px] truncate">
                  {displayName}
                </span>
              )}

              {!isEditing && isRunning && (
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    runtimeStatus === 'paused' ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                />
              )}
              {!isEditing && isLinked && (
                <Link2 className="w-2.5 h-2.5 text-[var(--accent-focus)] shrink-0 opacity-75" />
              )}

              <button
                type="button"
                aria-label={`Close ${file.name} tab`}
                onClick={(e) => {
                  e.stopPropagation();
                  closeFileTab(file.id);
                }}
                className={`p-0.5 rounded-[2px] hover:bg-black/25 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0 transition-opacity ${
                  active ? 'opacity-70 hover:opacity-100' : 'opacity-0 group-hover:opacity-100'
                }`}
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Fixed right controls: Add file, Open-tabs overflow switcher, Find, Format */}
      <div className="flex items-center gap-1 shrink-0 ml-1">
        <TooltipButton
          label="New sketch tab"
          icon={<Plus className="w-3 h-3" />}
          onClick={() => void handleAddIncrementedFile()}
          className="h-[22px]! px-1.5!"
        />

        {(hasOverflow || openTabs.length > 2) && (
          <Dropdown
            widthClass="w-52"
            trigger={({ isOpen, toggle }) => (
              <TooltipButton
                label={`Open tabs (${openTabs.length})`}
                active={isOpen}
                onClick={toggle}
                className="h-[22px]! px-1.5! gap-0.5!"
                icon={<ChevronDown className="w-3 h-3" />}
              >
                <span className="font-mono text-[10px]">{openTabs.length}</span>
              </TooltipButton>
            )}
          >
            {(close) => (
              <div className="py-1 max-h-64 overflow-y-auto">
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Open Tabs ({openTabs.length})
                </div>
                {openTabs.map((tab) => {
                  const isActive = tab.id === project.activeFileId;
                  return (
                    <div
                      key={tab.id}
                      onClick={() => {
                        setActiveFile(tab.id);
                        close();
                      }}
                      className={`flex items-center justify-between px-2.5 py-1 cursor-pointer hover:bg-black/15 ${
                        isActive
                          ? 'text-[var(--accent-focus)] font-medium'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="font-mono text-[11px] truncate">
                        {tab.name}
                      </span>
                      <button
                        type="button"
                        aria-label={`Close ${tab.name} from list`}
                        onClick={(e) => {
                          e.stopPropagation();
                          closeFileTab(tab.id);
                        }}
                        className="p-0.5 rounded-[2px] hover:bg-black/25 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0 ml-2"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </Dropdown>
        )}

        <span className="w-px h-3.5 bg-[var(--border-subtle)] mx-0.5" />

        <TooltipButton
          label="Find & Replace"
          shortcut="Ctrl+F"
          tooltipAlign="right"
          active={searchOpen}
          icon={<Search className="w-3 h-3" />}
          onClick={onToggleSearch}
          className="h-[22px]! px-1.5!"
        />
        <TooltipButton
          label="Format Code"
          shortcut="Shift+Alt+F"
          tooltipAlign="right"
          icon={<Sparkles className="w-3 h-3" />}
          onClick={onFormat}
          className="h-[22px]! px-1.5!"
        />
      </div>
    </div>
  );
}
