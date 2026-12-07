export type EditorTheme = 'dark' | 'light';

export type PreviewBackground = 'dark' | 'checker' | 'light';

export interface EditorSettings {
  theme: EditorTheme;
  fontSize: number;
  tabSize: number;
  wordWrap: boolean;
  minimap: boolean;
  lineNumbers: boolean;
  codeFolding: boolean;
  autoCloseBrackets: boolean;
  autocomplete: boolean;
  autoSave: boolean;
  autoRun: boolean;
  previewBackground: PreviewBackground;
  showFps: boolean;
  showCanvasDimensions: boolean;
  fitToPanel: boolean;
  panelSplitPercent: number;
  explorerWidth: number;
}

export const DEFAULT_SETTINGS: EditorSettings = {
  theme: 'dark',
  fontSize: 13,
  tabSize: 4,
  wordWrap: false,
  minimap: false,
  lineNumbers: true,
  codeFolding: true,
  autoCloseBrackets: true,
  autocomplete: true,
  autoSave: true,
  autoRun: false,
  previewBackground: 'dark',
  showFps: true,
  showCanvasDimensions: true,
  fitToPanel: true,
  panelSplitPercent: 50,
  explorerWidth: 224,
};
