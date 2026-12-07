import fs from 'node:fs';
import path from 'node:path';
import {
  acceptCompletion,
  CompletionContext,
  completionStatus,
  startCompletion,
} from '@codemirror/autocomplete';
import { javascript } from '@codemirror/lang-javascript';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  completeP5FromContext,
  p5AutocompleteExtension,
} from '../src/editor/autocomplete/p5Autocomplete';
import {
  findActiveCallAtCursor,
  handleCtrlSpaceShortcut,
  p5SignatureHelpExtension,
} from '../src/editor/autocomplete/p5SignatureTooltip';
import { setP5ApiDatabaseForTests } from '../src/p5/api-metadata/p5ApiData';
import type { P5ApiDatabase } from '../src/p5/types/apiMetadata';

const dbPath = path.resolve(
  import.meta.dirname,
  '../src/p5/api-metadata/p5-api.generated.json',
);
const db = JSON.parse(fs.readFileSync(dbPath, 'utf8')) as P5ApiDatabase;

function createState(doc: string, cursorPos = doc.length): { state: EditorState; pos: number } {
  const state = EditorState.create({
    doc,
    selection: { anchor: cursorPos },
  });
  return { state, pos: cursorPos };
}

describe('p5.js autocomplete and signature help', () => {
  beforeAll(() => {
    setP5ApiDatabaseForTests(db);
  });

  it('completes global functions, constants, and variables', async () => {
    const { state, pos } = createState('function setup() {\n  createCan');
    const result = await completeP5FromContext(new CompletionContext(state, pos, false), db);
    expect(result).not.toBeNull();
    const createCanvasOpt = result!.options.find((o) => o.label === 'createCanvas');
    expect(createCanvasOpt).toBeDefined();
    expect(createCanvasOpt?.type).toBe('function');
    expect(createCanvasOpt?.detail).toContain('width');

    const constCtx = createState('const m = WEBG');
    const constResult = await completeP5FromContext(
      new CompletionContext(constCtx.state, constCtx.pos, false),
      db,
    );
    const webglOpt = constResult?.options.find((o) => o.label === 'WEBGL');
    expect(webglOpt).toBeDefined();
    expect(webglOpt?.type).toBe('constant');

    const varCtx = createState('let x = mous');
    const varResult = await completeP5FromContext(
      new CompletionContext(varCtx.state, varCtx.pos, false),
      db,
    );
    expect(varResult?.options.some((o) => o.label === 'mouseX')).toBe(true);
    expect(varResult?.options.some((o) => o.label === 'mouseIsPressed')).toBe(true);
  });

  it('infers p5.Vector, p5.Color, p5.Graphics, p5.Image, and p5.Element methods', async () => {
    const vecDoc = 'let v = createVector(10, 20);\nv.';
    const vecRes = await completeP5FromContext(
      new CompletionContext(createState(vecDoc).state, vecDoc.length, false),
      db,
    );
    const vecLabels = new Set(vecRes?.options.map((o) => o.label));
    expect(vecLabels.has('add')).toBe(true);
    expect(vecLabels.has('normalize')).toBe(true);
    expect(vecLabels.has('heading')).toBe(true);
    expect(vecLabels.has('lerp')).toBe(true);

    const gfxDoc = 'let pg = createGraphics(200, 200);\npg.';
    const gfxRes = await completeP5FromContext(
      new CompletionContext(createState(gfxDoc).state, gfxDoc.length, false),
      db,
    );
    const gfxLabels = new Set(gfxRes?.options.map((o) => o.label));
    expect(gfxLabels.has('background')).toBe(true);
    expect(gfxLabels.has('rect')).toBe(true);
    expect(gfxLabels.has('createFramebuffer')).toBe(true);

    const colorDoc = 'const c = color(255, 0, 128);\nc.';
    const colorRes = await completeP5FromContext(
      new CompletionContext(createState(colorDoc).state, colorDoc.length, false),
      db,
    );
    expect(colorRes?.options.some((o) => o.label === 'setRed')).toBe(true);

    const imgDoc = "let img = await loadImage('test.png');\nimg.";
    const imgRes = await completeP5FromContext(
      new CompletionContext(createState(imgDoc).state, imgDoc.length, false),
      db,
    );
    expect(imgRes?.options.some((o) => o.label === 'resize')).toBe(true);
    expect(imgRes?.options.some((o) => o.label === 'loadPixels')).toBe(true);

    const elemDoc = "let btn = createButton('Click');\nbtn.";
    const elemRes = await completeP5FromContext(
      new CompletionContext(createState(elemDoc).state, elemDoc.length, false),
      db,
    );
    expect(elemRes?.options.some((o) => o.label === 'mousePressed')).toBe(true);
  });

  it('supports p5 static methods and instance mode', async () => {
    const staticDoc = 'let v = p5.Vector.';
    const staticRes = await completeP5FromContext(
      new CompletionContext(createState(staticDoc).state, staticDoc.length, false),
      db,
    );
    expect(staticRes?.options.some((o) => o.label === 'fromAngle')).toBe(true);
    expect(staticRes?.options.some((o) => o.label === 'random2D')).toBe(true);

    const instDoc = 'new p5((p) => {\n  p.setup = () => {\n    p.';
    const instRes = await completeP5FromContext(
      new CompletionContext(createState(instDoc).state, instDoc.length, false),
      db,
    );
    expect(instRes?.options.some((o) => o.label === 'createCanvas')).toBe(true);
    expect(instRes?.options.some((o) => o.label === 'background')).toBe(true);
  });

  it('inserts parentheses and positions cursor inside for parameterized functions', async () => {
    const doc = 'createCan';
    const view = new EditorView({
      state: EditorState.create({ doc, selection: { anchor: doc.length } }),
    });
    const res = await completeP5FromContext(
      new CompletionContext(view.state, doc.length, false),
      db,
    );
    const opt = res!.options.find((o) => o.label === 'createCanvas')!;
    expect(typeof opt.apply).toBe('function');
    if (typeof opt.apply === 'function') {
      opt.apply(view, opt, res!.from, doc.length);
    }
    expect(view.state.doc.toString()).toBe('createCanvas()');
    // Cursor positioned inside the parentheses: after 'createCanvas('
    expect(view.state.selection.main.head).toBe('createCanvas('.length);
    view.destroy();
  });

  it('resolves active call context and parameter index for signature hints', () => {
    const code1 = 'createCanvas(600, ';
    const call1 = findActiveCallAtCursor(code1, code1.length);
    expect(call1).toEqual({
      callStartPos: 'createCanvas'.length,
      fnName: 'createCanvas',
      argIndex: 1,
    });

    const code2 = 'v.lerp(target, 0.25';
    const call2 = findActiveCallAtCursor(code2, code2.length);
    expect(call2).toEqual({
      callStartPos: 'v.lerp'.length,
      receiverExpr: 'v',
      fnName: 'lerp',
      argIndex: 1,
    });
  });

  it('suggests JavaScript keywords, Math/console built-ins, and local file variables alongside p5 API', async () => {
    const mathDoc = 'const r = Math.';
    const mathRes = await completeP5FromContext(
      new CompletionContext(createState(mathDoc).state, mathDoc.length, false),
      db,
    );
    expect(mathRes?.options.some((o) => o.label === 'floor')).toBe(true);
    expect(mathRes?.options.some((o) => o.label === 'cos')).toBe(true);

    const consoleDoc = 'console.';
    const consoleRes = await completeP5FromContext(
      new CompletionContext(createState(consoleDoc).state, consoleDoc.length, false),
      db,
    );
    expect(consoleRes?.options.some((o) => o.label === 'log')).toBe(true);

    const localDoc = 'let myParticles = [];\nfunction draw() {\n  myPart';
    const localState = EditorState.create({
      doc: localDoc,
      selection: { anchor: localDoc.length },
      extensions: [javascript()],
    });
    const localRes = await completeP5FromContext(
      new CompletionContext(localState, localDoc.length, false),
      db,
    );
    expect(localRes?.options.some((o) => o.label === 'myParticles')).toBe(true);
    expect(localRes?.options.some((o) => o.label === 'const')).toBe(true);
  });

  it('accepts completion when Tab is invoked via acceptCompletion', async () => {
    const doc = 'createCanv';
    const view = new EditorView({
      parent: document.body,
      state: EditorState.create({
        doc,
        selection: { anchor: doc.length },
        extensions: [
          p5AutocompleteExtension(true),
          keymap.of([{ key: 'Tab', run: acceptCompletion }]),
        ],
      }),
    });
    view.focus();
    startCompletion(view);
    for (let i = 0; i < 20; i++) {
      if (completionStatus(view.state) === 'active') break;
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(completionStatus(view.state)).toBe('active');
    const accepted = acceptCompletion(view);
    expect(accepted).toBe(true);
    expect(view.state.doc.toString()).toBe('createCanvas()');
    view.destroy();
  });

  it('toggles function signature docs on Ctrl+Space inside parens and hides when toggled again', () => {
    const doc = 'createCanvas(600, )';
    const pos = 'createCanvas(600, '.length;
    const view = new EditorView({
      parent: document.body,
      state: EditorState.create({
        doc,
        selection: { anchor: pos },
        extensions: [p5SignatureHelpExtension(true)],
      }),
    });

    // Not shown automatically when cursor merely sits inside parens
    expect(document.body.querySelector('.cm-tooltip')).toBeNull();

    // Ctrl+Space inside parens toggles docs on
    const handled = handleCtrlSpaceShortcut(view);
    expect(handled).toBe(true);
    expect(document.body.textContent).toContain('height');

    // Ctrl+Space again toggles docs off
    handleCtrlSpaceShortcut(view);
    expect(document.body.textContent).not.toContain('height?: number');

    view.destroy();
  });
});
