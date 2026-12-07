import { create } from 'zustand';
import {
  detectFileLanguage,
  findIndexHtmlFile,
  linkFileInHtml,
  normalizeVirtualPath,
  unlinkFileFromHtml,
  updatePathReferenceInHtml,
} from '../services/project/indexHtmlLinks';
import {
  createProjectFromTemplate,
  createSketchFile,
  DEFAULT_SKETCH_CODE,
  ensureProjectCoreFiles,
} from '../services/project/projectTemplates';
import {
  deleteProjectFromDb,
  getAllProjects,
  getPreference,
  saveProjectToDb,
  setPreference,
} from '../services/storage/indexedDbStorage';
import type { Project, SaveStatus, SketchFile } from '../types/project';
import { debounce } from '../utils/debounce';
import { createId } from '../utils/formatTime';

const ACTIVE_PROJECT_PREF_KEY = 'active_project_id';

export interface ImportedDeviceFile {
  name: string;
  content: string;
}

interface ProjectState {
  projects: Project[];
  activeProjectId: string;
  hydrated: boolean;
  saveStatus: SaveStatus;
  lastSavedAt: number | null;
  lastError: string | null;

  hydrateProjects: () => Promise<void>;
  getActiveProject: () => Project | null;
  getActiveFile: () => SketchFile | null;

  createProject: (name?: string, code?: string) => Promise<Project>;
  renameProject: (projectId: string, newName: string) => Promise<void>;
  duplicateProject: (projectId: string) => Promise<Project | null>;
  deleteProject: (projectId: string) => Promise<void>;
  switchProject: (projectId: string) => Promise<void>;
  importProject: (project: Project) => Promise<void>;

  addFile: (filePath: string, content?: string) => Promise<SketchFile | null>;
  renameFile: (fileId: string, newPath: string) => Promise<void>;
  moveFile: (fileId: string, targetFolder: string) => Promise<void>;
  deleteFile: (fileId: string) => Promise<void>;
  closeFileTab: (fileId: string) => void;
  setActiveFile: (fileId: string) => void;
  updateFileContent: (fileId: string, content: string, autoSaveEnabled: boolean) => void;
  saveActiveProjectNow: () => Promise<void>;
  flushPendingSave: () => void;

  createFolder: (folderPath: string) => Promise<boolean>;
  renameFolder: (oldFolderPath: string, newFolderPath: string) => Promise<void>;
  moveFolder: (folderPath: string, targetParentFolder: string) => Promise<void>;
  deleteFolder: (folderPath: string) => Promise<void>;

  toggleLinkInIndexHtml: (fileId: string, link: boolean) => Promise<void>;
  importDeviceFiles: (
    items: ImportedDeviceFile[],
    targetFolder?: string,
  ) => Promise<SketchFile[]>;
}

let debouncedPersist: ((project: Project) => void) & { cancel: () => void; flush: () => void };

function collectFolderAncestors(folderPath: string): string[] {
  const norm = normalizeVirtualPath(folderPath);
  if (!norm) return [];
  const parts = norm.split('/').filter(Boolean);
  const res: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    res.push(parts.slice(0, i + 1).join('/'));
  }
  return res;
}

function getBaseName(filePath: string): string {
  const norm = normalizeVirtualPath(filePath);
  const idx = norm.lastIndexOf('/');
  return idx === -1 ? norm : norm.slice(idx + 1);
}

export const useProjectStore = create<ProjectState>((set, get) => {
  const persistProject = async (project: Project) => {
    set({ saveStatus: 'saving', lastError: null });
    try {
      await saveProjectToDb(project);
      set({ saveStatus: 'saved', lastSavedAt: Date.now() });
    } catch (err) {
      set({
        saveStatus: 'error',
        lastError: err instanceof Error ? err.message : 'Failed to save project',
      });
    }
  };

  debouncedPersist = debounce((project: Project) => {
    void persistProject(project);
  }, 500);

  const commitActiveProject = async (updater: (project: Project) => Project) => {
    const active = get().getActiveProject();
    if (!active) return;
    const updated = updater(active);
    set((state) => ({
      projects: state.projects.map((p) => (p.id === updated.id ? updated : p)),
    }));
    await persistProject(updated);
  };

  return {
    projects: [],
    activeProjectId: '',
    hydrated: false,
    saveStatus: 'idle',
    lastSavedAt: null,
    lastError: null,

    hydrateProjects: async () => {
      let existing = await getAllProjects();
      if (existing.length === 0) {
        const starter = createProjectFromTemplate('My First Sketch', DEFAULT_SKETCH_CODE);
        await saveProjectToDb(starter);
        existing = [starter];
      } else {
        existing = existing.map(ensureProjectCoreFiles);
      }

      const savedActiveId = await getPreference<string>(ACTIVE_PROJECT_PREF_KEY);
      const active =
        existing.find((p) => p.id === savedActiveId) ?? existing[0];

      await setPreference(ACTIVE_PROJECT_PREF_KEY, active.id);
      set({
        projects: existing,
        activeProjectId: active.id,
        hydrated: true,
        saveStatus: 'saved',
        lastSavedAt: active.updatedAt,
      });
    },

    getActiveProject: () => {
      const { projects, activeProjectId } = get();
      return projects.find((p) => p.id === activeProjectId) ?? null;
    },

    getActiveFile: () => {
      const project = get().getActiveProject();
      if (!project || !project.activeFileId) return null;
      return (
        project.files.find((f) => f.id === project.activeFileId) ?? null
      );
    },

    createProject: async (name = 'Untitled Sketch', code = DEFAULT_SKETCH_CODE) => {
      debouncedPersist.flush();
      const project = createProjectFromTemplate(name.trim() || 'Untitled Sketch', code);
      await saveProjectToDb(project);
      await setPreference(ACTIVE_PROJECT_PREF_KEY, project.id);
      set((state) => ({
        projects: [project, ...state.projects],
        activeProjectId: project.id,
        saveStatus: 'saved',
        lastSavedAt: Date.now(),
      }));
      return project;
    },

    renameProject: async (projectId, newName) => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      const now = Date.now();
      let updatedProject: Project | null = null;

      set((state) => ({
        projects: state.projects.map((p) => {
          if (p.id !== projectId) return p;
          updatedProject = { ...p, name: trimmed, updatedAt: now };
          return updatedProject;
        }),
      }));

      if (updatedProject) {
        await persistProject(updatedProject);
      }
    },

    duplicateProject: async (projectId) => {
      debouncedPersist.flush();
      const source = get().projects.find((p) => p.id === projectId);
      if (!source) return null;
      const now = Date.now();
      const idMap = new Map<string, string>();
      const clonedFiles = source.files.map((f) => {
        const nextId = createId('file');
        idMap.set(f.id, nextId);
        return {
          ...f,
          id: nextId,
          updatedAt: now,
        };
      });
      const clonedOpenIds = (source.openFileIds ?? [source.activeFileId])
        .map((id) => idMap.get(id))
        .filter((id): id is string => Boolean(id));
      const copy: Project = {
        id: createId('proj'),
        name: `${source.name} (Copy)`,
        files: clonedFiles,
        folders: [...(source.folders ?? [])],
        openFileIds: clonedOpenIds.length > 0 ? clonedOpenIds : [clonedFiles[0].id],
        activeFileId: idMap.get(source.activeFileId) ?? clonedFiles[0].id,
        createdAt: now,
        updatedAt: now,
      };
      await saveProjectToDb(copy);
      await setPreference(ACTIVE_PROJECT_PREF_KEY, copy.id);
      set((state) => ({
        projects: [copy, ...state.projects],
        activeProjectId: copy.id,
        saveStatus: 'saved',
        lastSavedAt: now,
      }));
      return copy;
    },

    deleteProject: async (projectId) => {
      debouncedPersist.cancel();
      const remaining = get().projects.filter((p) => p.id !== projectId);
      await deleteProjectFromDb(projectId);

      if (remaining.length === 0) {
        const fresh = createProjectFromTemplate('Untitled Sketch', DEFAULT_SKETCH_CODE);
        await saveProjectToDb(fresh);
        await setPreference(ACTIVE_PROJECT_PREF_KEY, fresh.id);
        set({
          projects: [fresh],
          activeProjectId: fresh.id,
          saveStatus: 'saved',
          lastSavedAt: Date.now(),
        });
        return;
      }

      const nextActiveId =
        get().activeProjectId === projectId
          ? remaining[0].id
          : get().activeProjectId;

      await setPreference(ACTIVE_PROJECT_PREF_KEY, nextActiveId);
      set({
        projects: remaining,
        activeProjectId: nextActiveId,
      });
    },

    switchProject: async (projectId) => {
      debouncedPersist.flush();
      const exists = get().projects.some((p) => p.id === projectId);
      if (!exists) return;
      await setPreference(ACTIVE_PROJECT_PREF_KEY, projectId);
      set({ activeProjectId: projectId });
    },

    importProject: async (project) => {
      debouncedPersist.flush();
      const normalized = ensureProjectCoreFiles(project);
      await saveProjectToDb(normalized);
      await setPreference(ACTIVE_PROJECT_PREF_KEY, normalized.id);
      set((state) => ({
        projects: [normalized, ...state.projects],
        activeProjectId: normalized.id,
        saveStatus: 'saved',
        lastSavedAt: Date.now(),
      }));
    },

    addFile: async (filePath, content = '') => {
      const active = get().getActiveProject();
      if (!active) return null;
      const cleanPath = sanitizeFilePath(filePath);
      if (!cleanPath) return null;
      if (active.files.some((f) => f.name.toLowerCase() === cleanPath.toLowerCase())) {
        return null;
      }

      const newFile = createSketchFile(cleanPath, content, false);
      const now = Date.now();
      const slashIdx = cleanPath.lastIndexOf('/');
      const parentFolder = slashIdx > 0 ? cleanPath.slice(0, slashIdx) : '';
      const nextFolders = Array.from(
        new Set([
          ...(active.folders ?? []),
          ...collectFolderAncestors(parentFolder),
        ]),
      );

      await commitActiveProject((proj) => ({
        ...proj,
        files: [...proj.files, newFile],
        folders: nextFolders,
        openFileIds: [...(proj.openFileIds ?? []), newFile.id],
        activeFileId: newFile.id,
        updatedAt: now,
      }));
      return newFile;
    },

    renameFile: async (fileId, newPath) => {
      const active = get().getActiveProject();
      if (!active) return;
      const target = active.files.find((f) => f.id === fileId);
      if (!target) return;

      const cleanPath = sanitizeFilePath(newPath);
      if (!cleanPath) return;
      if (
        active.files.some(
          (f) => f.id !== fileId && f.name.toLowerCase() === cleanPath.toLowerCase(),
        )
      ) {
        return;
      }

      const oldPath = target.name;
      const now = Date.now();
      const slashIdx = cleanPath.lastIndexOf('/');
      const parentFolder = slashIdx > 0 ? cleanPath.slice(0, slashIdx) : '';
      const nextFolders = Array.from(
        new Set([
          ...(active.folders ?? []),
          ...collectFolderAncestors(parentFolder),
        ]),
      );

      await commitActiveProject((proj) => {
        const indexHtml = findIndexHtmlFile(proj.files);
        return {
          ...proj,
          folders: nextFolders,
          files: proj.files.map((f) => {
            if (f.id === fileId) {
              return {
                ...f,
                name: cleanPath,
                language: detectFileLanguage(cleanPath),
                updatedAt: now,
              };
            }
            if (indexHtml && f.id === indexHtml.id && f.id !== fileId) {
              return {
                ...f,
                content: updatePathReferenceInHtml(f.content, oldPath, cleanPath),
                updatedAt: now,
              };
            }
            return f;
          }),
          updatedAt: now,
        };
      });
    },

    moveFile: async (fileId, targetFolder) => {
      const active = get().getActiveProject();
      if (!active) return;
      const target = active.files.find((f) => f.id === fileId);
      if (!target) return;

      const normFolder = normalizeVirtualPath(targetFolder);
      const baseName = getBaseName(target.name);
      const nextPath = normFolder ? `${normFolder}/${baseName}` : baseName;
      if (nextPath === target.name) return;

      await get().renameFile(fileId, nextPath);
    },

    deleteFile: async (fileId) => {
      const active = get().getActiveProject();
      if (!active || active.files.length <= 1) return;
      const target = active.files.find((f) => f.id === fileId);
      if (!target) return;

      const remainingFiles = active.files.filter((f) => f.id !== fileId);
      const remainingOpenIds = (active.openFileIds ?? []).filter(
        (id) => id !== fileId && remainingFiles.some((f) => f.id === id),
      );
      const nextActiveFileId =
        active.activeFileId === fileId
          ? (remainingOpenIds[0] ?? '')
          : active.activeFileId;
      const now = Date.now();

      await commitActiveProject((proj) => {
        const indexHtml = findIndexHtmlFile(remainingFiles);
        return {
          ...proj,
          files: remainingFiles.map((f) =>
            indexHtml && f.id === indexHtml.id
              ? {
                  ...f,
                  content: unlinkFileFromHtml(f.content, target.name),
                  updatedAt: now,
                }
              : f,
          ),
          openFileIds: remainingOpenIds,
          activeFileId: nextActiveFileId,
          updatedAt: now,
        };
      });
    },

    closeFileTab: (fileId) => {
      const active = get().getActiveProject();
      if (!active) return;
      const currentOpen = active.openFileIds ?? [];
      const idx = currentOpen.indexOf(fileId);
      if (idx === -1) return;

      const nextOpen = currentOpen.filter((id) => id !== fileId);
      let nextActiveId = active.activeFileId;
      if (active.activeFileId === fileId) {
        nextActiveId = nextOpen[Math.min(idx, nextOpen.length - 1)] ?? '';
      }

      const updated: Project = {
        ...active,
        openFileIds: nextOpen,
        activeFileId: nextActiveId,
      };
      set((state) => ({
        projects: state.projects.map((p) => (p.id === updated.id ? updated : p)),
      }));
      void persistProject(updated);
    },

    setActiveFile: (fileId) => {
      const active = get().getActiveProject();
      if (!active || !active.files.some((f) => f.id === fileId)) return;
      const currentOpen = active.openFileIds ?? [];
      const nextOpen = currentOpen.includes(fileId)
        ? currentOpen
        : [...currentOpen, fileId];
      const updated: Project = {
        ...active,
        openFileIds: nextOpen,
        activeFileId: fileId,
      };
      set((state) => ({
        projects: state.projects.map((p) => (p.id === updated.id ? updated : p)),
      }));
      void persistProject(updated);
    },

    updateFileContent: (fileId, content, autoSaveEnabled) => {
      const now = Date.now();
      let updatedProject: Project | null = null;

      set((state) => ({
        saveStatus: autoSaveEnabled ? 'saving' : 'idle',
        projects: state.projects.map((p) => {
          if (p.id !== state.activeProjectId) return p;
          updatedProject = {
            ...p,
            updatedAt: now,
            files: p.files.map((f) =>
              f.id === fileId ? { ...f, content, updatedAt: now } : f,
            ),
          };
          return updatedProject;
        }),
      }));

      if (updatedProject && autoSaveEnabled) {
        debouncedPersist(updatedProject);
      }
    },

    saveActiveProjectNow: async () => {
      debouncedPersist.cancel();
      const active = get().getActiveProject();
      if (!active) return;
      await persistProject(active);
    },

    flushPendingSave: () => {
      debouncedPersist.flush();
    },

    createFolder: async (folderPath) => {
      const active = get().getActiveProject();
      if (!active) return false;
      const cleanFolder = sanitizeFilePath(folderPath);
      if (!cleanFolder) return false;

      // Prevent folder collision with an existing file path
      if (
        active.files.some(
          (f) => f.name.toLowerCase() === cleanFolder.toLowerCase(),
        )
      ) {
        return false;
      }

      const ancestors = collectFolderAncestors(cleanFolder);
      const existingFolders = new Set(active.folders ?? []);
      if (existingFolders.has(cleanFolder)) return false;

      for (const a of ancestors) existingFolders.add(a);
      const now = Date.now();
      await commitActiveProject((proj) => ({
        ...proj,
        folders: Array.from(existingFolders).sort(),
        updatedAt: now,
      }));
      return true;
    },

    renameFolder: async (oldFolderPath, newFolderPath) => {
      const active = get().getActiveProject();
      if (!active) return;
      const normOld = normalizeVirtualPath(oldFolderPath);
      const normNew = sanitizeFilePath(newFolderPath);
      if (!normOld || !normNew || normOld === normNew) return;
      if (normNew.startsWith(`${normOld}/`)) return;

      const now = Date.now();
      const oldPrefix = `${normOld}/`;
      const renameMap = new Map<string, string>();

      const updatedFiles = active.files.map((f) => {
        if (f.name.startsWith(oldPrefix)) {
          const nextName = `${normNew}/${f.name.slice(oldPrefix.length)}`;
          renameMap.set(f.name, nextName);
          return {
            ...f,
            name: nextName,
            language: detectFileLanguage(nextName),
            updatedAt: now,
          };
        }
        return f;
      });

      const nextFolders = new Set<string>();
      for (const folder of active.folders ?? []) {
        if (folder === normOld) {
          for (const a of collectFolderAncestors(normNew)) nextFolders.add(a);
        } else if (folder.startsWith(oldPrefix)) {
          const moved = `${normNew}/${folder.slice(oldPrefix.length)}`;
          for (const a of collectFolderAncestors(moved)) nextFolders.add(a);
        } else {
          nextFolders.add(folder);
        }
      }

      const indexHtml = findIndexHtmlFile(updatedFiles);
      const finalFiles = updatedFiles.map((f) => {
        if (indexHtml && f.id === indexHtml.id && renameMap.size > 0) {
          let html = f.content;
          for (const [oldPath, newPath] of renameMap.entries()) {
            html = updatePathReferenceInHtml(html, oldPath, newPath);
          }
          return { ...f, content: html, updatedAt: now };
        }
        return f;
      });

      await commitActiveProject((proj) => ({
        ...proj,
        files: finalFiles,
        folders: Array.from(nextFolders).sort(),
        updatedAt: now,
      }));
    },

    moveFolder: async (folderPath, targetParentFolder) => {
      const normSrc = normalizeVirtualPath(folderPath);
      const normTarget = normalizeVirtualPath(targetParentFolder);
      if (!normSrc) return;
      if (normTarget === normSrc || normTarget.startsWith(`${normSrc}/`)) return;

      const folderBase = getBaseName(normSrc);
      const destPath = normTarget ? `${normTarget}/${folderBase}` : folderBase;
      if (destPath === normSrc) return;

      await get().renameFolder(normSrc, destPath);
    },

    deleteFolder: async (folderPath) => {
      const active = get().getActiveProject();
      if (!active) return;
      const normFolder = normalizeVirtualPath(folderPath);
      if (!normFolder) return;

      const prefix = `${normFolder}/`;
      const deletedPaths = active.files
        .filter((f) => f.name.startsWith(prefix))
        .map((f) => f.name);
      const remainingFiles = active.files.filter((f) => !f.name.startsWith(prefix));
      if (remainingFiles.length === 0) return;

      const remainingFolders = (active.folders ?? []).filter(
        (fld) => fld !== normFolder && !fld.startsWith(prefix),
      );
      const remainingOpenIds = (active.openFileIds ?? []).filter((id) =>
        remainingFiles.some((f) => f.id === id),
      );
      const nextActiveId = remainingFiles.some((f) => f.id === active.activeFileId)
        ? active.activeFileId
        : (remainingOpenIds[0] ?? '');

      const now = Date.now();
      const indexHtml = findIndexHtmlFile(remainingFiles);
      const finalFiles = remainingFiles.map((f) => {
        if (indexHtml && f.id === indexHtml.id && deletedPaths.length > 0) {
          let html = f.content;
          for (const p of deletedPaths) {
            html = unlinkFileFromHtml(html, p);
          }
          return { ...f, content: html, updatedAt: now };
        }
        return f;
      });

      await commitActiveProject((proj) => ({
        ...proj,
        files: finalFiles,
        folders: remainingFolders,
        openFileIds: remainingOpenIds,
        activeFileId: nextActiveId,
        updatedAt: now,
      }));
    },

    toggleLinkInIndexHtml: async (fileId, link) => {
      const active = get().getActiveProject();
      if (!active) return;
      const target = active.files.find((f) => f.id === fileId);
      const indexHtml = findIndexHtmlFile(active.files);
      if (!target || !indexHtml || target.id === indexHtml.id) return;

      const now = Date.now();
      const nextHtml = link
        ? linkFileInHtml(indexHtml.content, target.name)
        : unlinkFileFromHtml(indexHtml.content, target.name);

      await commitActiveProject((proj) => ({
        ...proj,
        files: proj.files.map((f) =>
          f.id === indexHtml.id ? { ...f, content: nextHtml, updatedAt: now } : f,
        ),
        updatedAt: now,
      }));
    },

    importDeviceFiles: async (items, targetFolder = '') => {
      const active = get().getActiveProject();
      if (!active || items.length === 0) return [];

      const normFolder = normalizeVirtualPath(targetFolder);
      const now = Date.now();
      const nextFolders = new Set(active.folders ?? []);
      for (const a of collectFolderAncestors(normFolder)) nextFolders.add(a);

      let nextFiles = [...active.files];
      const imported: SketchFile[] = [];

      for (const item of items) {
        const cleanBase = sanitizeFilePath(getBaseName(item.name));
        if (!cleanBase) continue;
        const fullPath = normFolder ? `${normFolder}/${cleanBase}` : cleanBase;
        const existingIdx = nextFiles.findIndex(
          (f) => f.name.toLowerCase() === fullPath.toLowerCase(),
        );
        if (existingIdx !== -1) {
          const updatedFile: SketchFile = {
            ...nextFiles[existingIdx],
            content: item.content,
            language: detectFileLanguage(fullPath),
            updatedAt: now,
          };
          nextFiles[existingIdx] = updatedFile;
          imported.push(updatedFile);
        } else {
          const created = createSketchFile(fullPath, item.content, false);
          nextFiles = [...nextFiles, created];
          imported.push(created);
        }
      }

      if (imported.length === 0) return [];

      await commitActiveProject((proj) => {
        const nextOpen = [...(proj.openFileIds ?? [])];
        for (const f of imported) {
          if (!nextOpen.includes(f.id)) nextOpen.push(f.id);
        }
        return {
          ...proj,
          files: nextFiles,
          folders: Array.from(nextFolders).sort(),
          openFileIds: nextOpen,
          activeFileId: imported[imported.length - 1].id,
          updatedAt: now,
        };
      });
      return imported;
    },
  };
});

function sanitizeFilePath(raw: string): string {
  const normalized = normalizeVirtualPath(raw);
  if (!normalized) return '';
  const parts = normalized
    .split('/')
    .map((segment) =>
      segment.trim().replace(/[<>:"|?*\x00-\x1f]/g, '_'),
    )
    .filter((segment) => segment !== '' && segment !== '.' && segment !== '..');
  return parts.join('/');
}
