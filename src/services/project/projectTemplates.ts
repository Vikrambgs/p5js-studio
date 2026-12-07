import type { Project, SketchFile } from '../../types/project';
import { createId } from '../../utils/formatTime';
import {
  detectFileLanguage,
  normalizeVirtualPath,
} from './indexHtmlLinks';

export const DEFAULT_SKETCH_CODE = `function setup() {
  createCanvas(600, 400);
  background(30);
}

function draw() {
  // Write your sketch here
}
`;

export const DEFAULT_STYLE_CSS = `html,
body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #111315;
  display: flex;
  align-items: center;
  justify-content: center;
}

canvas {
  display: block;
}
`;

export function buildDefaultIndexHtml(scriptPath = 'sketch0.js'): string {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>p5.js Sketch</title>
    <link rel="stylesheet" href="style.css" />
    <script src="https://cdn.jsdelivr.net/npm/p5@2.4.0/lib/p5.min.js"></script>
  </head>
  <body>
    <main></main>
    <script src="${scriptPath}"></script>
  </body>
</html>
`;
}

export interface SketchTemplate {
  id: string;
  title: string;
  description: string;
  code: string;
}

export const SKETCH_TEMPLATES: SketchTemplate[] = [
  {
    id: 'starter',
    title: 'Blank Starter',
    description: 'Minimal 600x400 canvas with setup() and draw().',
    code: DEFAULT_SKETCH_CODE,
  },
  {
    id: 'interactive-orbits',
    title: 'Vector Orbits',
    description: 'Interactive p5.Vector particle field responding to mouse position.',
    code: `let particles = [];

function setup() {
  createCanvas(600, 400);
  colorMode(HSB, 360, 100, 100, 100);
  for (let i = 0; i < 65; i++) {
    particles.push({
      pos: createVector(random(width), random(height)),
      vel: p5.Vector.random2D().mult(random(0.5, 2)),
      hue: random(150, 210),
      size: random(3, 7),
    });
  }
  background(220, 18, 10);
}

function draw() {
  background(220, 18, 10, 16);
  const target = createVector(mouseX || width / 2, mouseY || height / 2);

  noStroke();
  for (const p of particles) {
    const dir = p5.Vector.sub(target, p.pos);
    const d = constrain(dir.mag(), 20, 250);
    dir.normalize().mult(mouseIsPressed ? -0.35 : 18 / d);
    p.vel.add(dir).limit(4.2);
    p.pos.add(p.vel);

    if (p.pos.x < 0) p.pos.x = width;
    if (p.pos.x > width) p.pos.x = 0;
    if (p.pos.y < 0) p.pos.y = height;
    if (p.pos.y > height) p.pos.y = 0;

    fill(p.hue, 80, 95, 85);
    circle(p.pos.x, p.pos.y, p.size);
  }
}
`,
  },
  {
    id: 'noise-waves',
    title: 'Perlin Noise Waves',
    description: 'Layered Perlin noise ribbons with HSB color interpolation.',
    code: `let t = 0;

function setup() {
  createCanvas(600, 400);
  colorMode(HSB, 360, 100, 100, 100);
  noFill();
}

function draw() {
  background(225, 22, 10);
  const layers = 14;

  for (let i = 0; i < layers; i++) {
    const ratio = i / (layers - 1);
    stroke(lerp(165, 215, ratio), 75, 92, 70);
    strokeWeight(1.5);
    beginShape();
    for (let x = 0; x <= width; x += 12) {
      const n = noise(x * 0.005, i * 0.14, t);
      const y = map(n, 0, 1, 60, height - 60) + (i - layers / 2) * 8;
      vertex(x, y);
    }
    endShape();
  }

  t += 0.008;
}
`,
  },
  {
    id: 'webgl-prism',
    title: 'WEBGL 3D Geometry',
    description: 'Interactive 3D lighting and rotating torus knot in WEBGL mode.',
    code: `function setup() {
  createCanvas(600, 400, WEBGL);
}

function draw() {
  background(17, 19, 24);
  orbitControl();

  ambientLight(60);
  directionalLight(16, 185, 129, 0.5, 0.8, -1);
  pointLight(120, 200, 255, -200, -150, 200);

  push();
  rotateX(frameCount * 0.01);
  rotateY(frameCount * 0.015);
  specularMaterial(220);
  shininess(40);
  noStroke();
  torus(85, 26, 48, 24);
  pop();

  push();
  rotateY(-frameCount * 0.02);
  stroke(45, 212, 191, 140);
  noFill();
  box(220);
  pop();
}
`,
  },
];

export function createSketchFile(
  name = 'sketch0.js',
  content = DEFAULT_SKETCH_CODE,
  isMain = false,
): SketchFile {
  const normalized = normalizeVirtualPath(name) || 'sketch0.js';
  return {
    id: createId('file'),
    name: normalized,
    content,
    language: detectFileLanguage(normalized),
    isMain,
    updatedAt: Date.now(),
  };
}

export function getNextSketchFileName(files: SketchFile[], folder = ''): string {
  const prefix = folder ? `${normalizeVirtualPath(folder)}/` : '';
  const usedNames = new Set(files.map((f) => normalizeVirtualPath(f.name).toLowerCase()));
  let index = 1;
  while (usedNames.has(`${prefix}sketch${index}.js`.toLowerCase())) {
    index++;
  }
  return `${prefix}sketch${index}.js`;
}

export function createProjectFromTemplate(
  name = 'Untitled Sketch',
  code = DEFAULT_SKETCH_CODE,
): Project {
  const now = Date.now();
  const sketchFile = createSketchFile('sketch0.js', code, true);
  const htmlFile = createSketchFile('index.html', buildDefaultIndexHtml('sketch0.js'), false);
  const cssFile = createSketchFile('style.css', DEFAULT_STYLE_CSS, false);

  return {
    id: createId('proj'),
    name,
    files: [htmlFile, cssFile, sketchFile],
    folders: [],
    openFileIds: [sketchFile.id],
    activeFileId: sketchFile.id,
    createdAt: now,
    updatedAt: now,
  };
}

/** Ensures existing projects loaded from storage have index.html, style.css, and openFileIds */
export function ensureProjectCoreFiles(project: Project): Project {
  const normalizedPaths = new Set(
    project.files.map((f) => normalizeVirtualPath(f.name).toLowerCase()),
  );
  const additions: SketchFile[] = [];

  if (!normalizedPaths.has('style.css')) {
    additions.push(createSketchFile('style.css', DEFAULT_STYLE_CSS, false));
  }
  if (!normalizedPaths.has('index.html')) {
    const firstJs =
      project.files.find((f) => f.isMain && f.name.endsWith('.js')) ??
      project.files.find((f) => f.name.endsWith('.js'));
    additions.push(
      createSketchFile(
        'index.html',
        buildDefaultIndexHtml(firstJs?.name ?? 'sketch0.js'),
        false,
      ),
    );
  }

  const allFiles = [...additions, ...project.files];
  const validIds = new Set(allFiles.map((f) => f.id));
  const defaultOpenId =
    allFiles.find((f) => f.id === project.activeFileId)?.id ??
    allFiles.find((f) => f.name.toLowerCase() === 'sketch0.js')?.id ??
    allFiles[0]?.id;

  const normalizedOpenIds =
    project.openFileIds !== undefined
      ? project.openFileIds.filter((id) => validIds.has(id))
      : defaultOpenId
        ? [defaultOpenId]
        : [];

  if (
    additions.length === 0 &&
    project.folders !== undefined &&
    project.openFileIds !== undefined
  ) {
    return project;
  }

  return {
    ...project,
    folders: project.folders ?? [],
    openFileIds: normalizedOpenIds,
    activeFileId: validIds.has(project.activeFileId)
      ? project.activeFileId
      : (defaultOpenId ?? ''),
    files: allFiles,
  };
}
