import { create } from 'zustand';
import type {
  CanvasMetrics,
  ConsoleEntry,
  ConsoleTab,
  ExecutionStatus,
  RunMode,
} from '../types/runtime';
import { createId } from '../utils/formatTime';

export interface EditorJumpTarget {
  line: number;
  column?: number;
  fileName?: string;
  nonce: number;
}

interface RuntimeState {
  status: ExecutionStatus;
  runMode: RunMode;
  runNonce: number;
  runId: string;
  /** Snapshot of the mode & active file path when the current execution started */
  runningModeSnapshot: RunMode;
  runningTargetFilePath: string | null;
  runningFilePaths: string[];
  runningTargetLabel: string;

  consoleEntries: ConsoleEntry[];
  canvasMetrics: CanvasMetrics | null;
  consoleOpen: boolean;
  explorerOpen: boolean;
  activeConsoleTab: ConsoleTab;
  isFullscreen: boolean;
  mobileView: 'editor' | 'preview';
  jumpTarget: EditorJumpTarget | null;

  setRunMode: (mode: RunMode) => void;
  requestRun: (options?: {
    mode?: RunMode;
    targetFilePath?: string | null;
    runningFilePaths?: string[];
    label?: string;
  }) => void;
  requestPause: () => void;
  requestResume: () => void;
  requestStop: () => void;
  requestRestart: (options?: {
    mode?: RunMode;
    targetFilePath?: string | null;
    runningFilePaths?: string[];
    label?: string;
  }) => void;
  requestReset: () => void;

  setStatus: (status: ExecutionStatus) => void;
  setRunningMetadata: (paths: string[], label: string) => void;
  setCanvasMetrics: (metrics: CanvasMetrics | null) => void;
  appendConsoleEntry: (entry: Omit<ConsoleEntry, 'id' | 'timestamp'>) => void;
  clearConsole: () => void;
  setConsoleOpen: (open: boolean) => void;
  toggleConsole: () => void;
  setExplorerOpen: (open: boolean) => void;
  toggleExplorer: () => void;
  setActiveConsoleTab: (tab: ConsoleTab) => void;
  setFullscreen: (fullscreen: boolean) => void;
  setMobileView: (view: 'editor' | 'preview') => void;
  jumpToLocation: (line: number, column?: number, fileName?: string) => void;
}

const MAX_CONSOLE_ENTRIES = 300;

export const useRuntimeStore = create<RuntimeState>((set, get) => ({
  status: 'idle',
  runMode: 'index',
  runNonce: 0,
  runId: '',
  runningModeSnapshot: 'index',
  runningTargetFilePath: null,
  runningFilePaths: [],
  runningTargetLabel: '',

  consoleEntries: [],
  canvasMetrics: null,
  consoleOpen: false,
  explorerOpen: false,
  activeConsoleTab: 'console',
  isFullscreen: false,
  mobileView: 'editor',
  jumpTarget: null,

  setRunMode: (runMode) => set({ runMode }),

  requestRun: (options) =>
    set((state) => {
      if (state.status === 'paused' && !options?.mode && !options?.targetFilePath) {
        return { status: 'running' };
      }
      const mode = options?.mode ?? state.runMode;
      return {
        status: 'running',
        runMode: mode,
        runNonce: state.runNonce + 1,
        runId: createId('run'),
        runningModeSnapshot: mode,
        runningTargetFilePath: options?.targetFilePath ?? null,
        runningFilePaths: options?.runningFilePaths ?? state.runningFilePaths,
        runningTargetLabel: options?.label ?? state.runningTargetLabel,
        consoleEntries: [],
        canvasMetrics: null,
      };
    }),

  requestPause: () => {
    if (get().status === 'running') {
      set({ status: 'paused' });
    }
  },

  requestResume: () => {
    if (get().status === 'paused') {
      set({ status: 'running' });
    }
  },

  requestStop: () =>
    set({
      status: 'stopped',
      runId: '',
      runningFilePaths: [],
      runningTargetLabel: '',
    }),

  requestRestart: (options) =>
    set((state) => {
      const mode = options?.mode ?? state.runMode;
      return {
        status: 'running',
        runMode: mode,
        runNonce: state.runNonce + 1,
        runId: createId('run'),
        runningModeSnapshot: mode,
        runningTargetFilePath: options?.targetFilePath ?? null,
        runningFilePaths: options?.runningFilePaths ?? state.runningFilePaths,
        runningTargetLabel: options?.label ?? state.runningTargetLabel,
        consoleEntries: [],
        canvasMetrics: null,
      };
    }),

  requestReset: () =>
    set({
      status: 'idle',
      runId: '',
      runningFilePaths: [],
      runningTargetLabel: '',
      consoleEntries: [],
      canvasMetrics: null,
    }),

  setStatus: (status) => set({ status }),

  setRunningMetadata: (runningFilePaths, runningTargetLabel) =>
    set({ runningFilePaths, runningTargetLabel }),

  setCanvasMetrics: (canvasMetrics) => set({ canvasMetrics }),

  appendConsoleEntry: (entry) =>
    set((state) => {
      const next: ConsoleEntry = {
        ...entry,
        id: createId('log'),
        timestamp: Date.now(),
      };
      const entries =
        state.consoleEntries.length >= MAX_CONSOLE_ENTRIES
          ? [
              ...state.consoleEntries.slice(
                state.consoleEntries.length - MAX_CONSOLE_ENTRIES + 1,
              ),
              next,
            ]
          : [...state.consoleEntries, next];

      return { consoleEntries: entries };
    }),

  clearConsole: () => set({ consoleEntries: [] }),

  setConsoleOpen: (consoleOpen) => set({ consoleOpen }),

  toggleConsole: () => set((state) => ({ consoleOpen: !state.consoleOpen })),

  setExplorerOpen: (explorerOpen) => set({ explorerOpen }),

  toggleExplorer: () => set((state) => ({ explorerOpen: !state.explorerOpen })),

  setActiveConsoleTab: (activeConsoleTab) => set({ activeConsoleTab }),

  setFullscreen: (isFullscreen) => set({ isFullscreen }),

  setMobileView: (mobileView) => set({ mobileView }),

  jumpToLocation: (line, column, fileName) =>
    set({
      jumpTarget: { line, column, fileName, nonce: Date.now() },
    }),
}));
