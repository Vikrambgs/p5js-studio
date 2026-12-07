export type ExecutionStatus = 'idle' | 'running' | 'paused' | 'stopped' | 'error';

export type RunMode = 'index' | 'active-file';

export type ConsoleEntryLevel = 'log' | 'warn' | 'error' | 'info';

export interface ConsoleEntry {
  id: string;
  level: ConsoleEntryLevel;
  message: string;
  timestamp: number;
  line?: number;
  column?: number;
  fileName?: string;
  stack?: string;
}

export interface CanvasMetrics {
  width: number;
  height: number;
  fps: number;
  renderer?: string;
}

export type ConsoleTab = 'console' | 'errors' | 'info';
