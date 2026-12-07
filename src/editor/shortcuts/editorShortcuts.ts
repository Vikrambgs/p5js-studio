import { acceptCompletion } from '@codemirror/autocomplete';
import {
  copyLineDown,
  copyLineUp,
  indentWithTab,
  moveLineDown,
  moveLineUp,
  redo,
  toggleComment,
} from '@codemirror/commands';
import { Prec } from '@codemirror/state';
import { keymap, type KeyBinding } from '@codemirror/view';
import {
  dismissSignatureHint,
  handleCtrlSpaceShortcut,
  toggleSignatureHintEffect,
} from '../autocomplete/p5SignatureTooltip';

export interface EditorActionHandlers {
  onRun: () => void;
  onSave: () => void;
  onFormat: () => void;
  onOpenFind: () => void;
  onOpenReplace: () => void;
}

export function createEditorKeymap(handlers: EditorActionHandlers) {
  const bindings: KeyBinding[] = [
    {
      key: 'Mod-Enter',
      preventDefault: true,
      run: () => {
        handlers.onRun();
        return true;
      },
    },
    {
      key: 'Mod-s',
      preventDefault: true,
      run: () => {
        handlers.onSave();
        return true;
      },
    },
    {
      key: 'Mod-Space',
      preventDefault: true,
      run: handleCtrlSpaceShortcut,
    },
    {
      key: 'Mod-Shift-Space',
      preventDefault: true,
      run: (view) => {
        view.dispatch({ effects: toggleSignatureHintEffect.of('toggle') });
        return true;
      },
    },
    {
      key: 'Escape',
      run: dismissSignatureHint,
    },
    {
      key: 'Tab',
      run: acceptCompletion,
    },
    {
      key: 'Mod-y',
      preventDefault: true,
      run: redo,
    },
    {
      key: 'Shift-Alt-ArrowDown',
      preventDefault: true,
      run: copyLineDown,
    },
    {
      key: 'Shift-Alt-ArrowUp',
      preventDefault: true,
      run: copyLineUp,
    },
    {
      key: 'Alt-ArrowUp',
      preventDefault: true,
      run: moveLineUp,
    },
    {
      key: 'Alt-ArrowDown',
      preventDefault: true,
      run: moveLineDown,
    },
    {
      key: 'Mod-/',
      preventDefault: true,
      run: toggleComment,
    },
    {
      key: 'Shift-Alt-f',
      preventDefault: true,
      run: () => {
        handlers.onFormat();
        return true;
      },
    },
    {
      key: 'Mod-f',
      preventDefault: true,
      run: () => {
        handlers.onOpenFind();
        return true;
      },
    },
    {
      key: 'Mod-h',
      preventDefault: true,
      run: () => {
        handlers.onOpenReplace();
        return true;
      },
    },
    indentWithTab,
  ];

  return Prec.high(keymap.of(bindings));
}
