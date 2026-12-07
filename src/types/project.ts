export type FileLanguage = 'javascript' | 'html' | 'css' | 'json' | 'text';

export interface SketchFile {
  id: string;
  /** Relative file path inside project, e.g. 'sketch0.js', 'index.html', 'src/particle.js' */
  name: string;
  content: string;
  language: FileLanguage;
  isMain?: boolean;
  updatedAt: number;
}

export interface Project {
  id: string;
  name: string;
  files: SketchFile[];
  /** Explicit folder paths (including empty folders), e.g. ['src', 'src/utils'] */
  folders?: string[];
  /** Ordered list of file IDs currently open in editor tabs */
  openFileIds?: string[];
  activeFileId: string;
  createdAt: number;
  updatedAt: number;
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface SerializedProjectV1 {
  schemaVersion: 1;
  exportedAt: string;
  project: Project;
}
