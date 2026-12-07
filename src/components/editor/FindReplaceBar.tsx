import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Replace,
  ReplaceAll,
  X,
} from 'lucide-react';
import {
  findNext,
  findPrevious,
  replaceAll,
  replaceNext,
  SearchQuery,
  setSearchQuery,
} from '@codemirror/search';
import type { EditorView } from '@codemirror/view';

interface FindReplaceBarProps {
  open: boolean;
  showReplace: boolean;
  onToggleReplace: () => void;
  onClose: () => void;
  getEditorView: () => EditorView | null;
}

export function FindReplaceBar({
  open,
  showReplace,
  onToggleReplace,
  onClose,
  getEditorView,
}: FindReplaceBarProps) {
  const [searchText, setSearchText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [regexp, setRegexp] = useState(false);
  const [matchStats, setMatchStats] = useState<{ current: number; total: number }>({
    current: 0,
    total: 0,
  });

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }, 0);
    } else {
      const view = getEditorView();
      if (view) {
        view.dispatch({
          effects: setSearchQuery.of(new SearchQuery({ search: '' })),
        });
      }
    }
  }, [open, getEditorView]);

  const computeMatchStats = useCallback(
    (view: EditorView, query: SearchQuery) => {
      if (!query.search || !query.valid) {
        setMatchStats({ current: 0, total: 0 });
        return;
      }

      const cursor = query.getCursor(view.state.doc);
      const selFrom = view.state.selection.main.from;
      let total = 0;
      let current = 0;
      let step = cursor.next();
      while (!step.done) {
        total++;
        if (current === 0 && step.value.from >= selFrom) {
          current = total;
        }
        if (total >= 999) break;
        step = cursor.next();
      }
      if (total > 0 && current === 0) current = 1;
      setMatchStats({ current, total });
    },
    [],
  );

  const buildQuery = useCallback(
    () =>
      new SearchQuery({
        search: searchText,
        replace: replaceText,
        caseSensitive,
        wholeWord,
        regexp,
      }),
    [searchText, replaceText, caseSensitive, wholeWord, regexp],
  );

  useEffect(() => {
    const view = getEditorView();
    if (!view || !open) return;

    const query = buildQuery();
    view.dispatch({ effects: setSearchQuery.of(query) });
    computeMatchStats(view, query);
  }, [open, buildQuery, computeMatchStats, getEditorView]);

  if (!open) return null;

  const handleFindNext = () => {
    const view = getEditorView();
    if (!view) return;
    findNext(view);
    computeMatchStats(view, buildQuery());
  };

  const handleFindPrev = () => {
    const view = getEditorView();
    if (!view) return;
    findPrevious(view);
    computeMatchStats(view, buildQuery());
  };

  const handleReplaceNext = () => {
    const view = getEditorView();
    if (!view) return;
    replaceNext(view);
    computeMatchStats(view, buildQuery());
  };

  const handleReplaceAll = () => {
    const view = getEditorView();
    if (!view) return;
    replaceAll(view);
    computeMatchStats(view, buildQuery());
  };

  return (
    <div
      className="shrink-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-1.5 space-y-1.5 text-[11px]"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
          getEditorView()?.focus();
        }
      }}
    >
      {/* Find Row */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleReplace}
          title={showReplace ? 'Hide Replace' : 'Show Replace'}
          aria-label={showReplace ? 'Hide Replace' : 'Show Replace'}
          className="p-1 rounded-[3px] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--surface-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
        >
          {showReplace ? (
            <ChevronDown className="w-3 h-3" />
          ) : (
            <ChevronRight className="w-3 h-3" />
          )}
        </button>

        <div className="flex-1 flex items-center bg-[var(--app-bg)] border border-[var(--border-strong)] focus-within:border-[var(--accent-focus)] rounded-[3px] px-1.5 h-[24px] min-w-0">
          <input
            ref={searchInputRef}
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (e.shiftKey) handleFindPrev();
                else handleFindNext();
              }
            }}
            placeholder="Find..."
            aria-label="Find text"
            className="flex-1 min-w-0 bg-transparent text-[11px] font-mono text-[var(--text-primary)] outline-none"
          />
          <div className="flex items-center gap-0.5 ml-1 shrink-0">
            <button
              type="button"
              onClick={() => setCaseSensitive((v) => !v)}
              title="Match Case"
              className={`px-1 h-[18px] rounded-[2px] font-mono text-[10px] border cursor-pointer ${
                caseSensitive
                  ? 'bg-[var(--accent-run)]/20 border-[var(--accent-run)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Aa
            </button>
            <button
              type="button"
              onClick={() => setWholeWord((v) => !v)}
              title="Match Whole Word"
              className={`px-1 h-[18px] rounded-[2px] font-mono text-[10px] border cursor-pointer ${
                wholeWord
                  ? 'bg-[var(--accent-run)]/20 border-[var(--accent-run)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              ab
            </button>
            <button
              type="button"
              onClick={() => setRegexp((v) => !v)}
              title="Use Regular Expression"
              className={`px-1 h-[18px] rounded-[2px] font-mono text-[10px] border cursor-pointer ${
                regexp
                  ? 'bg-[var(--accent-run)]/20 border-[var(--accent-run)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              .*
            </button>
          </div>
        </div>

        <span className="font-mono text-[10px] text-[var(--text-muted)] w-14 text-center shrink-0">
          {searchText
            ? matchStats.total > 0
              ? `${matchStats.current}/${matchStats.total}`
              : '0/0'
            : ''}
        </span>

        <button
          type="button"
          onClick={handleFindPrev}
          disabled={matchStats.total === 0}
          title="Previous Match (Shift+Enter)"
          aria-label="Previous Match"
          className="p-1 rounded-[3px] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--surface-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer shrink-0"
        >
          <ArrowUp className="w-3 h-3" />
        </button>

        <button
          type="button"
          onClick={handleFindNext}
          disabled={matchStats.total === 0}
          title="Next Match (Enter)"
          aria-label="Next Match"
          className="p-1 rounded-[3px] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--surface-bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer shrink-0"
        >
          <ArrowDown className="w-3 h-3" />
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            getEditorView()?.focus();
          }}
          title="Close (Escape)"
          aria-label="Close Find & Replace"
          className="p-1 rounded-[3px] border border-transparent hover:border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {/* Replace Row */}
      {showReplace && (
        <div className="flex items-center gap-1.5 pl-6">
          <div className="flex-1 flex items-center bg-[var(--app-bg)] border border-[var(--border-strong)] focus-within:border-[var(--accent-focus)] rounded-[3px] px-1.5 h-[24px] min-w-0">
            <input
              type="text"
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleReplaceNext();
                }
              }}
              placeholder="Replace with..."
              aria-label="Replace text"
              className="flex-1 min-w-0 bg-transparent text-[11px] font-mono text-[var(--text-primary)] outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleReplaceNext}
            disabled={matchStats.total === 0}
            title="Replace Next"
            aria-label="Replace Next"
            className="inline-flex items-center gap-1 h-[24px] px-2 rounded-[3px] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--surface-bg)] text-[var(--text-primary)] disabled:opacity-35 cursor-pointer shrink-0"
          >
            <Replace className="w-3 h-3" />
            <span>Replace</span>
          </button>

          <button
            type="button"
            onClick={handleReplaceAll}
            disabled={matchStats.total === 0}
            title="Replace All"
            aria-label="Replace All"
            className="inline-flex items-center gap-1 h-[24px] px-2 rounded-[3px] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--surface-bg)] text-[var(--text-primary)] disabled:opacity-35 cursor-pointer shrink-0"
          >
            <ReplaceAll className="w-3 h-3" />
            <span>All</span>
          </button>
        </div>
      )}
    </div>
  );
}
