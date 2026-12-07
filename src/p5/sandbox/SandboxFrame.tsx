import { useEffect, useMemo, useRef } from 'react';
import { useRuntimeStore } from '../../stores/useRuntimeStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { SketchFile } from '../../types/project';
import { buildSandboxSrcDoc } from './iframeTemplate';

interface SandboxFrameProps {
  files: SketchFile[];
}

export function SandboxFrame({ files }: SandboxFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const prevStatusRef = useRef<string>('idle');

  const status = useRuntimeStore((s) => s.status);
  const runId = useRuntimeStore((s) => s.runId);
  const runNonce = useRuntimeStore((s) => s.runNonce);
  const runningModeSnapshot = useRuntimeStore((s) => s.runningModeSnapshot);
  const runningTargetFilePath = useRuntimeStore((s) => s.runningTargetFilePath);
  const setCanvasMetrics = useRuntimeStore((s) => s.setCanvasMetrics);
  const appendConsoleEntry = useRuntimeStore((s) => s.appendConsoleEntry);
  const setStatus = useRuntimeStore((s) => s.setStatus);

  const fitToPanel = useSettingsStore((s) => s.settings.fitToPanel);
  const previewBackground = useSettingsStore((s) => s.settings.previewBackground);

  const isAlive = status === 'running' || status === 'paused' || status === 'error';

  const srcDoc = useMemo(() => {
    if (!runId || !isAlive) {
      return '';
    }
    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    return buildSandboxSrcDoc({
      runId,
      files,
      origin,
      baseUrl: import.meta.env.BASE_URL,
      fitToPanel: useSettingsStore.getState().settings.fitToPanel,
      background: useSettingsStore.getState().settings.previewBackground,
      runMode: runningModeSnapshot,
      targetFilePath: runningTargetFilePath,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId, runNonce]);

  // Listen to messages from the active sandbox iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.source !== 'p5studio-sandbox') return;
      if (!runId || data.runId !== runId) return;

      if (data.type === 'console' && data.payload) {
        const level =
          data.payload.level === 'warn' ||
          data.payload.level === 'error' ||
          data.payload.level === 'info'
            ? data.payload.level
            : 'log';
        appendConsoleEntry({
          level,
          message: String(data.payload.message ?? ''),
        });
      } else if (data.type === 'error' && data.payload) {
        setStatus('error');
        appendConsoleEntry({
          level: 'error',
          message: String(data.payload.message ?? 'Runtime error'),
          fileName: data.payload.fileName,
          line: typeof data.payload.line === 'number' ? data.payload.line : undefined,
          column: typeof data.payload.column === 'number' ? data.payload.column : undefined,
          stack: data.payload.stack,
        });
      } else if (data.type === 'metrics' && data.payload) {
        setCanvasMetrics({
          width: Number(data.payload.width) || 0,
          height: Number(data.payload.height) || 0,
          fps: Number(data.payload.fps) || 0,
          renderer: data.payload.renderer,
        });
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [runId, appendConsoleEntry, setCanvasMetrics, setStatus]);

  // Reset previous status tracker whenever a fresh run starts
  useEffect(() => {
    prevStatusRef.current = status;
  }, [runId, runNonce]);

  // Pause / resume via postMessage without reloading the iframe
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;

    if (status === 'paused' && prev !== 'paused') {
      iframeRef.current?.contentWindow?.postMessage(
        { source: 'p5studio-host', type: 'pause' },
        '*',
      );
    } else if (status === 'running' && prev === 'paused') {
      iframeRef.current?.contentWindow?.postMessage(
        { source: 'p5studio-host', type: 'resume' },
        '*',
      );
    }
  }, [status]);

  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage(
      { source: 'p5studio-host', type: 'setFitToPanel', payload: fitToPanel },
      '*',
    );
  }, [fitToPanel]);

  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage(
      { source: 'p5studio-host', type: 'setBackground', payload: previewBackground },
      '*',
    );
  }, [previewBackground]);

  if (!srcDoc) {
    return null;
  }

  return (
    <iframe
      key={`${runId}-${runNonce}`}
      ref={iframeRef}
      title="p5.js Sketch Preview"
      sandbox="allow-scripts"
      srcDoc={srcDoc}
      className="absolute inset-0 w-full h-full border-0 block bg-transparent"
    />
  );
}
