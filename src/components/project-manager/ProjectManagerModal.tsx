import { useRef, useState } from 'react';
import {
  Copy,
  Download,
  FileArchive,
  FileCode2,
  FileJson,
  FolderOpen,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  createProjectFromImportedJs,
  downloadJsFile,
  exportProjectAsJson,
  exportProjectAsZip,
  parseImportedProjectJson,
} from '../../services/export/projectExport';
import {
  DEFAULT_SKETCH_CODE,
  SKETCH_TEMPLATES,
} from '../../services/project/projectTemplates';
import { useProjectStore } from '../../stores/useProjectStore';
import { formatRelativeTime } from '../../utils/formatTime';
import { Modal } from '../common/Modal';

interface ProjectManagerModalProps {
  open: boolean;
  onClose: () => void;
}

export function ProjectManagerModal({
  open,
  onClose,
}: ProjectManagerModalProps) {
  const projects = useProjectStore((s) => s.projects);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const createProject = useProjectStore((s) => s.createProject);
  const switchProject = useProjectStore((s) => s.switchProject);
  const renameProject = useProjectStore((s) => s.renameProject);
  const duplicateProject = useProjectStore((s) => s.duplicateProject);
  const deleteProject = useProjectStore((s) => s.deleteProject);
  const importProject = useProjectStore((s) => s.importProject);

  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [busyExportId, setBusyExportId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await createProject(newName.trim() || 'Untitled Sketch', DEFAULT_SKETCH_CODE);
    setNewName('');
    onClose();
  };

  const handleCreateTemplate = async (title: string, code: string) => {
    await createProject(title, code);
    onClose();
  };

  const handleRenameSubmit = async (id: string) => {
    if (editingName.trim()) {
      await renameProject(id, editingName.trim());
    }
    setEditingId(null);
  };

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      if (file.name.endsWith('.json')) {
        const imported = parseImportedProjectJson(text);
        await importProject(imported);
        onClose();
      } else if (file.name.endsWith('.js')) {
        const imported = createProjectFromImportedJs(file.name, text);
        await importProject(imported);
        onClose();
      } else {
        setImportError('Please select a .js or .json file.');
      }
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Failed to import file.',
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleExportZip = async (projectId: string) => {
    const project = projects.find((p) => p.id === projectId);
    if (!project) return;
    setBusyExportId(projectId);
    try {
      await exportProjectAsZip(project);
    } finally {
      setBusyExportId(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Projects"
      subtitle="Stored locally in IndexedDB — no account required."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Create & Import Bar */}
        <div className="flex flex-col sm:flex-row gap-2">
          <form onSubmit={handleCreate} className="flex-1 flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New project name..."
              className="flex-1 h-7 px-2.5 rounded-[3px] text-[11px] bg-[var(--app-bg)] border border-[var(--border-strong)] text-[var(--text-primary)] outline-none focus:border-[var(--accent-focus)]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 h-7 px-3 rounded-[3px] text-[11px] font-medium border border-emerald-400/40 bg-[var(--accent-run)] hover:bg-[var(--accent-run-hover)] text-white cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Sketch
            </button>
          </form>

          <input
            ref={fileInputRef}
            type="file"
            accept=".js,.json"
            onChange={handleImportFiles}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 h-7 px-3 rounded-[3px] text-[11px] bg-[var(--surface-elevated)] hover:border-[var(--border-strong)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Import .js / .json
          </button>
        </div>

        {importError && (
          <div className="px-3 py-2 rounded-[3px] bg-red-500/15 border border-red-500/40 text-[11px] text-[var(--error-text)]">
            {importError}
          </div>
        )}

        {/* Saved Projects List */}
        <div className="space-y-1.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Saved Projects ({projects.length})
          </h3>
          <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-md overflow-hidden">
            {projects.map((project) => {
              const isActive = project.id === activeProjectId;
              const isEditing = editingId === project.id;
              const mainFile =
                project.files.find((f) => f.isMain) ?? project.files[0];

              return (
                <div
                  key={project.id}
                  className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-2.5 ${
                    isActive
                      ? 'bg-[var(--surface-elevated)]'
                      : 'bg-[var(--surface-bg)] hover:bg-[var(--surface-elevated)]/50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenameSubmit(project.id);
                        }}
                      >
                        <input
                          type="text"
                          autoFocus
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          onBlur={() => void handleRenameSubmit(project.id)}
                          className="h-6 px-1.5 rounded-[3px] text-[11px] bg-[var(--app-bg)] border border-[var(--accent-focus)] text-[var(--text-primary)] outline-none w-48"
                        />
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          void switchProject(project.id);
                          onClose();
                        }}
                        className="flex items-center gap-2 text-left cursor-pointer group"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-[var(--accent-focus)] shrink-0" />
                        <span className="text-xs font-medium text-[var(--text-primary)] group-hover:underline truncate">
                          {project.name}
                        </span>
                        {isActive && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-run)]/20 text-[var(--accent-focus)] font-medium">
                            Active
                          </span>
                        )}
                      </button>
                    )}
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5 pl-5">
                      {project.files.length}{' '}
                      {project.files.length === 1 ? 'file' : 'files'} · Updated{' '}
                      {formatRelativeTime(project.updatedAt)}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="Rename project"
                      onClick={() => {
                        setEditingId(project.id);
                        setEditingName(project.name);
                      }}
                      className="p-1.5 rounded-[3px] hover:bg-[var(--hover-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Duplicate project"
                      onClick={() => void duplicateProject(project.id)}
                      className="p-1.5 rounded-[3px] hover:bg-[var(--hover-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {mainFile && (
                      <button
                        type="button"
                        title={`Download ${mainFile.name}`}
                        onClick={() => downloadJsFile(mainFile)}
                        className="p-1.5 rounded-[3px] hover:bg-[var(--hover-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      title="Export JSON"
                      onClick={() => exportProjectAsJson(project)}
                      className="p-1.5 rounded-[3px] hover:bg-[var(--hover-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <FileJson className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Export ZIP bundle"
                      disabled={busyExportId === project.id}
                      onClick={() => void handleExportZip(project.id)}
                      className="p-1.5 rounded-[3px] hover:bg-[var(--hover-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
                    >
                      <FileArchive className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Delete project"
                      onClick={() => void deleteProject(project.id)}
                      className="p-1.5 rounded-[3px] hover:bg-red-500/20 text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Starter Templates */}
        <div className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Starter Templates
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {SKETCH_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => void handleCreateTemplate(tpl.title, tpl.code)}
                className="text-left p-2.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/40 hover:bg-[var(--surface-elevated)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                  <FileCode2 className="w-3.5 h-3.5 text-[var(--accent-focus)]" />
                  {tpl.title}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                  {tpl.description}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
