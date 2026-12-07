import type { FileLanguage, SketchFile } from '../../types/project';

export function detectFileLanguage(fileName: string): FileLanguage {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) {
    return 'javascript';
  }
  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    return 'html';
  }
  if (lower.endsWith('.css')) {
    return 'css';
  }
  if (lower.endsWith('.json')) {
    return 'json';
  }
  return 'text';
}

export function normalizeVirtualPath(rawPath: string): string {
  const cleaned = rawPath
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .replace(/\/+/g, '/')
    .replace(/\/$/, '');
  return cleaned;
}

export function isExternalReference(ref: string): boolean {
  const trimmed = ref.trim();
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  );
}

export interface IndexHtmlLinks {
  linkedScripts: string[];
  linkedStyles: string[];
  linkedAll: Set<string>;
}

export function parseLinkedFilesFromHtml(htmlContent: string): IndexHtmlLinks {
  const linkedScripts: string[] = [];
  const linkedStyles: string[] = [];
  const linkedAll = new Set<string>();

  const scriptRegex = /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(htmlContent)) !== null) {
    const src = match[1];
    if (!isExternalReference(src)) {
      const normalized = normalizeVirtualPath(src);
      if (normalized) {
        linkedScripts.push(normalized);
        linkedAll.add(normalized);
      }
    }
  }

  const linkRegex = /<link\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi;
  while ((match = linkRegex.exec(htmlContent)) !== null) {
    const href = match[1];
    if (!isExternalReference(href)) {
      const normalized = normalizeVirtualPath(href);
      if (normalized) {
        linkedStyles.push(normalized);
        linkedAll.add(normalized);
      }
    }
  }

  return { linkedScripts, linkedStyles, linkedAll };
}

export function findIndexHtmlFile(files: SketchFile[]): SketchFile | null {
  return (
    files.find((f) => normalizeVirtualPath(f.name).toLowerCase() === 'index.html') ??
    null
  );
}

export function linkFileInHtml(htmlContent: string, filePath: string): string {
  const normalized = normalizeVirtualPath(filePath);
  const links = parseLinkedFilesFromHtml(htmlContent);
  if (links.linkedAll.has(normalized)) {
    return htmlContent;
  }

  const lower = normalized.toLowerCase();
  if (lower.endsWith('.css')) {
    const tag = `    <link rel="stylesheet" href="${normalized}" />\n`;
    if (/<\/head>/i.test(htmlContent)) {
      return htmlContent.replace(/<\/head>/i, `${tag}  </head>`);
    }
    return `${tag}${htmlContent}`;
  }

  const tag = `    <script src="${normalized}"></script>\n`;
  // Insert helper scripts before sketch0.js so classes/helpers load before main sketch
  const mainScriptMatch = htmlContent.match(
    /[ \t]*<script\b[^>]*\bsrc\s*=\s*["'](?:\.\/)?sketch0\.js["'][^>]*>/i,
  );
  if (mainScriptMatch && mainScriptMatch.index !== undefined) {
    return (
      htmlContent.slice(0, mainScriptMatch.index) +
      tag +
      htmlContent.slice(mainScriptMatch.index)
    );
  }
  if (/<\/body>/i.test(htmlContent)) {
    return htmlContent.replace(/<\/body>/i, `${tag}  </body>`);
  }
  return `${htmlContent}\n${tag}`;
}

export function unlinkFileFromHtml(htmlContent: string, filePath: string): string {
  const normalized = normalizeVirtualPath(filePath);
  const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const scriptPattern = new RegExp(
    `[ \\t]*<script\\b[^>]*\\bsrc\\s*=\\s*["'](?:\\./)?${escaped}["'][^>]*>\\s*</script>\\s*\\r?\\n?`,
    'gi',
  );
  const linkPattern = new RegExp(
    `[ \\t]*<link\\b[^>]*\\bhref\\s*=\\s*["'](?:\\./)?${escaped}["'][^>]*>\\s*\\r?\\n?`,
    'gi',
  );
  return htmlContent.replace(scriptPattern, '').replace(linkPattern, '');
}

export function updatePathReferenceInHtml(
  htmlContent: string,
  oldPath: string,
  newPath: string,
): string {
  const normOld = normalizeVirtualPath(oldPath);
  const normNew = normalizeVirtualPath(newPath);
  const escaped = normOld.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const attrPattern = new RegExp(
    `(\\b(?:src|href)\\s*=\\s*["'])(?:\\./)?${escaped}(["'])`,
    'gi',
  );
  return htmlContent.replace(attrPattern, `$1${normNew}$2`);
}
