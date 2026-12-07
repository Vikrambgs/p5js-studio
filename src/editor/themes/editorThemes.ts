import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import type { EditorTheme } from '../../types/settings';

const darkEditorUiTheme = EditorView.theme(
  {
    '&': {
      color: '#d4d4d4',
      backgroundColor: '#16181c',
      height: '100%',
    },
    '.cm-content': {
      caretColor: '#2dd4bf',
      paddingTop: '10px',
      paddingBottom: '24px',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#2dd4bf',
      borderLeftWidth: '2px',
    },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      {
        backgroundColor: 'rgba(38, 79, 120, 0.55)',
      },
    '.cm-panels': {
      backgroundColor: '#1c1f24',
      color: '#cccccc',
      borderColor: '#2a2d35',
    },
    '.cm-panels.cm-panels-top': {
      borderBottom: '1px solid #2a2d35',
    },
    '.cm-panels.cm-panels-bottom': {
      borderTop: '1px solid #2a2d35',
    },
    '.cm-searchMatch': {
      backgroundColor: 'rgba(234, 92, 0, 0.33)',
      outline: '1px solid rgba(234, 92, 0, 0.6)',
    },
    '.cm-searchMatch.cm-searchMatch-selected': {
      backgroundColor: 'rgba(16, 185, 129, 0.32)',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(255, 255, 255, 0.035)',
    },
    '.cm-selectionMatch': {
      backgroundColor: 'rgba(58, 130, 190, 0.22)',
    },
    '&.cm-focused .cm-matchingBracket, &.cm-focused .cm-nonmatchingBracket': {
      backgroundColor: 'rgba(45, 212, 191, 0.16)',
      outline: '1px solid rgba(45, 212, 191, 0.55)',
    },
    '.cm-gutters': {
      backgroundColor: '#16181c',
      color: '#5a6372',
      borderRight: '1px solid #23262e',
      userSelect: 'none',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(255, 255, 255, 0.04)',
      color: '#c9d1d9',
    },
    '.cm-foldPlaceholder': {
      backgroundColor: '#252932',
      border: '1px solid #363c48',
      color: '#9aa4b2',
      padding: '0 4px',
      borderRadius: '3px',
    },
    '.cm-tooltip': {
      border: '1px solid #30363d',
      backgroundColor: '#1f2228',
      color: '#e6edf3',
    },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
      backgroundColor: '#04395e',
      color: '#ffffff',
    },
    '.cm-textfield': {
      backgroundColor: '#111315',
      border: '1px solid #30363d',
      color: '#e6edf3',
      borderRadius: '4px',
    },
    '.cm-button': {
      backgroundImage: 'none',
      backgroundColor: '#252932',
      border: '1px solid #383c47',
      color: '#e6edf3',
      borderRadius: '4px',
      cursor: 'pointer',
    },
    '.cm-button:hover': {
      backgroundColor: '#2f343f',
    },
  },
  { dark: true },
);

const darkHighlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword], color: '#c586c0' },
  { tag: [t.controlKeyword, t.moduleKeyword], color: '#c586c0' },
  { tag: [t.definition(t.variableName), t.variableName], color: '#9cdcfe' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#dcdcaa' },
  { tag: [t.propertyName, t.attributeName], color: '#9cdcfe' },
  { tag: [t.className, t.typeName, t.namespace], color: '#4ec9b0' },
  { tag: [t.number, t.integer, t.float], color: '#b5cea8' },
  { tag: [t.bool, t.null, t.atom], color: '#569cd6' },
  { tag: [t.string, t.special(t.string)], color: '#ce9178' },
  { tag: [t.regexp], color: '#d16969' },
  { tag: [t.operator, t.punctuation], color: '#d4d4d4' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: '#6a9955', fontStyle: 'italic' },
  { tag: [t.invalid], color: '#f44747' },
]);

const lightEditorUiTheme = EditorView.theme(
  {
    '&': {
      color: '#1f2328',
      backgroundColor: '#ffffff',
      height: '100%',
    },
    '.cm-content': {
      caretColor: '#0d9488',
      paddingTop: '10px',
      paddingBottom: '24px',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#0d9488',
      borderLeftWidth: '2px',
    },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
      {
        backgroundColor: 'rgba(13, 148, 136, 0.16)',
      },
    '.cm-panels': {
      backgroundColor: '#f6f8fa',
      color: '#1f2328',
      borderColor: '#d0d7de',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(0, 0, 0, 0.03)',
    },
    '.cm-selectionMatch': {
      backgroundColor: 'rgba(13, 148, 136, 0.12)',
    },
    '&.cm-focused .cm-matchingBracket, &.cm-focused .cm-nonmatchingBracket': {
      backgroundColor: 'rgba(13, 148, 136, 0.18)',
      outline: '1px solid rgba(13, 148, 136, 0.5)',
    },
    '.cm-gutters': {
      backgroundColor: '#ffffff',
      color: '#8c959f',
      borderRight: '1px solid #eaeef2',
      userSelect: 'none',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(0, 0, 0, 0.035)',
      color: '#1f2328',
    },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
      backgroundColor: '#0060c0',
      color: '#ffffff',
    },
  },
  { dark: false },
);

const lightHighlightStyle = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword], color: '#af00db' },
  { tag: [t.definition(t.variableName), t.variableName], color: '#001080' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#795e26' },
  { tag: [t.propertyName, t.attributeName], color: '#001080' },
  { tag: [t.className, t.typeName, t.namespace], color: '#267f99' },
  { tag: [t.number, t.integer, t.float], color: '#098658' },
  { tag: [t.bool, t.null, t.atom], color: '#0000ff' },
  { tag: [t.string, t.special(t.string)], color: '#a31515' },
  { tag: [t.regexp], color: '#811f3f' },
  { tag: [t.operator, t.punctuation], color: '#383a42' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: '#008000', fontStyle: 'italic' },
  { tag: [t.invalid], color: '#cd3131' },
]);

export function getEditorThemeExtension(theme: EditorTheme): Extension {
  return theme === 'light'
    ? [lightEditorUiTheme, syntaxHighlighting(lightHighlightStyle)]
    : [darkEditorUiTheme, syntaxHighlighting(darkHighlightStyle)];
}

export function getFontSizeExtension(fontSize: number): Extension {
  return EditorView.theme({
    '&': {
      fontSize: `${fontSize}px`,
    },
    '.cm-gutters': {
      fontSize: `${Math.max(11, fontSize - 1)}px`,
    },
  });
}
