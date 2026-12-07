import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import {
  formatCodeByLanguage,
  formatJavaScriptCode,
} from '../src/editor/formatting/formatCode';
import { resetStorageForTests } from '../src/services/storage/indexedDbStorage';
import { useProjectStore } from '../src/stores/useProjectStore';
import { useRuntimeStore } from '../src/stores/useRuntimeStore';
import { useSettingsStore } from '../src/stores/useSettingsStore';
import { DEFAULT_SETTINGS } from '../src/types/settings';

describe('Application UI, File Explorer, tabs, merged Play/Pause, and shortcuts', () => {
  beforeEach(() => {
    resetStorageForTests();
    useSettingsStore.setState({ settings: DEFAULT_SETTINGS, hydrated: false });
    useProjectStore.setState({
      projects: [],
      activeProjectId: '',
      hydrated: false,
      saveStatus: 'idle',
      lastSavedAt: null,
      lastError: null,
    });
    useRuntimeStore.setState({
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
    });
  });

  it('defaults to 13px font & 4-space tab, merges Play/Pause toggle, and keeps buttons fixed', async () => {
    expect(DEFAULT_SETTINGS.fontSize).toBe(13);
    expect(DEFAULT_SETTINGS.tabSize).toBe(4);
    expect(DEFAULT_SETTINGS.codeFolding).toBe(true);
    expect(DEFAULT_SETTINGS.lineNumbers).toBe(true);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('codemirror-container')).toBeInTheDocument();
    });

    // Only sketch0.js tab is open initially
    expect(screen.getByText('sketch0.js')).toBeInTheDocument();
    expect(screen.queryByText('index.html')).not.toBeInTheDocument();

    // Project title single-click does NOT enter edit mode; double-click DOES
    const titleBtn = screen.getByText('My First Sketch');
    fireEvent.click(titleBtn);
    expect(screen.queryByLabelText('Project title')).not.toBeInTheDocument();
    fireEvent.doubleClick(titleBtn);
    const titleInput = await screen.findByLabelText('Project title');
    fireEvent.change(titleInput, { target: { value: 'Renamed Sketch' } });
    fireEvent.submit(titleInput.closest('form')!);
    expect(await screen.findByText('Renamed Sketch')).toBeInTheDocument();

    // Execution group has merged Run/Pause, Stop, Restart (no separate Pause button)
    const runBtn = screen.getByRole('button', { name: /Run \(Ctrl\+Enter\)/i });
    const stopBtn = screen.getByRole('button', { name: /^Stop$/i });
    const restartBtn = screen.getByRole('button', { name: /^Restart$/i });
    expect(screen.queryByRole('button', { name: /^Pause$/i })).not.toBeInTheDocument();

    expect(runBtn).not.toBeDisabled();
    expect(stopBtn).toBeDisabled();
    expect(restartBtn).toBeDisabled();

    // Click Run -> converts Run button into Pause button in-place
    fireEvent.click(runBtn);

    await waitFor(() => {
      const iframe = screen.getByTitle('p5.js Sketch Preview');
      expect(iframe).toBeInTheDocument();
      expect(iframe.getAttribute('sandbox')).toBe('allow-scripts');
    });

    const pauseBtn = screen.getByRole('button', { name: /Pause \(Ctrl\+Enter\)/i });
    expect(pauseBtn).not.toBeDisabled();
    expect(stopBtn).not.toBeDisabled();
    expect(restartBtn).not.toBeDisabled();

    // Click Pause -> converts back to Resume (Play) button
    fireEvent.click(pauseBtn);
    await waitFor(() => {
      expect(useRuntimeStore.getState().status).toBe('paused');
    });
    const resumeBtn = screen.getByRole('button', { name: /Resume \(Ctrl\+Enter\)/i });
    fireEvent.click(resumeBtn);
    await waitFor(() => {
      expect(useRuntimeStore.getState().status).toBe('running');
    });

    // F11 does not trigger fullscreen
    fireEvent.keyDown(window, { key: 'F11' });
    expect(useRuntimeStore.getState().isFullscreen).toBe(false);

    // Error shows non-shifting dot inside Terminal button & inspectable in console
    const activeRunId = useRuntimeStore.getState().runId;
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            source: 'p5studio-sandbox',
            runId: activeRunId,
            type: 'error',
            payload: {
              message: 'ReferenceError: foo is not defined',
              fileName: 'sketch0.js',
              line: 2,
              column: 3,
            },
          },
        }),
      );
    });

    expect(await screen.findByLabelText('1 errors')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Inspect/i }));
    const errorLineBadge = await screen.findByText('sketch0.js:2');
    fireEvent.click(errorLineBadge);
    expect(useRuntimeStore.getState().jumpTarget?.line).toBe(2);

    fireEvent.click(stopBtn);
    await waitFor(() => {
      expect(screen.queryByTitle('p5.js Sketch Preview')).not.toBeInTheDocument();
    });
  });

  it('supports resizable File Explorer, overflow tabs menu, and separate line-number/folding settings', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('codemirror-container')).toBeInTheDocument();
    });

    // Open File Explorer -> verify resize separator exists
    fireEvent.click(screen.getByRole('button', { name: /Show File Explorer/i }));
    const explorer = await screen.findByLabelText('File Explorer');
    expect(explorer).toBeInTheDocument();
    expect(screen.getByRole('separator', { name: 'Resize file explorer' })).toBeInTheDocument();

    // Add multiple tabs (sketch1.js, sketch2.js) -> open tabs dropdown appears cleanly without scrollbar shift
    const addTabBtn = screen.getByRole('button', { name: /New sketch tab/i });
    fireEvent.click(addTabBtn);
    expect(await screen.findAllByText('sketch1.js')).toBeTruthy();
    fireEvent.click(addTabBtn);
    expect(await screen.findByRole('button', { name: /Open tabs \(3\)/i })).toBeInTheDocument();

    // Open Settings modal from 3-dot Menu -> verify separate toggles for line numbers and code folding
    fireEvent.click(screen.getByRole('button', { name: /^Menu$/i }));
    fireEvent.click(await screen.findByText('Editor Settings...'));
    expect(await screen.findByLabelText('Show line numbers')).toBeInTheDocument();
    expect(screen.getByLabelText('Show code folding')).toBeInTheDocument();

    // Toggle code folding independently of line numbers
    fireEvent.click(screen.getByLabelText('Show code folding'));
    expect(useSettingsStore.getState().settings.codeFolding).toBe(false);
    expect(useSettingsStore.getState().settings.lineNumbers).toBe(true);

    // Verify File Explorer 3-dot menu
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    const sketch1MoreBtn = within(explorer).getByRole('button', {
      name: /More actions for sketch1\.js/i,
    });
    fireEvent.click(sketch1MoreBtn);
    expect(await screen.findByText('Link in index.html')).toBeInTheDocument();

    const formatted = await formatJavaScriptCode('function setup(){createCanvas(100,100);}', 4);
    expect(formatted).toContain('function setup() {\n    createCanvas(100, 100);\n}');

    const formattedJson = await formatCodeByLanguage('{"a":1}', 'json', 4);
    expect(formattedJson).toBe('{\n    "a": 1\n}\n');
    const formattedCss = await formatCodeByLanguage('body{margin:0;}', 'css', 2);
    expect(formattedCss).toContain('body {\n  margin: 0;\n}');
  });
});
