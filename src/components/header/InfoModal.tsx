import { useEffect, useState } from 'react';
import { Keyboard, Sparkles } from 'lucide-react';
import { loadP5ApiDatabase } from '../../p5/api-metadata/p5ApiData';
import type { P5ApiDatabase } from '../../p5/types/apiMetadata';
import { Modal } from '../common/Modal';

interface InfoModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  ['Ctrl + Enter', 'Run sketch'],
  ['Ctrl + S', 'Save project immediately'],
  ['Ctrl + Space', 'Trigger autocomplete / toggle call docs'],
  ['Ctrl + Shift + Space', 'Toggle function parameter docs'],
  ['Tab', 'Accept active suggestion'],
  ['Ctrl + F / Ctrl + H', 'Toggle Find / Find & Replace'],
  ['Ctrl + /', 'Toggle line comment'],
  ['Shift + Alt + F', 'Format JavaScript code'],
  ['Shift + Alt + Down', 'Copy line down'],
  ['Alt + Up / Alt + Down', 'Move line up / down'],
  ['Ctrl + Z / Ctrl + Y', 'Undo / Redo (also Ctrl+Shift+Z)'],
];

export function InfoModal({ open, onClose }: InfoModalProps) {
  const [apiInfo, setApiInfo] = useState<P5ApiDatabase | null>(null);

  useEffect(() => {
    if (!open) return;
    void loadP5ApiDatabase().then(setApiInfo);
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="p5.studio Reference & Shortcuts"
      subtitle="Lightweight browser IDE for creative coding with p5.js 2.4.0"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4 text-[11px]">
        <section className="space-y-1.5">
          <h3 className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            <Keyboard className="w-3.5 h-3.5" />
            Keyboard Shortcuts
          </h3>
          <div className="border border-[var(--border-subtle)] rounded-[3px] divide-y divide-[var(--border-subtle)]">
            {SHORTCUTS.map(([keys, desc]) => (
              <div
                key={keys}
                className="flex items-center justify-between px-3 py-1.5"
              >
                <span className="text-[var(--text-secondary)]">{desc}</span>
                <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded-[2px] bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                  {keys}
                </kbd>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-1.5">
          <h3 className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            <Sparkles className="w-3.5 h-3.5" />
            p5.js Runtime & Autocomplete Coverage
          </h3>
          <div className="p-3 rounded-[3px] border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/40 space-y-1.5 text-[var(--text-secondary)] leading-relaxed">
            <p>
              Sketches run inside an isolated <code className="font-mono text-[var(--text-primary)]">sandbox=&quot;allow-scripts&quot;</code> iframe bundled with <strong className="text-[var(--text-primary)]">p5.js {apiInfo?.version ?? '2.4.0'}</strong>.
            </p>
            {apiInfo && (
              <p>
                Autocomplete indexes <strong className="text-[var(--text-primary)]">{apiInfo.globals.length}</strong> global symbols (functions, constants, system variables) and <strong className="text-[var(--text-primary)]">{Object.keys(apiInfo.classes).length}</strong> classes alongside JavaScript keywords, built-ins, and local file symbols.
              </p>
            )}
            <p>
              Note: In p5.js 2.x, async loaders such as <code className="font-mono">loadImage()</code> return Promises — use <code className="font-mono">async function setup()</code> with <code className="font-mono">await loadImage(...)</code> or pass a success callback.
            </p>
          </div>
        </section>
      </div>
    </Modal>
  );
}
