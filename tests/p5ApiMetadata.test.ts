import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getClassMembers } from '../src/p5/api-metadata/p5ApiData';
import type { P5ApiDatabase } from '../src/p5/types/apiMetadata';

const dbPath = path.resolve(
  import.meta.dirname,
  '../src/p5/api-metadata/p5-api.generated.json',
);
const pkgPath = path.resolve(
  import.meta.dirname,
  '../node_modules/p5/package.json',
);

const db = JSON.parse(fs.readFileSync(dbPath, 'utf8')) as P5ApiDatabase;
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version: string };

describe('p5.js generated API metadata', () => {
  it('matches the installed p5.js version', () => {
    expect(db.version).toBe(pkg.version);
    expect(db.globals.length).toBeGreaterThan(600);
    expect(Object.keys(db.classes).length).toBeGreaterThanOrEqual(20);
  });

  it('includes all core global drawing, math, color, transform, text, and image functions', () => {
    const requiredGlobals = [
      'createCanvas', 'background', 'fill', 'stroke', 'noStroke', 'noFill',
      'rect', 'ellipse', 'circle', 'line', 'point', 'triangle', 'quad', 'arc',
      'beginShape', 'vertex', 'endShape', 'translate', 'rotate', 'scale',
      'push', 'pop', 'createVector', 'random', 'noise', 'map', 'constrain',
      'lerp', 'dist', 'angleMode', 'colorMode', 'text', 'textSize', 'textAlign',
      'image', 'loadImage', 'createGraphics', 'setup', 'draw',
    ];

    const names = new Set(db.globals.map((g) => g.name));
    for (const fn of requiredGlobals) {
      expect(names.has(fn), `Missing global function: ${fn}`).toBe(true);
    }

    const createCanvasEntry = db.globals.find((g) => g.name === 'createCanvas');
    expect(createCanvasEntry?.signatures?.length).toBeGreaterThan(0);
    expect(createCanvasEntry?.description).toContain('Creates a canvas element');
    expect(createCanvasEntry?.description.startsWith('/**')).toBe(false);
  });

  it('includes all documented constants', () => {
    const requiredConstants = [
      'PI', 'TWO_PI', 'HALF_PI', 'QUARTER_PI', 'TAU',
      'CENTER', 'CORNER', 'RADIUS', 'RGB', 'HSB', 'HSL', 'WEBGL',
      'CLOSE', 'OPEN', 'LEFT', 'RIGHT', 'TOP', 'BOTTOM', 'ARROW', 'HAND', 'CROSS',
    ];

    const constants = new Map(
      db.globals.filter((g) => g.kind === 'constant').map((g) => [g.name, g]),
    );
    for (const c of requiredConstants) {
      expect(constants.has(c), `Missing constant: ${c}`).toBe(true);
    }
  });

  it('includes all core system variables and properties', () => {
    const requiredVars = [
      'width', 'height', 'windowWidth', 'windowHeight',
      'mouseX', 'mouseY', 'pmouseX', 'pmouseY', 'mouseIsPressed', 'mouseButton',
      'key', 'keyCode', 'keyIsPressed', 'frameCount', 'frameRate', 'deltaTime',
      'pixels', 'drawingContext',
    ];

    const names = new Set(db.globals.map((g) => g.name));
    for (const v of requiredVars) {
      expect(names.has(v), `Missing system variable: ${v}`).toBe(true);
    }
  });

  it('includes p5.Vector, p5.Color, p5.Graphics, p5.Image, p5.Element, and p5.Shader methods', () => {
    const vecMembers = new Set(getClassMembers(db, 'p5.Vector').map((m) => m.name));
    for (const m of [
      'add', 'sub', 'mult', 'div', 'mag', 'normalize',
      'limit', 'rotate', 'heading', 'dot', 'cross', 'dist', 'lerp',
    ]) {
      expect(vecMembers.has(m), `Missing p5.Vector.${m}`).toBe(true);
    }

    const colorMembers = new Set(getClassMembers(db, 'p5.Color').map((m) => m.name));
    for (const m of ['toString', 'setRed', 'setGreen', 'setBlue', 'setAlpha']) {
      expect(colorMembers.has(m), `Missing p5.Color.${m}`).toBe(true);
    }

    const graphicsMembers = new Set(getClassMembers(db, 'p5.Graphics').map((m) => m.name));
    for (const m of ['reset', 'remove', 'createFramebuffer', 'background', 'fill', 'rect', 'circle']) {
      expect(graphicsMembers.has(m), `Missing p5.Graphics.${m}`).toBe(true);
    }

    const imageMembers = new Set(getClassMembers(db, 'p5.Image').map((m) => m.name));
    for (const m of ['resize', 'get', 'set', 'loadPixels', 'updatePixels', 'filter']) {
      expect(imageMembers.has(m), `Missing p5.Image.${m}`).toBe(true);
    }

    const elementMembers = new Set(getClassMembers(db, 'p5.Element').map((m) => m.name));
    for (const m of ['position', 'style', 'mousePressed', 'hide', 'show']) {
      expect(elementMembers.has(m), `Missing p5.Element.${m}`).toBe(true);
    }

    expect(db.classes['p5.Shader']?.methods.length).toBeGreaterThan(0);
  });
});
