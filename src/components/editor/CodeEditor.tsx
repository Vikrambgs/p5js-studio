import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
} from '@codemirror/language';
import { highlightSelectionMatches, search } from '@codemirror/search';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import {
  crosshairCursor,
  drawSelection,
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  rectangularSelection,
} from '@codemirror/view';
import { p5AutocompleteExtension } from '../../editor/autocomplete/p5Autocomplete';
import { p5SignatureHelpExtension } from '../../editor/autocomplete/p5SignatureTooltip';
import { minimapExtension } from '../../editor/extensions/minimap';
import { createEditorKeymap } from '../../editor/shortcuts/editorShortcuts';
import {
  getEditorThemeExtension,
  getFontSizeExtension,
} from '../../editor/themes/editorThemes';
import { useRuntimeStore } from '../../stores/useRuntimeStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { FileLanguage } from '../../types/project';

export interface CodeEditorHandle {
  focus: () => void;
  setFormattedCode: (formatted: string) => void;
  getView: () => EditorView | null;
}

interface CodeEditorProps {
  fileId: string;
  language: FileLanguage;
  initialContent: string;
  onChange: (value: string) => void;
  onRun: () => void;
  onSave: () => void;
  onFormat: () => void;
  onOpenFind: () => void;
  onOpenReplace: () => void;
}

function getLanguageExtension(lang: FileLanguage): Extension {
  switch (lang) {
    case 'javascript':
      return javascript();
    case 'html':
      return html();
    case 'css':
      return css();
    case 'json':
      return json();
    case 'text':
    default:
      return [];
  }
}

function createCurvedFoldMarker(open: boolean): HTMLElement {
  const span = document.createElement('span');
  span.className = 'cm-fold-chevron';
  span.setAttribute('aria-label', open ? 'Collapse block' : 'Expand block');
  span.innerHTML = open
    ? '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 6.25L8 9.75L11.5 6.25"/></svg>'
    : '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6.25 4.5L9.75 8L6.25 11.5"/></svg>';
  return span;
}

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  function CodeEditor(
    {
      fileId,
      language,
      initialContent,
      onChange,
      onRun,
      onSave,
      onFormat,
      onOpenFind,
      onOpenReplace,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    const currentFileIdRef = useRef<string>(fileId);
    const onChangeRef = useRef(onChange);
    const handlersRef = useRef({
      onRun,
      onSave,
      onFormat,
      onOpenFind,
      onOpenReplace,
    });

    onChangeRef.current = onChange;
    handlersRef.current = {
      onRun,
      onSave,
      onFormat,
      onOpenFind,
      onOpenReplace,
    };

    const settings = useSettingsStore((s) => s.settings);
    const jumpTarget = useRuntimeStore((s) => s.jumpTarget);

    const compartmentsRef = useRef({
      language: new Compartment(),
      theme: new Compartment(),
      tabSize: new Compartment(),
      wordWrap: new Compartment(),
      lineNumbers: new Compartment(),
      codeFolding: new Compartment(),
      closeBrackets: new Compartment(),
      autocomplete: new Compartment(),
      minimap: new Compartment(),
      keymap: new Compartment(),
    });

    useImperativeHandle(ref, () => ({
      focus: () => {
        viewRef.current?.focus();
      },
      setFormattedCode: (formatted: string) => {
        const view = viewRef.current;
        if (!view) return;
        const current = view.state.doc.toString();
        if (current === formatted) return;
        view.dispatch({
          changes: { from: 0, to: current.length, insert: formatted },
        });
      },
      getView: () => viewRef.current,
    }));

    const buildExtensions = (lang: FileLanguage) => {
      const comps = compartmentsRef.current;
      const s = useSettingsStore.getState().settings;
      const isJs = lang === 'javascript';
      return [
        highlightSpecialChars(),
        history(),
        drawSelection(),
        dropCursor(),
        EditorState.allowMultipleSelections.of(true),
        indentOnInput(),
        bracketMatching(),
        rectangularSelection(),
        crosshairCursor(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        highlightSelectionMatches(),
        search(),
        comps.language.of(getLanguageExtension(lang)),
        comps.theme.of([
          getEditorThemeExtension(s.theme),
          getFontSizeExtension(s.fontSize),
        ]),
        comps.tabSize.of([
          EditorState.tabSize.of(s.tabSize),
          indentUnit.of(' '.repeat(s.tabSize)),
        ]),
        comps.wordWrap.of(s.wordWrap ? EditorView.lineWrapping : []),
        comps.lineNumbers.of(s.lineNumbers ? lineNumbers() : []),
        comps.codeFolding.of(
          s.codeFolding ? foldGutter({ markerDOM: createCurvedFoldMarker }) : [],
        ),
        comps.closeBrackets.of(s.autoCloseBrackets ? closeBrackets() : []),
        comps.autocomplete.of(
          isJs
            ? [
                p5AutocompleteExtension(s.autocomplete),
                p5SignatureHelpExtension(s.autocomplete),
              ]
            : [],
        ),
        comps.minimap.of(minimapExtension(s.minimap)),
        comps.keymap.of([
          createEditorKeymap({
            onRun: () => handlersRef.current.onRun(),
            onSave: () => handlersRef.current.onSave(),
            onFormat: () => handlersRef.current.onFormat(),
            onOpenFind: () => handlersRef.current.onOpenFind(),
            onOpenReplace: () => handlersRef.current.onOpenReplace(),
          }),
          keymap.of([
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...historyKeymap,
            ...foldKeymap,
          ]),
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ];
    };

    // Mount CodeMirror once
    useEffect(() => {
      const host = containerRef.current;
      if (!host) return;

      const state = EditorState.create({
        doc: initialContent,
        extensions: buildExtensions(language),
      });

      const view = new EditorView({
        state,
        parent: host,
      });
      viewRef.current = view;

      return () => {
        view.destroy();
        viewRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Switch document cleanly when fileId changes
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      if (currentFileIdRef.current === fileId) return;
      currentFileIdRef.current = fileId;

      const freshState = EditorState.create({
        doc: initialContent,
        extensions: buildExtensions(language),
      });
      view.setState(freshState);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fileId, initialContent, language]);

    // Reconfigure compartments dynamically when settings or language (e.g. rename .txt -> .js) change
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const comps = compartmentsRef.current;
      const isJs = language === 'javascript';

      view.dispatch({
        effects: [
          comps.language.reconfigure(getLanguageExtension(language)),
          comps.theme.reconfigure([
            getEditorThemeExtension(settings.theme),
            getFontSizeExtension(settings.fontSize),
          ]),
          comps.tabSize.reconfigure([
            EditorState.tabSize.of(settings.tabSize),
            indentUnit.of(' '.repeat(settings.tabSize)),
          ]),
          comps.wordWrap.reconfigure(
            settings.wordWrap ? EditorView.lineWrapping : [],
          ),
          comps.lineNumbers.reconfigure(
            settings.lineNumbers ? lineNumbers() : [],
          ),
          comps.codeFolding.reconfigure(
            settings.codeFolding
              ? foldGutter({ markerDOM: createCurvedFoldMarker })
              : [],
          ),
          comps.closeBrackets.reconfigure(
            settings.autoCloseBrackets ? closeBrackets() : [],
          ),
          comps.autocomplete.reconfigure(
            isJs
              ? [
                  p5AutocompleteExtension(settings.autocomplete),
                  p5SignatureHelpExtension(settings.autocomplete),
                ]
              : [],
          ),
          comps.minimap.reconfigure(minimapExtension(settings.minimap)),
        ],
      });
    }, [
      language,
      settings.theme,
      settings.fontSize,
      settings.tabSize,
      settings.wordWrap,
      settings.lineNumbers,
      settings.codeFolding,
      settings.autoCloseBrackets,
      settings.autocomplete,
      settings.minimap,
    ]);

    // Handle jump-to-line from Console/Error panel
    useEffect(() => {
      if (!jumpTarget || !viewRef.current) return;
      const view = viewRef.current;
      const lineCount = view.state.doc.lines;
      const targetLine = Math.min(Math.max(1, jumpTarget.line), lineCount);
      const lineInfo = view.state.doc.line(targetLine);
      const colOffset = Math.min(
        Math.max(0, (jumpTarget.column ?? 1) - 1),
        lineInfo.length,
      );
      const pos = lineInfo.from + colOffset;

      view.dispatch({
        selection: { anchor: pos },
        effects: EditorView.scrollIntoView(pos, { y: 'center' }),
      });
      view.focus();
    }, [jumpTarget]);

    return (
      <div
        ref={containerRef}
        className="flex-1 min-h-0 w-full overflow-hidden"
        data-testid="codemirror-container"
      />
    );
  },
);
