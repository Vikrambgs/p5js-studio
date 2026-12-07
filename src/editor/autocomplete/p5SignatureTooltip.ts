import { completionStatus, startCompletion } from '@codemirror/autocomplete';
import {
  type Extension,
  StateEffect,
  StateField,
} from '@codemirror/state';
import {
  EditorView,
  showTooltip,
  type Tooltip,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view';
import {
  getCachedP5ApiDatabase,
  getClassMembers,
  inferReceiverType,
  lookupGlobalEntry,
} from '../../p5/api-metadata/p5ApiData';
import type { P5ApiDatabase, P5ApiEntry } from '../../p5/types/apiMetadata';

const AUTO_HIDE_MS = 4000;

export const toggleSignatureHintEffect = StateEffect.define<boolean | 'toggle'>();
export const hideSignatureHintEffect = StateEffect.define<void>();

interface ActiveCallContext {
  callStartPos: number;
  fnName: string;
  receiverExpr?: string;
  argIndex: number;
}

export function findActiveCallAtCursor(
  docText: string,
  cursorPos: number,
): ActiveCallContext | null {
  const slice = docText.slice(0, cursorPos);
  let depth = 0;
  let commaCount = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;

  for (let i = slice.length - 1; i >= 0; i--) {
    const ch = slice[i];
    const prev = i > 0 ? slice[i - 1] : '';

    if (prev === '\\') continue;
    if (!inDouble && !inTemplate && ch === "'") {
      inSingle = !inSingle;
      continue;
    }
    if (!inSingle && !inTemplate && ch === '"') {
      inDouble = !inDouble;
      continue;
    }
    if (!inSingle && !inDouble && ch === '`') {
      inTemplate = !inTemplate;
      continue;
    }
    if (inSingle || inDouble || inTemplate) continue;

    if (ch === ')') {
      depth++;
    } else if (ch === '(') {
      if (depth === 0) {
        const beforeParen = slice.slice(0, i);
        const memberMatch = beforeParen.match(
          /([A-Za-z_$][\w$.]*(?:\([^()]*\))?)\s*\.\s*([A-Za-z_$][\w$]*)\s*$/,
        );
        if (memberMatch) {
          return {
            callStartPos: i,
            receiverExpr: memberMatch[1],
            fnName: memberMatch[2],
            argIndex: commaCount,
          };
        }

        const globalMatch = beforeParen.match(/([A-Za-z_$][\w$]*)\s*$/);
        if (!globalMatch) return null;
        const fnName = globalMatch[1];
        if (
          /^(if|for|while|switch|catch|function|return|typeof)$/.test(fnName) ||
          new RegExp(`function\\s+${fnName}\\s*$`).test(beforeParen)
        ) {
          return null;
        }
        return {
          callStartPos: i,
          fnName,
          argIndex: commaCount,
        };
      }
      depth--;
    } else if (ch === ',' && depth === 0) {
      commaCount++;
    } else if ((ch === ';' || ch === '{' || ch === '}') && depth === 0) {
      return null;
    }
  }
  return null;
}

function resolveCallEntry(
  ctx: ActiveCallContext,
  codeBefore: string,
  db: P5ApiDatabase,
): P5ApiEntry | undefined {
  if (ctx.receiverExpr) {
    const inferred = inferReceiverType(codeBefore, ctx.receiverExpr, db);
    if (inferred?.kind === 'p5-instance') {
      return lookupGlobalEntry(ctx.fnName, db);
    }
    if (inferred?.kind === 'static' && inferred.className) {
      return db.classes[inferred.className]?.staticMethods.find(
        (m) => m.name === ctx.fnName,
      );
    }
    if (inferred?.kind === 'instance' && inferred.className) {
      return getClassMembers(db, inferred.className).find(
        (m) => m.name === ctx.fnName,
      );
    }
    return undefined;
  }
  return lookupGlobalEntry(ctx.fnName, db);
}

const signatureHintVisibleField = StateField.define<{
  visible: boolean;
  generation: number;
}>({
  create() {
    return { visible: false, generation: 0 };
  },
  update(state, tr) {
    let next = state;

    for (const effect of tr.effects) {
      if (effect.is(hideSignatureHintEffect)) {
        next = { visible: false, generation: state.generation + 1 };
      } else if (effect.is(toggleSignatureHintEffect)) {
        const wantVisible =
          effect.value === 'toggle' ? !state.visible : effect.value;
        next = { visible: wantVisible, generation: state.generation + 1 };
      }
    }

    // Briefly show hint when typing '(' or ',' inside a call
    if (tr.docChanged && tr.isUserEvent('input.type')) {
      let typedTrigger = false;
      tr.changes.iterChanges((_fromA, _toA, _fromB, _toB, inserted) => {
        const text = inserted.toString();
        if (text.includes('(') || text.includes(',')) {
          typedTrigger = true;
        }
      });
      if (typedTrigger) {
        next = { visible: true, generation: next.generation + 1 };
      }
    }

    if (next.visible) {
      const sel = tr.state.selection.main;
      if (!sel.empty) {
        return { visible: false, generation: next.generation };
      }
      const docText = tr.state.doc.sliceString(0, sel.head);
      if (!findActiveCallAtCursor(docText, sel.head)) {
        return { visible: false, generation: next.generation };
      }
    }

    return next;
  },
});

function buildSignatureTooltip(
  state: EditorView['state'],
): readonly Tooltip[] {
  const hintState = state.field(signatureHintVisibleField, false);
  if (!hintState?.visible) return [];

  const db = getCachedP5ApiDatabase();
  if (!db) return [];

  const sel = state.selection.main;
  if (!sel.empty) return [];

  const docText = state.doc.sliceString(0, sel.head);
  const callCtx = findActiveCallAtCursor(docText, sel.head);
  if (!callCtx) return [];

  const entry = resolveCallEntry(callCtx, docText, db);
  if (!entry || !entry.signatures || entry.signatures.length === 0) {
    return [];
  }

  const sig =
    entry.signatures.find((s) => callCtx.argIndex < s.params.length) ??
    entry.signatures[0];

  if (sig.params.length === 0) return [];

  return [
    {
      pos: callCtx.callStartPos,
      above: true,
      strictSide: false,
      create: () => {
        const dom = document.createElement('div');
        dom.className =
          'px-2.5 py-1.5 rounded-[3px] border border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-lg max-w-md text-[11px] space-y-1';

        const sigLine = document.createElement('div');
        sigLine.className =
          'font-mono text-[11px] leading-snug flex flex-wrap items-center gap-0.5';

        const fnSpan = document.createElement('span');
        fnSpan.className = 'text-[var(--text-secondary)]';
        fnSpan.textContent = `${entry.name}(`;
        sigLine.appendChild(fnSpan);

        sig.params.forEach((param, idx) => {
          if (idx > 0) {
            const comma = document.createElement('span');
            comma.className = 'text-[var(--text-muted)] mr-1';
            comma.textContent = ',';
            sigLine.appendChild(comma);
          }
          const isActive =
            idx === Math.min(callCtx.argIndex, sig.params.length - 1);
          const pSpan = document.createElement('span');
          pSpan.className = isActive
            ? 'font-semibold text-[var(--accent-focus)] underline underline-offset-2'
            : 'text-[var(--text-secondary)]';
          pSpan.textContent = `${param.rest ? '...' : ''}${param.name}${param.optional ? '?' : ''}: ${param.type}`;
          sigLine.appendChild(pSpan);
        });

        const closeSpan = document.createElement('span');
        closeSpan.className = 'text-[var(--text-secondary)]';
        closeSpan.textContent = `): ${sig.returnType}`;
        sigLine.appendChild(closeSpan);
        dom.appendChild(sigLine);

        const activeParam =
          sig.params[Math.min(callCtx.argIndex, sig.params.length - 1)];
        if (activeParam?.description) {
          const hint = document.createElement('div');
          hint.className =
            'text-[10px] text-[var(--text-secondary)] leading-snug';
          hint.textContent = `${activeParam.name}: ${activeParam.description}`;
          dom.appendChild(hint);
        }

        return { dom };
      },
    },
  ];
}

const signatureTooltipField = StateField.define<readonly Tooltip[]>({
  create(state) {
    return buildSignatureTooltip(state);
  },
  update(tooltips, tr) {
    if (
      !tr.docChanged &&
      !tr.selection &&
      !tr.effects.some(
        (e) =>
          e.is(toggleSignatureHintEffect) || e.is(hideSignatureHintEffect),
      )
    ) {
      return tooltips;
    }
    return buildSignatureTooltip(tr.state);
  },
  provide: (f) => showTooltip.computeN([f], (state) => state.field(f)),
});

const signatureAutoHidePlugin = ViewPlugin.fromClass(
  class {
    private timer: ReturnType<typeof setTimeout> | null = null;
    private lastGeneration = 0;

    constructor(private view: EditorView) {
      this.syncTimer();
    }

    update(update: ViewUpdate) {
      const hint = update.state.field(signatureHintVisibleField, false);
      if (hint && hint.generation !== this.lastGeneration) {
        this.syncTimer();
      }
    }

    private syncTimer() {
      if (this.timer !== null) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      const hint = this.view.state.field(signatureHintVisibleField, false);
      if (!hint) return;
      this.lastGeneration = hint.generation;
      if (hint.visible) {
        this.timer = setTimeout(() => {
          this.timer = null;
          this.view.dispatch({ effects: hideSignatureHintEffect.of(undefined) });
        }, AUTO_HIDE_MS);
      }
    }

    destroy() {
      if (this.timer !== null) {
        clearTimeout(this.timer);
        this.timer = null;
      }
    }
  },
);

/**
 * Ctrl+Space handler:
 * - Inside a function call when not typing an identifier (e.g. `circle(|)` or `circle(100, |)`),
 *   toggles the function/parameter docs tooltip (which also auto-hides after 4s).
 * - Otherwise opens CodeMirror autocomplete.
 */
export function handleCtrlSpaceShortcut(view: EditorView): boolean {
  const pos = view.state.selection.main.head;
  const docBefore = view.state.doc.sliceString(0, pos);
  const callCtx = findActiveCallAtCursor(docBefore, pos);

  const line = view.state.doc.lineAt(pos);
  const linePrefix = line.text.slice(0, pos - line.from);
  const typingWord = /[A-Za-z_$][\w$]*$/.test(linePrefix);

  if (callCtx && !typingWord && completionStatus(view.state) !== 'active') {
    view.dispatch({ effects: toggleSignatureHintEffect.of('toggle') });
    return true;
  }

  return startCompletion(view);
}

export function dismissSignatureHint(view: EditorView): boolean {
  const hint = view.state.field(signatureHintVisibleField, false);
  if (!hint?.visible) return false;
  view.dispatch({ effects: hideSignatureHintEffect.of(undefined) });
  return true;
}

export function p5SignatureHelpExtension(enabled: boolean): Extension {
  if (!enabled) return [];
  return [
    signatureHintVisibleField,
    signatureTooltipField,
    signatureAutoHidePlugin,
  ];
}
