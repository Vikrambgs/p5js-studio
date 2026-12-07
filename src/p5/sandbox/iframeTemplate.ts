import {
  findIndexHtmlFile,
  isExternalReference,
  normalizeVirtualPath,
  parseLinkedFilesFromHtml,
} from '../../services/project/indexHtmlLinks';
import type { SketchFile } from '../../types/project';
import type { RunMode } from '../../types/runtime';
import type { PreviewBackground } from '../../types/settings';

export interface SandboxDocumentOptions {
  runId: string;
  files: SketchFile[];
  origin: string;
  baseUrl?: string;
  fitToPanel: boolean;
  background: PreviewBackground;
  runMode?: RunMode;
  targetFilePath?: string | null;
}

function resolveVendorP5Url(origin: string, baseUrl = '/'): string {
  const cleanBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const normalizedBase = cleanBase.startsWith('/') ? cleanBase : `/${cleanBase}`;
  return `${origin}${normalizedBase}vendor/p5.min.js`;
}

function buildVirtualAssetMap(files: SketchFile[]): Record<string, string> {
  const assets: Record<string, string> = {};
  for (const f of files) {
    const norm = normalizeVirtualPath(f.name);
    if (!norm) continue;
    // Skip HTML & JS code files (executed via <script> tags); embed data/asset files for fetch/loadImage
    if (f.language === 'html' || f.language === 'javascript') continue;
    assets[norm] = f.content;
    assets[norm.toLowerCase()] = f.content;
  }
  return assets;
}

export interface ResolvedRunPlan {
  mode: RunMode;
  runningFilePaths: string[];
  targetLabel: string;
}

function escapeScriptTagContent(code: string): string {
  return code.replace(/<\/(script)/gi, '<\\/$1');
}

function getBodyBackgroundCss(bg: PreviewBackground): string {
  switch (bg) {
    case 'light':
      return 'background-color: #f4f5f7;';
    case 'checker':
      return `background-color: #16181c;
        background-image:
          linear-gradient(45deg, #1f2228 25%, transparent 25%),
          linear-gradient(-45deg, #1f2228 25%, transparent 25%),
          linear-gradient(45deg, transparent 75%, #1f2228 75%),
          linear-gradient(-45deg, transparent 75%, #1f2228 75%);
        background-size: 20px 20px;
        background-position: 0 0, 0 10px, 10px -10px, -10px 0px;`;
    case 'dark':
    default:
      return 'background-color: #111315;';
  }
}

export function resolveRunPlan(
  files: SketchFile[],
  runMode: RunMode,
  activeFilePath: string | null,
): ResolvedRunPlan {
  if (runMode === 'active-file' && activeFilePath) {
    const active = files.find(
      (f) =>
        normalizeVirtualPath(f.name).toLowerCase() ===
        normalizeVirtualPath(activeFilePath).toLowerCase(),
    );
    if (active) {
      if (active.language === 'html') {
        const links = parseLinkedFilesFromHtml(active.content);
        const matched = files
          .filter((f) => links.linkedAll.has(normalizeVirtualPath(f.name)))
          .map((f) => f.name);
        return {
          mode: 'active-file',
          runningFilePaths: [active.name, ...matched],
          targetLabel: active.name,
        };
      }
      return {
        mode: 'active-file',
        runningFilePaths: [active.name],
        targetLabel: active.name,
      };
    }
  }

  const indexHtml = findIndexHtmlFile(files);
  if (indexHtml) {
    const links = parseLinkedFilesFromHtml(indexHtml.content);
    const matched = files
      .filter((f) => links.linkedAll.has(normalizeVirtualPath(f.name)))
      .map((f) => f.name);
    const scriptList = links.linkedScripts.length > 0 ? links.linkedScripts.join(', ') : 'no scripts linked';
    return {
      mode: 'index',
      runningFilePaths: [indexHtml.name, ...matched],
      targetLabel: `index.html (${scriptList})`,
    };
  }

  const fallbackJs = files.filter((f) => f.language === 'javascript').map((f) => f.name);
  return {
    mode: 'index',
    runningFilePaths: fallbackJs,
    targetLabel: fallbackJs[0] ?? 'sketch0.js',
  };
}

function buildBridgeScript(
  runId: string,
  fitToPanel: boolean,
  p5Url: string,
  virtualAssets: Record<string, string>,
): string {
  return `<script>
(function() {
  var RUN_ID = ${JSON.stringify(runId)};
  var FIT_TO_PANEL = ${JSON.stringify(fitToPanel)};
  var IS_PAUSED = false;
  var VIRTUAL_FILES = ${JSON.stringify(virtualAssets).replace(/<\/(script)/gi, '<\\/$1')};

  function resolveVirtualPath(raw) {
    if (typeof raw !== 'string') return null;
    if (/^(https?:|data:|blob:|\\/\\/)/i.test(raw)) return null;
    var clean = raw.replace(/^\\.\\//, '').replace(/^\\/+/, '').replace(/\\\\/g, '/');
    if (Object.prototype.hasOwnProperty.call(VIRTUAL_FILES, clean)) {
      return VIRTUAL_FILES[clean];
    }
    var lower = clean.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(VIRTUAL_FILES, lower)) {
      return VIRTUAL_FILES[lower];
    }
    return null;
  }

  // Intercept fetch() so loadJSON / loadStrings / loadShader / fetch work with virtual Explorer files
  if (typeof window.fetch === 'function') {
    var origFetch = window.fetch.bind(window);
    window.fetch = function(input, init) {
      var url = typeof input === 'string' ? input : (input && input.url);
      var virtualContent = resolveVirtualPath(url);
      if (virtualContent !== null) {
        if (/^data:/i.test(virtualContent)) {
          return origFetch(virtualContent, init);
        }
        var mime = /\\.json$/i.test(url) ? 'application/json' : 'text/plain; charset=utf-8';
        return Promise.resolve(new Response(virtualContent, { status: 200, headers: { 'Content-Type': mime } }));
      }
      return origFetch(input, init);
    };
  }

  // Wrap p5.prototype.loadImage when p5 initializes so imported data-URI images resolve by path
  window.addEventListener('p5Ready', function() {
    if (window.p5 && window.p5.prototype && typeof window.p5.prototype.loadImage === 'function') {
      var origLoadImage = window.p5.prototype.loadImage;
      window.p5.prototype.loadImage = function(path) {
        var resolved = resolveVirtualPath(path);
        if (resolved !== null) {
          var args = Array.prototype.slice.call(arguments);
          args[0] = resolved;
          return origLoadImage.apply(this, args);
        }
        return origLoadImage.apply(this, arguments);
      };
    }
  });

  function postToParent(type, payload) {
    try {
      window.parent.postMessage({
        source: 'p5studio-sandbox',
        runId: RUN_ID,
        type: type,
        payload: payload
      }, '*');
    } catch (_) {}
  }

  function formatValue(val, depth) {
    if (depth === undefined) depth = 0;
    if (val === null) return 'null';
    if (val === undefined) return 'undefined';
    if (typeof val === 'string') return val;
    if (typeof val === 'number' || typeof val === 'boolean') return String(val);
    if (typeof val === 'function') return '[Function ' + (val.name || 'anonymous') + ']';
    if (val instanceof Error) return val.name + ': ' + val.message;
    if (depth > 2) return '[Object]';
    try {
      if (Array.isArray(val)) {
        if (val.length > 20) {
          return '[' + val.slice(0, 20).map(function(v) { return formatValue(v, depth + 1); }).join(', ') + ', ... (' + val.length + ')]';
        }
        return '[' + val.map(function(v) { return formatValue(v, depth + 1); }).join(', ') + ']';
      }
      if (typeof val === 'object') {
        if (typeof val.toString === 'function' && val.toString !== Object.prototype.toString) {
          var customStr = val.toString();
          if (customStr && customStr !== '[object Object]') return customStr;
        }
        var keys = Object.keys(val).slice(0, 12);
        return '{ ' + keys.map(function(k) {
          return k + ': ' + formatValue(val[k], depth + 1);
        }).join(', ') + (Object.keys(val).length > 12 ? ', ...' : '') + ' }';
      }
    } catch (_) {
      return String(val);
    }
    return String(val);
  }

  ['log', 'warn', 'error', 'info'].forEach(function(level) {
    var original = console[level] ? console[level].bind(console) : function() {};
    console[level] = function() {
      var args = Array.prototype.slice.call(arguments);
      try {
        original.apply(console, args);
      } catch (_) {}
      var text = args.map(function(a) { return formatValue(a, 0); }).join(' ');
      postToParent('console', { level: level, message: text });
    };
  });

  function parseLocationFromStack(stack) {
    if (!stack) return {};
    var lines = String(stack).split('\\n');
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(/([\\w./-]+\\.js):(\\d+):(\\d+)/);
      if (m && m[1].indexOf('p5.min.js') === -1) {
        return { fileName: m[1], line: Number(m[2]), column: Number(m[3]) };
      }
    }
    return {};
  }

  window.addEventListener('error', function(event) {
    var err = event.error;
    var loc = parseLocationFromStack(err && err.stack);
    var fileName = loc.fileName || (event.filename && event.filename.indexOf('.js') !== -1 ? event.filename.split('/').pop() : undefined);
    var line = loc.line || (event.lineno > 0 ? event.lineno : undefined);
    var column = loc.column || (event.colno > 0 ? event.colno : undefined);
    var message = (err && err.message) || event.message || 'Runtime error';

    postToParent('error', {
      message: message,
      fileName: fileName,
      line: line,
      column: column,
      stack: err && err.stack ? String(err.stack) : undefined
    });
  });

  window.addEventListener('unhandledrejection', function(event) {
    var reason = event.reason;
    var loc = parseLocationFromStack(reason && reason.stack);
    var message = reason instanceof Error ? reason.message : formatValue(reason, 0);
    postToParent('error', {
      message: 'Unhandled Promise Rejection: ' + message,
      fileName: loc.fileName,
      line: loc.line,
      column: loc.column,
      stack: reason && reason.stack ? String(reason.stack) : undefined
    });
  });

  function fitCanvas() {
    var canvas = document.querySelector('canvas');
    if (!canvas) return;

    var logicalW = Number(canvas.getAttribute('data-p5-w')) || 0;
    var logicalH = Number(canvas.getAttribute('data-p5-h')) || 0;

    if (!logicalW || !logicalH) {
      var p5Inst = window.p5 && window.p5.instance;
      if (p5Inst && p5Inst.width && p5Inst.height) {
        logicalW = p5Inst.width;
        logicalH = p5Inst.height;
      } else {
        var dpr = (window.p5 && window.p5.instance && window.p5.instance._pixelDensity) || window.devicePixelRatio || 1;
        logicalW = Math.round(canvas.width / dpr) || canvas.width;
        logicalH = Math.round(canvas.height / dpr) || canvas.height;
      }
      if (logicalW > 0 && logicalH > 0) {
        canvas.setAttribute('data-p5-w', String(logicalW));
        canvas.setAttribute('data-p5-h', String(logicalH));
      }
    }

    if (!logicalW || !logicalH) return;

    if (!FIT_TO_PANEL) {
      canvas.style.width = logicalW + 'px';
      canvas.style.height = logicalH + 'px';
      document.body.style.overflow = 'auto';
      return;
    }

    document.body.style.overflow = 'hidden';
    var pad = 16;
    var availW = Math.max(40, window.innerWidth - pad);
    var availH = Math.max(40, window.innerHeight - pad);
    var scale = Math.min(1, availW / logicalW, availH / logicalH);
    canvas.style.width = Math.floor(logicalW * scale) + 'px';
    canvas.style.height = Math.floor(logicalH * scale) + 'px';
  }

  window.addEventListener('message', function(e) {
    var data = e.data;
    if (!data || data.source !== 'p5studio-host') return;
    if (data.type === 'setFitToPanel') {
      FIT_TO_PANEL = Boolean(data.payload);
      fitCanvas();
    } else if (data.type === 'pause') {
      IS_PAUSED = true;
      var instPause = window.p5 && window.p5.instance;
      if (instPause && typeof instPause.noLoop === 'function') {
        instPause.noLoop();
      }
    } else if (data.type === 'resume') {
      IS_PAUSED = false;
      var instResume = window.p5 && window.p5.instance;
      if (instResume && typeof instResume.loop === 'function') {
        instResume.loop();
      }
    } else if (data.type === 'setBackground') {
      var bg = data.payload;
      if (bg === 'light') {
        document.body.style.backgroundImage = 'none';
        document.body.style.backgroundColor = '#f4f5f7';
      } else if (bg === 'checker') {
        document.body.style.backgroundColor = '#16181c';
        document.body.style.backgroundImage =
          'linear-gradient(45deg, #1f2228 25%, transparent 25%), ' +
          'linear-gradient(-45deg, #1f2228 25%, transparent 25%), ' +
          'linear-gradient(45deg, transparent 75%, #1f2228 75%), ' +
          'linear-gradient(-45deg, transparent 75%, #1f2228 75%)';
        document.body.style.backgroundSize = '20px 20px';
        document.body.style.backgroundPosition = '0 0, 0 10px, 10px -10px, -10px 0px';
      } else {
        document.body.style.backgroundImage = 'none';
        document.body.style.backgroundColor = '#111315';
      }
    }
  });

  var framesSinceLastReport = 0;
  var lastReportTime = performance.now();

  function trackFrame() {
    if (!IS_PAUSED) framesSinceLastReport++;
    requestAnimationFrame(trackFrame);
  }
  requestAnimationFrame(trackFrame);

  setInterval(function() {
    var now = performance.now();
    var elapsed = (now - lastReportTime) / 1000;
    var fps = IS_PAUSED ? 0 : (elapsed > 0 ? Math.round(framesSinceLastReport / elapsed) : 0);
    framesSinceLastReport = 0;
    lastReportTime = now;

    var p5Inst = window.p5 && window.p5.instance;
    var canvas = document.querySelector('canvas');
    if (canvas) {
      var w = (p5Inst && p5Inst.width) || Number(canvas.getAttribute('data-p5-w')) || canvas.width;
      var h = (p5Inst && p5Inst.height) || Number(canvas.getAttribute('data-p5-h')) || canvas.height;
      if (p5Inst && p5Inst.width && p5Inst.height) {
        var prevW = Number(canvas.getAttribute('data-p5-w'));
        var prevH = Number(canvas.getAttribute('data-p5-h'));
        if (prevW !== p5Inst.width || prevH !== p5Inst.height) {
          canvas.setAttribute('data-p5-w', String(p5Inst.width));
          canvas.setAttribute('data-p5-h', String(p5Inst.height));
          fitCanvas();
        }
      }
      var renderer = (p5Inst && p5Inst._renderer && p5Inst._renderer.isP3D) ? 'WEBGL' : '2D';
      postToParent('metrics', { width: w, height: h, fps: fps, renderer: renderer });
    }
  }, 500);

  window.addEventListener('resize', fitCanvas);
  if (typeof MutationObserver !== 'undefined') {
    var obs = new MutationObserver(function() { fitCanvas(); });
    document.addEventListener('DOMContentLoaded', function() {
      obs.observe(document.body, { childList: true, subtree: true });
    });
  }
  window.addEventListener('p5Ready', function() {
    setTimeout(fitCanvas, 20);
  });
  window.addEventListener('load', function() {
    if (typeof window.p5 === 'undefined') {
      postToParent('error', {
        message: 'Failed to load p5.js runtime (' + ${JSON.stringify(p5Url)} + ').',
      });
    }
    setTimeout(fitCanvas, 40);
    postToParent('ready', {});
  });
})();
</script>`;
}

function resolveVirtualHtmlDocument(
  htmlTemplate: string,
  files: SketchFile[],
  p5Url: string,
  injectedHeadSnippet: string,
): string {
  const fileByPath = new Map<string, SketchFile>();
  for (const f of files) {
    fileByPath.set(normalizeVirtualPath(f.name).toLowerCase(), f);
  }

  let hasInjectedP5 = false;

  // Replace local <link ... href="..."> stylesheets with inline <style>
  let result = htmlTemplate.replace(
    /<link\b([^>]*)\bhref\s*=\s*["']([^"']+)["']([^>]*)>/gi,
    (fullMatch, _before, href) => {
      if (isExternalReference(href)) return fullMatch;
      const norm = normalizeVirtualPath(href).toLowerCase();
      const matchedFile = fileByPath.get(norm);
      if (!matchedFile) return fullMatch;
      return `<style>/* ${matchedFile.name} */\n${matchedFile.content}</style>`;
    },
  );

  // Replace local <script src="..."> and CDN p5 scripts
  result = result.replace(
    /<script\b([^>]*)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi,
    (fullMatch, _before, src) => {
      if (isExternalReference(src)) {
        if (/\/p5(?:\.min)?\.js(?:$|\?)/i.test(src)) {
          hasInjectedP5 = true;
          return `<script src="${p5Url}"></script>`;
        }
        return fullMatch;
      }
      const norm = normalizeVirtualPath(src).toLowerCase();
      const matchedFile = fileByPath.get(norm);
      if (!matchedFile) {
        return `<script>console.warn(${JSON.stringify(`Linked file "${src}" not found in project.`)});</script>`;
      }
      const safeName = matchedFile.name.replace(/[^\w./-]/g, '_');
      return `<script>${escapeScriptTagContent(matchedFile.content)}\n//# sourceURL=${safeName}</script>`;
    },
  );

  const headInject = `${injectedHeadSnippet}\n${
    hasInjectedP5 ? '' : `<script src="${p5Url}"></script>\n`
  }`;

  if (/<head[^>]*>/i.test(result)) {
    result = result.replace(/<head[^>]*>/i, (m) => `${m}\n${headInject}`);
  } else {
    result = `${headInject}\n${result}`;
  }

  return result;
}

export function buildSandboxSrcDoc(options: SandboxDocumentOptions): string {
  const {
    runId,
    files,
    origin,
    baseUrl = '/',
    fitToPanel,
    background,
    runMode = 'index',
    targetFilePath = null,
  } = options;

  const p5Url = resolveVendorP5Url(origin, baseUrl);
  const virtualAssets = buildVirtualAssetMap(files);
  const bridge = buildBridgeScript(runId, fitToPanel, p5Url, virtualAssets);
  const baseStyle = `<style>
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    ${getBodyBackgroundCss(background)}
  }
  main {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  canvas {
    display: block;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.35);
  }
</style>`;

  if (runMode === 'active-file' && targetFilePath) {
    const active = files.find(
      (f) =>
        normalizeVirtualPath(f.name).toLowerCase() ===
        normalizeVirtualPath(targetFilePath).toLowerCase(),
    );
    if (active) {
      if (active.language === 'html') {
        return resolveVirtualHtmlDocument(
          active.content,
          files,
          p5Url,
          `${baseStyle}\n${bridge}`,
        );
      }

      const safeName = active.name.replace(/[^\w./-]/g, '_');
      const cssFile = files.find(
        (f) => normalizeVirtualPath(f.name).toLowerCase() === 'style.css',
      );
      const customCss = cssFile ? `<style>${cssFile.content}</style>` : '';
      return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
${baseStyle}
${customCss}
${bridge}
<script src="${p5Url}"></script>
</head>
<body>
<script>${escapeScriptTagContent(active.content)}\n//# sourceURL=${safeName}</script>
</body>
</html>`;
    }
  }

  const indexHtml = findIndexHtmlFile(files);
  if (indexHtml) {
    return resolveVirtualHtmlDocument(
      indexHtml.content,
      files,
      p5Url,
      `${baseStyle}\n${bridge}`,
    );
  }

  // Fallback when no index.html exists
  const jsFiles = files
    .filter((f) => f.language === 'javascript')
    .sort((a, b) => (a.isMain === b.isMain ? 0 : a.isMain ? 1 : -1));
  const userScripts = jsFiles
    .map((file) => {
      const safeName = file.name.replace(/[^\w./-]/g, '_');
      return `<script>${escapeScriptTagContent(file.content)}\n//# sourceURL=${safeName}</script>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
${baseStyle}
${bridge}
<script src="${p5Url}"></script>
</head>
<body>
${userScripts}
</body>
</html>`;
}

export function buildStandalonePreviewHtml(
  files: SketchFile[],
  origin: string,
  title = 'p5.js Sketch',
  runMode: RunMode = 'index',
  targetFilePath: string | null = null,
  baseUrl = '/',
): string {
  const p5Url = resolveVendorP5Url(origin, baseUrl);

  if (runMode === 'active-file' && targetFilePath) {
    const active = files.find(
      (f) =>
        normalizeVirtualPath(f.name).toLowerCase() ===
        normalizeVirtualPath(targetFilePath).toLowerCase(),
    );
    if (active) {
      if (active.language === 'html') {
        return resolveVirtualHtmlDocument(active.content, files, p5Url, '');
      }
      const safeName = active.name.replace(/[^\w./-]/g, '_');
      return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtmlTitle(title)}</title>
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #111315; display: flex; align-items: center; justify-content: center; }
  canvas { display: block; }
</style>
<script src="${p5Url}"></script>
</head>
<body>
<script>${escapeScriptTagContent(active.content)}\n//# sourceURL=${safeName}</script>
</body>
</html>`;
    }
  }

  const indexHtml = findIndexHtmlFile(files);
  if (indexHtml) {
    return resolveVirtualHtmlDocument(indexHtml.content, files, p5Url, '');
  }

  const jsFiles = files
    .filter((f) => f.language === 'javascript')
    .sort((a, b) => (a.isMain === b.isMain ? 0 : a.isMain ? 1 : -1));
  const userScripts = jsFiles
    .map((file) => {
      const safeName = file.name.replace(/[^\w./-]/g, '_');
      return `<script>${escapeScriptTagContent(file.content)}\n//# sourceURL=${safeName}</script>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtmlTitle(title)}</title>
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #111315; display: flex; align-items: center; justify-content: center; }
  canvas { display: block; }
</style>
<script src="${p5Url}"></script>
</head>
<body>
${userScripts}
</body>
</html>`;
}

function escapeHtmlTitle(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
