import type { Project, SerializedProjectV1, SketchFile } from '../../types/project';
import { sanitizeFileName, triggerBlobDownload } from '../../utils/download';
import { createId } from '../../utils/formatTime';
import {
  detectFileLanguage,
  findIndexHtmlFile,
  normalizeVirtualPath,
} from '../project/indexHtmlLinks';
import {
  createProjectFromTemplate,
  ensureProjectCoreFiles,
} from '../project/projectTemplates';

export function downloadJsFile(file: SketchFile): void {
  const mime =
    file.language === 'html'
      ? 'text/html;charset=utf-8'
      : file.language === 'css'
        ? 'text/css;charset=utf-8'
        : file.language === 'json'
          ? 'application/json;charset=utf-8'
          : 'application/javascript;charset=utf-8';
  const blob = new Blob([file.content], { type: mime });
  const baseName = file.name.split('/').pop() || file.name;
  triggerBlobDownload(blob, baseName);
}

export function serializeProjectToJson(project: Project): string {
  const payload: SerializedProjectV1 = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    project,
  };
  return JSON.stringify(payload, null, 2);
}

export function exportProjectAsJson(project: Project): void {
  const json = serializeProjectToJson(project);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  triggerBlobDownload(blob, `${sanitizeFileName(project.name)}.p5project.json`);
}

export function buildStandaloneHtml(project: Project): string {
  const indexFile = findIndexHtmlFile(project.files);
  if (indexFile) {
    return indexFile.content;
  }

  const orderedFiles = project.files
    .filter((f) => f.name.toLowerCase().endsWith('.js'))
    .sort((a, b) => {
      if (a.isMain && !b.isMain) return 1;
      if (!a.isMain && b.isMain) return -1;
      return a.name.localeCompare(b.name);
    });

  const scriptTags = orderedFiles
    .map((file) => `    <script src="./${file.name}"></script>`)
    .join('\n');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(project.name)}</title>
    <style>
      html, body {
        margin: 0;
        padding: 0;
        background: #111315;
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 100vh;
      }
      canvas {
        display: block;
      }
    </style>
    <script src="https://cdn.jsdelivr.net/npm/p5@2.4.0/lib/p5.min.js"></script>
  </head>
  <body>
${scriptTags}
  </body>
</html>
`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function buildProjectZipBlob(project: Project): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  for (const file of project.files) {
    zip.file(normalizeVirtualPath(file.name), file.content);
  }
  if (!findIndexHtmlFile(project.files)) {
    zip.file('index.html', buildStandaloneHtml(project));
  }
  zip.file(
    'project.json',
    serializeProjectToJson(project),
  );

  return zip.generateAsync({ type: 'blob' });
}

export async function exportProjectAsZip(project: Project): Promise<void> {
  const blob = await buildProjectZipBlob(project);
  triggerBlobDownload(blob, `${sanitizeFileName(project.name)}.zip`);
}

export function parseImportedProjectJson(rawJson: string): Project {
  const parsed: unknown = JSON.parse(rawJson);

  let candidate: unknown = parsed;
  if (
    typeof parsed === 'object' &&
    parsed !== null &&
    'project' in parsed &&
    typeof (parsed as SerializedProjectV1).project === 'object'
  ) {
    candidate = (parsed as SerializedProjectV1).project;
  }

  if (typeof candidate !== 'object' || candidate === null) {
    throw new Error('Invalid project JSON format.');
  }

  const obj = candidate as Partial<Project>;
  if (typeof obj.name !== 'string' || !Array.isArray(obj.files) || obj.files.length === 0) {
    throw new Error('Project JSON must contain a name and at least one file.');
  }

  const now = Date.now();
  const normalizedFiles: SketchFile[] = obj.files.map((f, index) => {
    if (typeof f?.name !== 'string' || typeof f?.content !== 'string') {
      throw new Error(`Invalid file entry at index ${index}.`);
    }
    const cleanPath = normalizeVirtualPath(f.name) || `file${index}.js`;
    return {
      id: createId('file'),
      name: cleanPath,
      content: f.content,
      language: detectFileLanguage(cleanPath),
      isMain: Boolean(f.isMain) || index === 0,
      updatedAt: now,
    };
  });

  return ensureProjectCoreFiles({
    id: createId('proj'),
    name: obj.name.trim() || 'Imported Sketch',
    files: normalizedFiles,
    folders: Array.isArray(obj.folders) ? obj.folders : [],
    activeFileId: normalizedFiles[0].id,
    createdAt: now,
    updatedAt: now,
  });
}

export function createProjectFromImportedJs(fileName: string, content: string): Project {
  const baseName = fileName.replace(/\.js$/i, '').trim() || 'Imported Sketch';
  return createProjectFromTemplate(baseName, content);
}
