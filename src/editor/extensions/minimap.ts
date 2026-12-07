import type { Extension } from '@codemirror/state';
import { EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';

const MINIMAP_WIDTH = 72;

class MinimapPlugin {
  private container: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private viewportIndicator: HTMLDivElement;
  private view: EditorView;
  private rafId: number | null = null;
  private isDragging = false;

  constructor(view: EditorView) {
    this.view = view;
    this.container = document.createElement('div');
    this.container.className = 'cm-custom-minimap';
    this.container.style.cssText = `
      width: ${MINIMAP_WIDTH}px;
      flex-shrink: 0;
      position: relative;
      border-left: 1px solid var(--border-subtle);
      background: var(--surface-bg);
      overflow: hidden;
      cursor: pointer;
      user-select: none;
    `;

    this.canvas = document.createElement('canvas');
    this.canvas.width = MINIMAP_WIDTH;
    this.canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none;';

    this.viewportIndicator = document.createElement('div');
    this.viewportIndicator.style.cssText = `
      position: absolute;
      left: 0;
      right: 0;
      background: rgba(45, 212, 191, 0.14);
      border-top: 1px solid rgba(45, 212, 191, 0.35);
      border-bottom: 1px solid rgba(45, 212, 191, 0.35);
      pointer-events: none;
    `;

    this.container.appendChild(this.canvas);
    this.container.appendChild(this.viewportIndicator);
    view.dom.appendChild(this.container);

    this.container.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);

    this.scheduleRender();
  }

  private scrollToClientY(clientY: number): void {
    const rect = this.container.getBoundingClientRect();
    if (rect.height <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    const scroller = this.view.scrollDOM;
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    scroller.scrollTop = ratio * maxScroll;
  }

  private onMouseDown = (e: MouseEvent) => {
    this.isDragging = true;
    this.scrollToClientY(e.clientY);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.isDragging) return;
    this.scrollToClientY(e.clientY);
  };

  private onMouseUp = () => {
    this.isDragging = false;
  };

  update(update: ViewUpdate): void {
    if (update.docChanged || update.viewportChanged || update.geometryChanged) {
      this.scheduleRender();
    }
  }

  private scheduleRender(): void {
    if (this.rafId !== null) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.render();
    });
  }

  private render(): void {
    const height = Math.max(1, this.container.clientHeight);
    if (this.canvas.height !== height) {
      this.canvas.height = height;
    }

    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, MINIMAP_WIDTH, height);

    const doc = this.view.state.doc;
    const totalLines = doc.lines;
    const lineStep = Math.max(1, Math.min(3, height / Math.max(1, totalLines)));
    const isLight = document.documentElement.classList.contains('light');
    const codeColor = isLight ? 'rgba(31,35,40,0.32)' : 'rgba(201,209,217,0.32)';
    const commentColor = isLight ? 'rgba(0,128,0,0.4)' : 'rgba(106,153,85,0.45)';

    const stride = totalLines > height ? Math.ceil(totalLines / height) : 1;
    for (let i = 1; i <= totalLines; i += stride) {
      const lineText = doc.line(i).text;
      const trimmed = lineText.trimStart();
      if (!trimmed) continue;
      const indent = Math.min(20, Math.floor((lineText.length - trimmed.length) * 0.7));
      const barWidth = Math.min(MINIMAP_WIDTH - indent - 6, Math.max(4, trimmed.length * 0.75));
      const y = ((i - 1) / Math.max(1, totalLines)) * (height - lineStep);

      ctx.fillStyle = trimmed.startsWith('//') || trimmed.startsWith('/*')
        ? commentColor
        : codeColor;
      ctx.fillRect(4 + indent, y, barWidth, Math.max(1, lineStep - 0.5));
    }

    const scroller = this.view.scrollDOM;
    const scrollHeight = Math.max(1, scroller.scrollHeight);
    const topRatio = scroller.scrollTop / scrollHeight;
    const visibleRatio = Math.min(1, scroller.clientHeight / scrollHeight);

    this.viewportIndicator.style.top = `${topRatio * height}px`;
    this.viewportIndicator.style.height = `${Math.max(14, visibleRatio * height)}px`;
  }

  destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    this.container.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.container.remove();
  }
}

export function minimapExtension(enabled: boolean): Extension {
  if (!enabled) return [];
  return [
    ViewPlugin.fromClass(MinimapPlugin),
    EditorView.theme({
      '&': {
        display: 'flex',
        flexDirection: 'row',
      },
      '.cm-scroller': {
        flex: '1 1 auto',
      },
    }),
  ];
}
