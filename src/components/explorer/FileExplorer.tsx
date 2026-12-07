import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileJson,
  FilePlus,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Globe,
  Link2,
  Link2Off,
  MoreVertical,
  Pencil,
  Play,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  findIndexHtmlFile,
  normalizeVirtualPath,
  parseLinkedFilesFromHtml,
} from '../../services/project/indexHtmlLinks';
import { useProjectStore } from '../../stores/useProjectStore';
import { useRuntimeStore } from '../../stores/useRuntimeStore';
import type { SketchFile } from '../../types/project';

interface TreeNode {
  type: 'folder' | 'file';
  name: string;
  path: string;
  children?: TreeNode[];
  file?: SketchFile;
}

interface ActiveContextMenu {
  kind: 'file' | 'folder';
  idOrPath: string;
  x: number;
  y: number;
}

interface FileExplorerProps {
  width?: number;
  onRunSpecificFile: (file: SketchFile) => void;
}

function buildTree(files: SketchFile[], explicitFolders: string[]): TreeNode[] {
  const root: TreeNode[] = [];
  const folderMap = new Map<string, TreeNode>();

  const ensureFolder = (folderPath: string): TreeNode => {
    const norm = normalizeVirtualPath(folderPath);
    const existing = folderMap.get(norm);
    if (existing) return existing;

    const parts = norm.split('/').filter(Boolean);
    let parentChildren = root;
    let accum = '';
    for (const part of parts) {
      accum = accum ? `${accum}/${part}` : part;
      let node = folderMap.get(accum);
      if (!node) {
        node = {
          type: 'folder',
          name: part,
          path: accum,
          children: [],
        };
        folderMap.set(accum, node);
        parentChildren.push(node);
      }
      parentChildren = node.children!;
    }
    return folderMap.get(norm)!;
  };

  for (const folderPath of explicitFolders) {
    if (normalizeVirtualPath(folderPath)) {
      ensureFolder(folderPath);
    }
  }

  for (const file of files) {
    const norm = normalizeVirtualPath(file.name);
    const slashIdx = norm.lastIndexOf('/');
    const baseName = slashIdx === -1 ? norm : norm.slice(slashIdx + 1);
    const fileNode: TreeNode = {
      type: 'file',
      name: baseName,
      path: norm,
      file,
    };
    if (slashIdx === -1) {
      root.push(fileNode);
    } else {
      const parentFolder = ensureFolder(norm.slice(0, slashIdx));
      parentFolder.children!.push(fileNode);
    }
  }

  const priorityOrder = (name: string): number => {
    const lower = name.toLowerCase();
    if (lower === 'index.html') return 0;
    if (lower === 'style.css') return 1;
    if (lower === 'sketch0.js') return 2;
    return 3;
  };

  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      if (a.type === 'file') {
        const pa = priorityOrder(a.name);
        const pb = priorityOrder(b.name);
        if (pa !== pb) return pa - pb;
      }
      return a.name.localeCompare(b.name);
    });
    for (const n of nodes) {
      if (n.children) sortNodes(n.children);
    }
  };

  sortNodes(root);
  return root;
}

function getFileIcon(fileName: string) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    return <FileCode2 className="w-3.5 h-3.5 text-orange-400 shrink-0" />;
  }
  if (lower.endsWith('.css')) {
    return <FileCode2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
  }
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) {
    return <FileCode2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />;
  }
  if (lower.endsWith('.json')) {
    return <FileJson className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
  }
  return <FileText className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />;
}

export function FileExplorer({ width = 224, onRunSpecificFile }: FileExplorerProps) {
  const project = useProjectStore((s) =>
    s.projects.find((p) => p.id === s.activeProjectId) ?? null,
  );
  const setActiveFile = useProjectStore((s) => s.setActiveFile);
  const addFile = useProjectStore((s) => s.addFile);
  const renameFile = useProjectStore((s) => s.renameFile);
  const moveFile = useProjectStore((s) => s.moveFile);
  const deleteFile = useProjectStore((s) => s.deleteFile);
  const createFolder = useProjectStore((s) => s.createFolder);
  const renameFolder = useProjectStore((s) => s.renameFolder);
  const moveFolder = useProjectStore((s) => s.moveFolder);
  const deleteFolder = useProjectStore((s) => s.deleteFolder);
  const toggleLinkInIndexHtml = useProjectStore((s) => s.toggleLinkInIndexHtml);
  const importDeviceFiles = useProjectStore((s) => s.importDeviceFiles);

  const runtimeStatus = useRuntimeStore((s) => s.status);
  const runMode = useRuntimeStore((s) => s.runMode);
  const setRunMode = useRuntimeStore((s) => s.setRunMode);
  const runningFilePaths = useRuntimeStore((s) => s.runningFilePaths);
  const runningTargetLabel = useRuntimeStore((s) => s.runningTargetLabel);

  const [selectedFolder, setSelectedFolder] = useState<string>('');
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(new Set());
  const [creatingKind, setCreatingKind] = useState<'file' | 'folder' | null>(null);
  const [createDraft, setCreateDraft] = useState('');
  const [renamingTarget, setRenamingTarget] = useState<{
    kind: 'file' | 'folder';
    idOrPath: string;
    draft: string;
  } | null>(null);
  const [movingTarget, setMovingTarget] = useState<{
    kind: 'file' | 'folder';
    idOrPath: string;
  } | null>(null);
  const [dragPayload, setDragPayload] = useState<{
    kind: 'file' | 'folder';
    idOrPath: string;
  } | null>(null);
  const [contextMenu, setContextMenu] = useState<ActiveContextMenu | null>(null);

  const importInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!contextMenu) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    const handleBlur = () => setContextMenu(null);

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('blur', handleBlur);
    };
  }, [contextMenu]);

  const indexHtmlFile = useMemo(
    () => (project ? findIndexHtmlFile(project.files) : null),
    [project],
  );

  const linkedInfo = useMemo(
    () =>
      indexHtmlFile
        ? parseLinkedFilesFromHtml(indexHtmlFile.content)
        : { linkedScripts: [], linkedStyles: [], linkedAll: new Set<string>() },
    [indexHtmlFile],
  );

  const runningSet = useMemo(() => {
    if (runtimeStatus !== 'running' && runtimeStatus !== 'paused') {
      return new Set<string>();
    }
    return new Set(runningFilePaths.map((p) => normalizeVirtualPath(p).toLowerCase()));
  }, [runtimeStatus, runningFilePaths]);

  const tree = useMemo(
    () => (project ? buildTree(project.files, project.folders ?? []) : []),
    [project],
  );

  const allFoldersList = useMemo(() => {
    if (!project) return [];
    const set = new Set<string>(project.folders ?? []);
    for (const f of project.files) {
      const idx = f.name.lastIndexOf('/');
      if (idx > 0) set.add(f.name.slice(0, idx));
    }
    return Array.from(set).sort();
  }, [project]);

  if (!project) return null;

  const toggleFolderCollapse = (folderPath: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = createDraft.trim();
    if (!raw || !creatingKind) {
      setCreatingKind(null);
      return;
    }
    const prefix = selectedFolder ? `${selectedFolder}/` : '';
    const fullPath = raw.includes('/') ? raw : `${prefix}${raw}`;
    if (creatingKind === 'file') {
      await addFile(fullPath, '');
    } else {
      const created = await createFolder(fullPath);
      const normFolder = normalizeVirtualPath(fullPath);
      if (created && normFolder) {
        setSelectedFolder(normFolder);
      }
      setCollapsedFolders((prev) => {
        const next = new Set(prev);
        next.delete(normFolder);
        return next;
      });
    }
    setCreateDraft('');
    setCreatingKind(null);
  };

  const commitRename = async () => {
    if (!renamingTarget) return;
    const nextVal = renamingTarget.draft.trim();
    if (nextVal) {
      if (renamingTarget.kind === 'file') {
        const existing = project.files.find((f) => f.id === renamingTarget.idOrPath);
        if (existing) {
          const slashIdx = existing.name.lastIndexOf('/');
          const parent = slashIdx > 0 ? existing.name.slice(0, slashIdx) : '';
          const nextFull = nextVal.includes('/')
            ? nextVal
            : parent
              ? `${parent}/${nextVal}`
              : nextVal;
          await renameFile(existing.id, nextFull);
        }
      } else {
        const oldPath = renamingTarget.idOrPath;
        const slashIdx = oldPath.lastIndexOf('/');
        const parent = slashIdx > 0 ? oldPath.slice(0, slashIdx) : '';
        const nextFull = nextVal.includes('/')
          ? nextVal
          : parent
            ? `${parent}/${nextVal}`
            : nextVal;
        await renameFolder(oldPath, nextFull);
      }
    }
    setRenamingTarget(null);
  };

  const handleDeviceImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const items: { name: string; content: string }[] = [];

    for (const f of Array.from(fileList)) {
      const isBinary =
        f.type.startsWith('image/') ||
        /\.(png|jpg|jpeg|gif|webp|ico|woff|woff2|ttf|mp3|wav)$/i.test(f.name);
      if (isBinary) {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ''));
          reader.readAsDataURL(f);
        });
        items.push({ name: f.name, content: dataUrl });
      } else {
        items.push({ name: f.name, content: await f.text() });
      }
    }
    await importDeviceFiles(items, selectedFolder);
    e.target.value = '';
  };

  const handleDropOnFolder = async (targetFolder: string) => {
    if (!dragPayload) return;
    if (dragPayload.kind === 'file') {
      await moveFile(dragPayload.idOrPath, targetFolder);
    } else {
      await moveFolder(dragPayload.idOrPath, targetFolder);
    }
    setDragPayload(null);
  };

  const openRowMenu = (
    e: React.MouseEvent<HTMLButtonElement>,
    kind: 'file' | 'folder',
    idOrPath: string,
  ) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 176;
    const menuHeight = 160;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    const x = Math.min(rect.right - menuWidth, vw - menuWidth - 8);
    const y =
      rect.bottom + menuHeight > vh
        ? Math.max(8, rect.top - menuHeight)
        : rect.bottom + 2;
    setContextMenu((cur) =>
      cur?.kind === kind && cur.idOrPath === idOrPath
        ? null
        : { kind, idOrPath, x: Math.max(8, x), y },
    );
  };

  const renderNode = (node: TreeNode, depth: number) => {
    if (node.type === 'folder') {
      const isCollapsed = collapsedFolders.has(node.path);
      const isSelected = selectedFolder === node.path;
      const isRenaming =
        renamingTarget?.kind === 'folder' && renamingTarget.idOrPath === node.path;
      const isMenuOpen =
        contextMenu?.kind === 'folder' && contextMenu.idOrPath === node.path;
      const isMoving =
        movingTarget?.kind === 'folder' && movingTarget.idOrPath === node.path;

      return (
        <div key={`folder:${node.path}`}>
          <div
            draggable={!isRenaming}
            onDragStart={() =>
              setDragPayload({ kind: 'folder', idOrPath: node.path })
            }
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void handleDropOnFolder(node.path);
            }}
            onClick={() => {
              setSelectedFolder(node.path);
              toggleFolderCollapse(node.path);
            }}
            style={{ paddingLeft: `${8 + depth * 12}px` }}
            className={`group flex items-center justify-between pr-1.5 h-[24px] cursor-pointer text-[11px] select-none ${
              isSelected
                ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)]/60 hover:text-[var(--text-primary)]'
            }`}
          >
            <div className="flex items-center gap-1 min-w-0 flex-1">
              {isCollapsed ? (
                <ChevronRight className="w-3 h-3 shrink-0 opacity-75" />
              ) : (
                <ChevronDown className="w-3 h-3 shrink-0 opacity-75" />
              )}
              {isCollapsed ? (
                <Folder className="w-3.5 h-3.5 text-sky-400/80 shrink-0" />
              ) : (
                <FolderOpen className="w-3.5 h-3.5 text-sky-400/80 shrink-0" />
              )}
              {isRenaming ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void commitRename();
                  }}
                  className="flex-1 min-w-0"
                >
                  <input
                    type="text"
                    autoFocus
                    value={renamingTarget.draft}
                    onChange={(e) =>
                      setRenamingTarget({ ...renamingTarget, draft: e.target.value })
                    }
                    onBlur={() => void commitRename()}
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setRenamingTarget(null);
                    }}
                    className="w-full h-[18px] px-1 text-[11px] font-mono bg-[var(--app-bg)] border border-[var(--accent-focus)] rounded-[2px] text-[var(--text-primary)] outline-none"
                  />
                </form>
              ) : (
                <span className="truncate font-mono text-[11px]">{node.name}</span>
              )}
            </div>

            {!isRenaming && (
              <div
                className={`flex items-center shrink-0 transition-opacity ${
                  isMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                }`}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  aria-label={`Folder actions for ${node.name}`}
                  onClick={(e) => openRowMenu(e, 'folder', node.path)}
                  className="p-0.5 rounded-[2px] hover:bg-black/25 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {isMoving && (
            <div className="px-3 py-1 bg-[var(--app-bg)] border-y border-[var(--border-subtle)] flex items-center gap-1 text-[10px]">
              <span className="text-[var(--text-muted)]">Move:</span>
              <select
                defaultValue="__cancel__"
                aria-label={`Select destination folder for ${node.name}`}
                onChange={(e) => {
                  const dest = e.target.value;
                  if (dest !== '__cancel__') {
                    void moveFolder(node.path, dest === '__root__' ? '' : dest);
                  }
                  setMovingTarget(null);
                }}
                className="flex-1 min-w-0 bg-[var(--surface-bg)] border border-[var(--border-strong)] rounded-[2px] px-1 py-0.5 text-[10px] font-mono text-[var(--text-primary)] outline-none"
              >
                <option value="__cancel__" disabled>
                  Choose folder...
                </option>
                <option value="__root__">/ (root)</option>
                {allFoldersList
                  .filter((f) => f !== node.path && !f.startsWith(`${node.path}/`))
                  .map((fld) => (
                    <option key={fld} value={fld}>
                      /{fld}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                aria-label="Cancel move"
                onClick={() => setMovingTarget(null)}
                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {!isCollapsed &&
            node.children?.map((child) => renderNode(child, depth + 1))}
        </div>
      );
    }

    const file = node.file!;
    const isActive = file.id === project.activeFileId;
    const isLinked =
      linkedInfo.linkedAll.has(node.path.toLowerCase()) ||
      linkedInfo.linkedAll.has(node.path);
    const isIndexHtml = node.path.toLowerCase() === 'index.html';
    const isRunning = runningSet.has(node.path.toLowerCase());
    const isRenaming =
      renamingTarget?.kind === 'file' && renamingTarget.idOrPath === file.id;
    const isRunnable =
      file.language === 'javascript' || file.language === 'html';
    const isMenuOpen =
      contextMenu?.kind === 'file' && contextMenu.idOrPath === file.id;
    const isMoving =
      movingTarget?.kind === 'file' && movingTarget.idOrPath === file.id;

    return (
      <div key={file.id}>
        <div
          draggable={!isRenaming}
          onDragStart={() =>
            setDragPayload({ kind: 'file', idOrPath: file.id })
          }
          onClick={() => setActiveFile(file.id)}
          style={{ paddingLeft: `${12 + depth * 12}px` }}
          className={`group flex items-center justify-between pr-1.5 h-[24px] cursor-pointer text-[11px] select-none ${
            isActive
              ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)]/60 hover:text-[var(--text-primary)]'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {getFileIcon(node.name)}
            {isRenaming ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void commitRename();
                }}
                className="flex-1 min-w-0"
              >
                <input
                  type="text"
                  autoFocus
                  value={renamingTarget.draft}
                  onChange={(e) =>
                    setRenamingTarget({ ...renamingTarget, draft: e.target.value })
                  }
                  onBlur={() => void commitRename()}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setRenamingTarget(null);
                  }}
                  aria-label="Rename file"
                  className="w-full h-[18px] px-1 text-[11px] font-mono bg-[var(--app-bg)] border border-[var(--accent-focus)] rounded-[2px] text-[var(--text-primary)] outline-none"
                />
              </form>
            ) : (
              <span className="truncate font-mono text-[11px]">{node.name}</span>
            )}

            {!isRenaming && isRunning && (
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  runtimeStatus === 'paused' ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
              />
            )}
            {!isRenaming && (isLinked || isIndexHtml) && (
              <Link2 className="w-2.5 h-2.5 text-[var(--accent-focus)] shrink-0" />
            )}
          </div>

          {/* Per requirement: only Run button + 3-dot menu button visible on file row */}
          {!isRenaming && (
            <div
              className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                isMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {isRunnable && (
                <button
                  type="button"
                  aria-label={`Run ${node.name} directly`}
                  onClick={() => onRunSpecificFile(file)}
                  className="p-0.5 rounded-[2px] hover:bg-emerald-500/20 text-emerald-400 cursor-pointer"
                >
                  <Play className="w-2.5 h-2.5 fill-current" />
                </button>
              )}
              <button
                type="button"
                aria-label={`More actions for ${node.name}`}
                onClick={(e) => openRowMenu(e, 'file', file.id)}
                className="p-0.5 rounded-[2px] hover:bg-black/25 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Inline move destination selector */}
        {isMoving && (
          <div className="px-3 py-1 bg-[var(--app-bg)] border-y border-[var(--border-subtle)] flex items-center gap-1 text-[10px]">
            <span className="text-[var(--text-muted)]">Move:</span>
            <select
              defaultValue="__cancel__"
              aria-label={`Select destination folder for ${node.name}`}
              onChange={(e) => {
                const dest = e.target.value;
                if (dest !== '__cancel__') {
                  void moveFile(file.id, dest === '__root__' ? '' : dest);
                }
                setMovingTarget(null);
              }}
              className="flex-1 min-w-0 bg-[var(--surface-bg)] border border-[var(--border-strong)] rounded-[2px] px-1 py-0.5 text-[10px] font-mono text-[var(--text-primary)] outline-none"
            >
              <option value="__cancel__" disabled>
                Choose folder...
              </option>
              <option value="__root__">/ (root)</option>
              {allFoldersList.map((fld) => (
                <option key={fld} value={fld}>
                  /{fld}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label="Cancel move"
              onClick={() => setMovingTarget(null)}
              className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    );
  };

  // Resolve target file/folder for the floating 3-dot context menu
  const menuFile =
    contextMenu?.kind === 'file'
      ? project.files.find((f) => f.id === contextMenu.idOrPath) ?? null
      : null;
  const menuFileNorm = menuFile ? normalizeVirtualPath(menuFile.name) : '';
  const menuFileLinked = menuFile
    ? linkedInfo.linkedAll.has(menuFileNorm.toLowerCase()) ||
      linkedInfo.linkedAll.has(menuFileNorm)
    : false;
  const menuFileLinkable = Boolean(
    menuFile &&
      indexHtmlFile &&
      menuFile.id !== indexHtmlFile.id &&
      (menuFile.language === 'javascript' || menuFile.language === 'css'),
  );

  return (
    <aside
      aria-label="File Explorer"
      style={{ width: `${width}px` }}
      className="shrink-0 h-full flex flex-col border-r border-[var(--border-subtle)] bg-[var(--surface-bg)] select-none relative max-md:w-52!"
    >
      {/* Explorer Header */}
      <div className="h-[30px] shrink-0 flex items-center justify-between px-2.5 border-b border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setSelectedFolder('')}
          className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer truncate"
        >
          Explorer{selectedFolder ? ` · /${selectedFolder}` : ''}
        </button>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label="New File"
            onClick={() => {
              setCreatingKind('file');
              setCreateDraft('');
            }}
            className="p-1 rounded-[3px] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <FilePlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="New Folder"
            onClick={() => {
              setCreatingKind('folder');
              setCreateDraft('');
            }}
            className="p-1 rounded-[3px] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Import files from device"
            onClick={() => importInputRef.current?.click()}
            className="p-1 rounded-[3px] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <input
            ref={importInputRef}
            type="file"
            multiple
            onChange={handleDeviceImport}
            className="hidden"
          />
        </div>
      </div>

      {/* Inline Create File / Folder input */}
      {creatingKind && (
        <form
          onSubmit={handleCreateSubmit}
          className="px-2 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--app-bg)]"
        >
          <input
            type="text"
            autoFocus
            value={createDraft}
            onChange={(e) => setCreateDraft(e.target.value)}
            onBlur={() => {
              if (!createDraft.trim()) setCreatingKind(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setCreatingKind(null);
                setCreateDraft('');
              }
            }}
            placeholder={
              creatingKind === 'file'
                ? 'e.g. helper.js, data.json, notes.txt'
                : 'e.g. src or assets/shaders'
            }
            aria-label={creatingKind === 'file' ? 'New file name' : 'New folder name'}
            className="w-full h-6 px-1.5 rounded-[3px] text-[11px] font-mono bg-[var(--surface-bg)] border border-[var(--accent-focus)] text-[var(--text-primary)] outline-none"
          />
        </form>
      )}

      {/* File Tree */}
      <div
        className="flex-1 overflow-y-auto overflow-x-hidden py-1"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void handleDropOnFolder('');
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) setSelectedFolder('');
        }}
      >
        {tree.map((node) => renderNode(node, 0))}
      </div>

      {/* Floating 3-dot Menu for File / Folder */}
      {contextMenu && (
        <div
          ref={menuRef}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-[95] w-44 py-1 rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-xl text-[11px] text-[var(--text-primary)]"
        >
          {contextMenu.kind === 'file' && menuFile ? (
            <>
              {menuFileLinkable && (
                <button
                  type="button"
                  onClick={() => {
                    void toggleLinkInIndexHtml(menuFile.id, !menuFileLinked);
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-black/20 text-left cursor-pointer"
                >
                  {menuFileLinked ? (
                    <>
                      <Link2Off className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                      <span>Unlink from index.html</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="w-3.5 h-3.5 text-[var(--accent-focus)]" />
                      <span>Link in index.html</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMovingTarget({ kind: 'file', idOrPath: menuFile.id });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-black/20 text-left cursor-pointer"
              >
                <FolderInput className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Move to folder...</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const base = menuFileNorm.split('/').pop() ?? menuFileNorm;
                  setRenamingTarget({
                    kind: 'file',
                    idOrPath: menuFile.id,
                    draft: base,
                  });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-black/20 text-left cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Rename</span>
              </button>
              {project.files.length > 1 && (
                <>
                  <div className="my-1 border-t border-[var(--border-subtle)]" />
                  <button
                    type="button"
                    onClick={() => {
                      void deleteFile(menuFile.id);
                      setContextMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-red-500/20 text-red-400 text-left cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelectedFolder(contextMenu.idOrPath);
                  setCreatingKind('file');
                  setCreateDraft('');
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-black/20 text-left cursor-pointer"
              >
                <FilePlus className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>New File Here</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedFolder(contextMenu.idOrPath);
                  setCreatingKind('folder');
                  setCreateDraft('');
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-black/20 text-left cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>New Subfolder</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMovingTarget({ kind: 'folder', idOrPath: contextMenu.idOrPath });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-black/20 text-left cursor-pointer"
              >
                <FolderInput className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Move Folder...</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const base = contextMenu.idOrPath.split('/').pop() ?? contextMenu.idOrPath;
                  setRenamingTarget({
                    kind: 'folder',
                    idOrPath: contextMenu.idOrPath,
                    draft: base,
                  });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-black/20 text-left cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Rename</span>
              </button>
              <div className="my-1 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                onClick={() => {
                  void deleteFolder(contextMenu.idOrPath);
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-red-500/20 text-red-400 text-left cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Folder</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Clear Linked, Run Mode & Running Status Footer */}
      <div className="shrink-0 border-t border-[var(--border-subtle)] px-2.5 py-2 space-y-1.5 text-[10px] bg-[var(--app-bg)]/60">
        <div
          className="flex items-center rounded-[3px] border border-[var(--border-subtle)] bg-[var(--surface-bg)] p-0.5"
          role="group"
          aria-label="Run target mode"
        >
          <button
            type="button"
            onClick={() => setRunMode('index')}
            className={`flex-1 inline-flex items-center justify-center gap-1 h-[20px] px-1 rounded-[2px] text-[10px] font-mono cursor-pointer transition-colors ${
              runMode === 'index'
                ? 'bg-[var(--surface-elevated)] text-[var(--accent-focus)] font-medium'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Globe className="w-2.5 h-2.5 shrink-0" />
            <span>index.html</span>
          </button>
          <button
            type="button"
            onClick={() => setRunMode('active-file')}
            className={`flex-1 inline-flex items-center justify-center gap-1 h-[20px] px-1 rounded-[2px] text-[10px] font-mono cursor-pointer transition-colors truncate ${
              runMode === 'active-file'
                ? 'bg-[var(--surface-elevated)] text-[var(--accent-focus)] font-medium'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <FileCode2 className="w-2.5 h-2.5 shrink-0" />
            <span>Active Tab</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-[var(--text-secondary)] truncate">
          <Link2 className="w-3 h-3 text-[var(--accent-focus)] shrink-0" />
          <span className="truncate">
            Linked:{' '}
            <span className="font-mono text-[var(--text-primary)]">
              {linkedInfo.linkedScripts.length > 0
                ? linkedInfo.linkedScripts.join(', ')
                : 'none'}
            </span>
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[var(--text-secondary)] truncate">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              runtimeStatus === 'running'
                ? 'bg-emerald-400'
                : runtimeStatus === 'paused'
                  ? 'bg-amber-400'
                  : runtimeStatus === 'error'
                    ? 'bg-red-400'
                    : 'bg-[var(--text-muted)]'
            }`}
          />
          <span className="truncate">
            {runtimeStatus === 'running' || runtimeStatus === 'paused'
              ? `${runtimeStatus === 'paused' ? 'Paused' : 'Running'}: ${runningTargetLabel}`
              : 'Idle'}
          </span>
        </div>
      </div>
    </aside>
  );
}
