import { Minus, Plus, RotateCcw } from 'lucide-react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { EditorTheme } from '../../types/settings';
import { Modal } from '../common/Modal';

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function ToggleRow({ label, checked, onChange }: ToggleRowProps) {
  return (
    <label className="flex items-center justify-between px-2.5 py-1.5 rounded-[3px] hover:bg-[var(--surface-elevated)]/60 cursor-pointer select-none">
      <span className="text-[11px] text-[var(--text-primary)]">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-[var(--accent-run)] w-3.5 h-3.5 cursor-pointer"
      />
    </label>
  );
}

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onFormatCode: () => void;
}

export function SettingsModal({
  open,
  onClose,
  onFormatCode,
}: SettingsModalProps) {
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const resetSettings = useSettingsStore((s) => s.resetSettings);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Editor Settings"
      subtitle="Preferences are saved automatically to IndexedDB."
      maxWidthClass="max-w-md"
    >
      <div className="space-y-3">
        <div className="border border-[var(--border-subtle)] rounded-[3px] divide-y divide-[var(--border-subtle)]">
          <div className="px-2.5 py-2 flex items-center justify-between">
            <span className="text-[11px] text-[var(--text-primary)]">Theme</span>
            <select
              value={settings.theme}
              onChange={(e) =>
                updateSettings({ theme: e.target.value as EditorTheme })
              }
              aria-label="Editor theme"
              className="bg-[var(--app-bg)] border border-[var(--border-strong)] rounded-[3px] px-2 py-0.5 text-[11px] text-[var(--text-primary)] outline-none cursor-pointer"
            >
              <option value="dark">VS Code Dark Modern</option>
              <option value="light">Light</option>
            </select>
          </div>

          <div className="px-2.5 py-2 flex items-center justify-between">
            <span className="text-[11px] text-[var(--text-primary)]">Font size</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  updateSettings({ fontSize: settings.fontSize - 1 })
                }
                aria-label="Decrease font size"
                className="p-1 rounded-[3px] bg-[var(--app-bg)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="font-mono text-[11px] w-9 text-center">
                {settings.fontSize}px
              </span>
              <button
                type="button"
                onClick={() =>
                  updateSettings({ fontSize: settings.fontSize + 1 })
                }
                aria-label="Increase font size"
                className="p-1 rounded-[3px] bg-[var(--app-bg)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="px-2.5 py-2 flex items-center justify-between">
            <span className="text-[11px] text-[var(--text-primary)]">Tab size</span>
            <div className="flex items-center gap-1">
              {[2, 4].map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => updateSettings({ tabSize: size })}
                  className={`px-2 py-0.5 rounded-[3px] font-mono text-[11px] border cursor-pointer ${
                    settings.tabSize === size
                      ? 'bg-[var(--accent-run)]/20 border-[var(--accent-run)] text-[var(--text-primary)]'
                      : 'bg-[var(--app-bg)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {size} spaces
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="border border-[var(--border-subtle)] rounded-[3px] p-1 space-y-0.5">
          <ToggleRow
            label="Word wrap"
            checked={settings.wordWrap}
            onChange={(wordWrap) => updateSettings({ wordWrap })}
          />
          <ToggleRow
            label="Show line numbers"
            checked={settings.lineNumbers}
            onChange={(lineNumbers) => updateSettings({ lineNumbers })}
          />
          <ToggleRow
            label="Show code folding"
            checked={settings.codeFolding}
            onChange={(codeFolding) => updateSettings({ codeFolding })}
          />
          <ToggleRow
            label="Auto-close brackets"
            checked={settings.autoCloseBrackets}
            onChange={(autoCloseBrackets) =>
              updateSettings({ autoCloseBrackets })
            }
          />
          <ToggleRow
            label="Intelligent autocomplete"
            checked={settings.autocomplete}
            onChange={(autocomplete) => updateSettings({ autocomplete })}
          />
          <ToggleRow
            label="Minimap"
            checked={settings.minimap}
            onChange={(minimap) => updateSettings({ minimap })}
          />
          <ToggleRow
            label="Auto-save changes"
            checked={settings.autoSave}
            onChange={(autoSave) => updateSettings({ autoSave })}
          />
          <ToggleRow
            label="Auto-run on edit"
            checked={settings.autoRun}
            onChange={(autoRun) => updateSettings({ autoRun })}
          />
          <ToggleRow
            label="Fit canvas to preview panel"
            checked={settings.fitToPanel}
            onChange={(fitToPanel) => updateSettings({ fitToPanel })}
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              onFormatCode();
              onClose();
            }}
            className="flex-1 py-1.5 px-2.5 rounded-[3px] text-[11px] font-medium bg-[var(--surface-elevated)] hover:border-[var(--border-strong)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer"
          >
            Format Active File (Shift+Alt+F)
          </button>
          <button
            type="button"
            onClick={resetSettings}
            className="inline-flex items-center gap-1 py-1.5 px-2.5 rounded-[3px] text-[11px] bg-[var(--surface-bg)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>
      </div>
    </Modal>
  );
}
