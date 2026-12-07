import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';
import { localCompletionSource } from '@codemirror/lang-javascript';
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import {
  formatShortParamList,
  formatSignature,
  getCachedP5ApiDatabase,
  getClassMembers,
  getInstanceModeMembers,
  inferReceiverType,
  loadP5ApiDatabase,
} from '../../p5/api-metadata/p5ApiData';
import type { P5ApiDatabase, P5ApiEntry } from '../../p5/types/apiMetadata';
import {
  JS_GLOBAL_COMPLETIONS,
  JS_KEYWORD_COMPLETIONS,
  JS_MEMBER_COMPLETIONS,
} from './jsBuiltins';

function mapEntryKindToCmType(entry: P5ApiEntry): string {
  switch (entry.kind) {
    case 'function':
    case 'lifecycle':
      return 'function';
    case 'method':
      return 'method';
    case 'constant':
      return 'constant';
    case 'variable':
    case 'property':
      return 'variable';
    case 'class':
      return 'class';
    default:
      return 'text';
  }
}

function createVscodeCompletionIcon(type: string | undefined): HTMLElement {
  const wrap = document.createElement('span');
  wrap.className = 'cm-vscode-icon';
  wrap.setAttribute('aria-hidden', 'true');

  let color = '#75beff';
  let svgPath = '';

  switch (type) {
    case 'function':
    case 'method':
      color = '#b180d7';
      svgPath =
        '<path d="M8.5 2L14 5v6l-5.5 3L3 11V5l5.5-3zm0 1.4L4.2 5.7v4.6l4.3 2.3 4.3-2.3V5.7L8.5 3.4zm0 2.1l2.8 1.5v3L8.5 11.5 5.7 10V7l2.8-1.5z"/>';
      break;
    case 'constant':
      color = '#4fc1ff';
      svgPath =
        '<path d="M3 4h10v8H3V4zm1.5 1.5v5h7v-5h-7zM6 7h4v2H6V7z"/>';
      break;
    case 'class':
      color = '#ee9d28';
      svgPath =
        '<path d="M4 3h4v3H4V3zm5 0h3v3H9V3zM4 8h3v3H4V8zm5 0h4v3H9V8zM6 6v2M11 6v2"/>';
      break;
    case 'keyword':
      color = '#c586c0';
      svgPath =
        '<path d="M3 4h10v1.5H3V4zm0 3.25h7v1.5H3v-1.5zm0 3.25h10V12H3v-1.5z"/>';
      break;
    case 'namespace':
      color = '#4ec9b0';
      svgPath =
        '<path d="M3 3h4.5v4.5H3V3zm5.5 0H13v4.5H8.5V3zM3 8.5h4.5V13H3V8.5zm5.5 0H13V13H8.5V8.5z"/>';
      break;
    case 'variable':
    case 'property':
    default:
      color = '#75beff';
      svgPath =
        '<path d="M3 5l5-2.5L13 5v6l-5 2.5L3 11V5zm5-1.1L4.4 5.7 8 7.5l3.6-1.8L8 3.9z"/>';
      break;
  }

  wrap.style.color = color;
  wrap.innerHTML = `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">${svgPath}</svg>`;
  return wrap;
}

function buildInfoElement(entry: P5ApiEntry): HTMLElement {
  const root = document.createElement('div');
  root.className = 'p5-completion-info space-y-1.5 font-sans';

  const header = document.createElement('div');
  header.className = 'flex items-center justify-between gap-2';

  const title = document.createElement('span');
  title.className = 'font-mono font-semibold text-[11px] text-[var(--accent-focus)]';
  title.textContent = entry.ownerClass
    ? `${entry.ownerClass}.${entry.name}`
    : entry.name;

  const badge = document.createElement('span');
  badge.className =
    'text-[9px] px-1.5 py-0.5 rounded-[2px] bg-black/25 text-[var(--text-secondary)] border border-[var(--border-subtle)] uppercase tracking-wide';
  badge.textContent = entry.category || entry.kind;

  header.appendChild(title);
  header.appendChild(badge);
  root.appendChild(header);

  if (entry.signatures && entry.signatures.length > 0) {
    const sigBox = document.createElement('div');
    sigBox.className =
      'font-mono text-[11px] bg-black/25 px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-primary)] whitespace-pre-wrap break-words';
    sigBox.textContent = entry.signatures
      .slice(0, 3)
      .map((sig) => formatSignature(entry.name, sig))
      .join('\n');
    root.appendChild(sigBox);

    const firstWithParams = entry.signatures.find((s) => s.params.length > 0);
    if (firstWithParams) {
      const paramsList = document.createElement('div');
      paramsList.className = 'space-y-0.5 pt-0.5';
      for (const p of firstWithParams.params.slice(0, 6)) {
        const row = document.createElement('div');
        row.className = 'text-[11px] leading-snug text-[var(--text-secondary)]';
        const nameSpan = document.createElement('span');
        nameSpan.className = 'font-mono text-[var(--text-primary)]';
        nameSpan.textContent = `${p.name}${p.optional ? '?' : ''}`;
        const typeSpan = document.createElement('span');
        typeSpan.className = 'font-mono text-[10px] text-[var(--text-muted)] ml-1';
        typeSpan.textContent = `: ${p.type}`;
        row.appendChild(nameSpan);
        row.appendChild(typeSpan);
        if (p.description) {
          const descSpan = document.createElement('span');
          descSpan.textContent = ` — ${p.description}`;
          row.appendChild(descSpan);
        }
        paramsList.appendChild(row);
      }
      root.appendChild(paramsList);
    }
  } else if (entry.valueType) {
    const typeBox = document.createElement('div');
    typeBox.className = 'font-mono text-[11px] text-[var(--text-secondary)]';
    typeBox.textContent = `type: ${entry.valueType}`;
    root.appendChild(typeBox);
  }

  if (entry.description) {
    const desc = document.createElement('p');
    desc.className = 'text-[11px] leading-relaxed text-[var(--text-secondary)] whitespace-pre-line';
    desc.textContent = entry.description.slice(0, 360);
    root.appendChild(desc);
  }

  return root;
}

function applyEntryCompletion(
  entry: P5ApiEntry,
  view: EditorView,
  completion: Completion,
  from: number,
  to: number,
): void {
  const isCallable =
    entry.kind === 'function' ||
    entry.kind === 'method' ||
    entry.kind === 'lifecycle';

  if (!isCallable) {
    view.dispatch({
      changes: { from, to, insert: entry.name },
      selection: { anchor: from + entry.name.length },
      userEvent: 'input.complete',
    });
    return;
  }

  const nextChar = view.state.doc.sliceString(to, to + 1);
  if (nextChar === '(') {
    view.dispatch({
      changes: { from, to, insert: entry.name },
      selection: { anchor: from + entry.name.length + 1 },
      userEvent: 'input.complete',
    });
    return;
  }

  const hasAnyParams = Boolean(
    entry.signatures?.some((sig) => sig.params.length > 0),
  );
  const insertText = `${entry.name}()`;
  const cursorPos = hasAnyParams
    ? from + entry.name.length + 1
    : from + insertText.length;

  view.dispatch({
    changes: { from, to, insert: insertText },
    selection: { anchor: cursorPos },
    userEvent: 'input.complete',
  });
  void completion;
}

function toCompletion(entry: P5ApiEntry, boost = 0): Completion {
  const firstSig = entry.signatures?.[0];
  const detail = firstSig
    ? formatShortParamList(firstSig)
    : entry.valueType
      ? `: ${entry.valueType}`
      : entry.kind;

  return {
    label: entry.name,
    type: mapEntryKindToCmType(entry),
    detail,
    boost,
    info: () => buildInfoElement(entry),
    apply: (view, completion, from, to) =>
      applyEntryCompletion(entry, view, completion, from, to),
  };
}

let cachedGlobalCompletions: { version: string; options: Completion[] } | null = null;

function buildGlobalCompletions(
  db: P5ApiDatabase,
  localOptions: readonly Completion[] = [],
): Completion[] {
  if (!cachedGlobalCompletions || cachedGlobalCompletions.version !== db.version) {
    const p5Options: Completion[] = db.globals.map((entry) => {
      const boost =
        entry.kind === 'function'
          ? 5
          : entry.kind === 'constant'
            ? 3
            : entry.kind === 'variable'
              ? 4
              : 2;
      return toCompletion(entry, boost);
    });

    p5Options.push({
      label: 'p5',
      type: 'namespace',
      detail: 'namespace',
      boost: 6,
      info: 'p5.js core namespace (e.g., p5.Vector, new p5(sketch)).',
    });

    const seen = new Set(p5Options.map((o) => o.label));
    for (const jsOpt of [...JS_GLOBAL_COMPLETIONS, ...JS_KEYWORD_COMPLETIONS]) {
      if (!seen.has(jsOpt.label)) {
        seen.add(jsOpt.label);
        p5Options.push(jsOpt);
      }
    }

    cachedGlobalCompletions = { version: db.version, options: p5Options };
  }

  if (localOptions.length === 0) {
    return cachedGlobalCompletions.options;
  }

  const seenLabels = new Set(cachedGlobalCompletions.options.map((o) => o.label));
  const merged = [...cachedGlobalCompletions.options];
  for (const loc of localOptions) {
    if (!seenLabels.has(loc.label)) {
      seenLabels.add(loc.label);
      merged.push({ ...loc, boost: 8 });
    }
  }
  return merged;
}

export async function completeP5FromContext(
  context: CompletionContext,
  dbOverride?: P5ApiDatabase,
): Promise<CompletionResult | null> {
  const db = dbOverride ?? getCachedP5ApiDatabase() ?? (await loadP5ApiDatabase());

  const line = context.state.doc.lineAt(context.pos);
  const textBeforeOnLine = line.text.slice(0, context.pos - line.from);

  if (/^\s*\/\//.test(textBeforeOnLine)) {
    return null;
  }

  // 1. Check member access: `receiver.prefix`
  const memberMatch = textBeforeOnLine.match(
    /([A-Za-z_$][\w$.]*(?:\([^()]*\))?)\s*\.\s*([A-Za-z_$][\w$]*)?$/,
  );

  if (memberMatch) {
    const receiverExpr = memberMatch[1];
    const partialMember = memberMatch[2] ?? '';
    const from = context.pos - partialMember.length;

    // JavaScript built-in namespaces: Math., console., JSON., Object., Array., Number., Promise.
    if (JS_MEMBER_COMPLETIONS[receiverExpr]) {
      return {
        from,
        options: JS_MEMBER_COMPLETIONS[receiverExpr],
        validFor: /^[A-Za-z_$][\w$]*$/,
      };
    }

    const codeBefore = context.state.doc.sliceString(0, context.pos);
    const inferred = inferReceiverType(codeBefore, receiverExpr, db);

    if (inferred) {
      if (inferred.kind === 'p5-instance') {
        const members = getInstanceModeMembers(db);
        return {
          from,
          options: members.map((m) => toCompletion(m, 10)),
          validFor: /^[A-Za-z_$][\w$]*$/,
        };
      }

      if (inferred.kind === 'static' && inferred.className === 'p5') {
        const classEntries: Completion[] = Object.values(db.classes).map((cls) => ({
          label: cls.shortName,
          type: 'class',
          detail: `class ${cls.name}`,
          boost: 20,
          info: () => {
            const div = document.createElement('div');
            div.className = 'text-[11px] space-y-1';
            div.innerHTML = `<div class="font-mono font-semibold text-[var(--accent-focus)]">${cls.name}</div><p class="text-[var(--text-secondary)]">${cls.description.slice(0, 260)}</p>`;
            return div;
          },
        }));
        return {
          from,
          options: classEntries,
          validFor: /^[A-Za-z_$][\w$]*$/,
        };
      }

      if (inferred.kind === 'static' && inferred.className) {
        const cls = db.classes[inferred.className];
        if (cls && cls.staticMethods.length > 0) {
          return {
            from,
            options: cls.staticMethods.map((m) => toCompletion(m, 15)),
            validFor: /^[A-Za-z_$][\w$]*$/,
          };
        }
      }

      if (inferred.kind === 'instance' && inferred.className) {
        const members = getClassMembers(db, inferred.className);
        if (members.length > 0) {
          return {
            from,
            options: members.map((m) => toCompletion(m, 15)),
            validFor: /^[A-Za-z_$][\w$]*$/,
          };
        }
      }
    }

    // Fall back to CodeMirror's JavaScript local property completion if available
    const jsLocal = localCompletionSource(context);
    if (jsLocal) return jsLocal;
    return null;
  }

  // 2. Global + JS + Local symbol completion
  const word = context.matchBefore(/[A-Za-z_$][\w$]*/);
  const jsLocalResult = localCompletionSource(context);
  const localOptions = jsLocalResult?.options ?? [];

  if (!word) {
    if (!context.explicit) return null;
    return {
      from: context.pos,
      options: buildGlobalCompletions(db, localOptions),
      validFor: /^[A-Za-z_$][\w$]*$/,
    };
  }

  if (word.from === word.to && !context.explicit) {
    return null;
  }

  return {
    from: word.from,
    options: buildGlobalCompletions(db, localOptions),
    validFor: /^[A-Za-z_$][\w$]*$/,
  };
}

export function p5AutocompleteExtension(enabled: boolean): Extension {
  if (!enabled) return [];

  void loadP5ApiDatabase();

  return autocompletion({
    override: [(ctx) => completeP5FromContext(ctx)],
    activateOnTyping: true,
    interactionDelay: 0,
    maxRenderedOptions: 40,
    icons: false,
    addToOptions: [
      {
        render: (completion) => createVscodeCompletionIcon(completion.type),
        position: 20,
      },
    ],
  });
}
