import { useEffect, useRef, useState, type ReactNode } from 'react';

interface DropdownProps {
  trigger: (props: { isOpen: boolean; toggle: () => void }) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: 'left' | 'right';
  widthClass?: string;
}

export function Dropdown({
  trigger,
  children,
  align = 'right',
  widthClass = 'w-60',
}: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    // Clicking inside the sandboxed preview iframe blurs the parent window
    const handleWindowBlur = () => {
      setIsOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative inline-flex">
      {trigger({ isOpen, toggle: () => setIsOpen((v) => !v) })}
      {isOpen && (
        <div
          className={`absolute top-full mt-1.5 z-[80] ${widthClass} ${
            align === 'right' ? 'right-0' : 'left-0'
          } bg-[var(--surface-elevated)] border border-[var(--border-strong)] rounded-[4px] shadow-xl py-1 text-[11px] text-[var(--text-primary)]`}
        >
          {children(() => setIsOpen(false))}
        </div>
      )}
    </div>
  );
}
