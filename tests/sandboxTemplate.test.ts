import { describe, expect, it } from 'vitest';
import {
  buildSandboxSrcDoc,
  buildStandalonePreviewHtml,
  resolveRunPlan,
} from '../src/p5/sandbox/iframeTemplate';
import {
  buildDefaultIndexHtml,
  DEFAULT_STYLE_CSS,
} from '../src/services/project/projectTemplates';
import type { SketchFile } from '../src/types/project';

function makeFile(
  name: string,
  content: string,
  language: SketchFile['language'] = 'javascript',
  isMain = false,
): SketchFile {
  return {
    id: name,
    name,
    content,
    language,
    isMain,
    updatedAt: Date.now(),
  };
}

describe('p5.js sandboxed iframe template and run modes', () => {
  it('resolves index.html linked styles and scripts in official index mode', () => {
    const htmlFile = makeFile('index.html', buildDefaultIndexHtml('sketch0.js'), 'html');
    const cssFile = makeFile('style.css', DEFAULT_STYLE_CSS, 'css');
    const main = makeFile(
      'sketch0.js',
      'function setup() { createCanvas(400, 400); }\nfunction draw() { circle(mouseX, mouseY, 20); }',
      'javascript',
      true,
    );
    const extra = makeFile('sketch1.js', 'console.log("unlinked");', 'javascript');

    const plan = resolveRunPlan([htmlFile, cssFile, main, extra], 'index', extra.name);
    expect(plan.mode).toBe('index');
    expect(plan.runningFilePaths).toEqual(['index.html', 'style.css', 'sketch0.js']);
    expect(plan.targetLabel).toContain('sketch0.js');

    const html = buildSandboxSrcDoc({
      runId: 'run_123',
      files: [htmlFile, cssFile, main, extra],
      origin: 'http://localhost:5173',
      fitToPanel: true,
      background: 'dark',
      runMode: 'index',
    });

    expect(html).toContain('<script src="http://localhost:5173/vendor/p5.min.js"></script>');
    expect(html).not.toContain('crossorigin="anonymous"');
    expect(html).toContain('/* style.css */');
    expect(html).toContain('//# sourceURL=sketch0.js');
    expect(html).not.toContain('console.log("unlinked")');
    expect(html).toContain("data.type === 'pause'");
    expect(html).toContain("data.type === 'resume'");
  });

  it('runs the currently active file directly when runMode is active-file', () => {
    const htmlFile = makeFile('index.html', buildDefaultIndexHtml('sketch0.js'), 'html');
    const main = makeFile('sketch0.js', 'function setup(){background(0);}', 'javascript', true);
    const active = makeFile('src/sketch1.js', 'function setup(){background(255);}', 'javascript');

    const plan = resolveRunPlan([htmlFile, main, active], 'active-file', active.name);
    expect(plan.mode).toBe('active-file');
    expect(plan.runningFilePaths).toEqual(['src/sketch1.js']);
    expect(plan.targetLabel).toBe('src/sketch1.js');

    const html = buildSandboxSrcDoc({
      runId: 'run_active',
      files: [htmlFile, main, active],
      origin: 'http://localhost:5173',
      fitToPanel: true,
      background: 'dark',
      runMode: 'active-file',
      targetFilePath: active.name,
    });

    expect(html).toContain('//# sourceURL=src/sketch1.js');
    expect(html).toContain('function setup(){background(255);}');
    expect(html).not.toContain('function setup(){background(0);}');
  });

  it('escapes closing </script> tags in user code safely', () => {
    const main = makeFile('sketch0.js', 'const s = "</script><script>alert(1)</script>";');
    const html = buildSandboxSrcDoc({
      runId: 'run_esc',
      files: [main],
      origin: 'http://localhost:5173',
      fitToPanel: true,
      background: 'dark',
    });

    expect(html).not.toContain('"</script><script>alert(1)</script>"');
    expect(html).toContain('<\\/script>');
  });

  it('builds clean standalone HTML for opening preview in a new tab', () => {
    const html = buildStandalonePreviewHtml(
      [
        makeFile('index.html', buildDefaultIndexHtml('sketch0.js'), 'html'),
        makeFile('style.css', DEFAULT_STYLE_CSS, 'css'),
        makeFile('sketch0.js', 'function setup(){createCanvas(400,400);}', 'javascript', true),
      ],
      'http://localhost:5173',
      'Clean Preview',
      'index',
    );
    expect(html).toContain('<title>p5.js Sketch</title>');
    expect(html).toContain('<script src="http://localhost:5173/vendor/p5.min.js"></script>');
    expect(html).not.toContain('<button');
  });

  it('embeds virtual files for fetch/loadImage resolution and supports subpath baseUrl', () => {
    const imgAsset = makeFile('assets/pic.png', 'data:image/png;base64,AAA', 'text');
    const jsonAsset = makeFile('config.json', '{"speed": 3}', 'json');
    const main = makeFile('sketch0.js', 'async function setup(){ await loadImage("assets/pic.png"); }', 'javascript', true);

    const html = buildSandboxSrcDoc({
      runId: 'run_assets',
      files: [imgAsset, jsonAsset, main],
      origin: 'https://user.github.io',
      baseUrl: '/p5editor/',
      fitToPanel: true,
      background: 'dark',
    });

    expect(html).toContain('<script src="https://user.github.io/p5editor/vendor/p5.min.js"></script>');
    expect(html).toContain('"assets/pic.png":"data:image/png;base64,AAA"');
    expect(html).toContain('"config.json":"{\\"speed\\": 3}"');
    expect(html).toContain('p5.prototype.loadImage');
  });
});
