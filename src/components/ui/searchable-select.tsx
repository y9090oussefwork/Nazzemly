'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, Plus, Search, X } from 'lucide-react';

export interface SearchableOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  disabled?: boolean;
  searchText?: string;
}

function normalizeArabic(text: string): string {
  return text
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .trim();
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'اختر من القائمة...',
  searchPlaceholder = 'ابحث بالاسم أو الرقم...',
  emptyText = 'لا توجد نتائج مطابقة.',
  disabled = false,
  loading = false,
  compact = false,
  onSearchChange,
  footerAction,
  className = '',
  ariaLabel,
  selectedFallbackLabel,
  selectedFallbackSublabel,
}: {
  options: SearchableOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  onSearchChange?: (query: string) => void;
  footerAction?: { label: string; onClick: () => void };
  className?: string;
  ariaLabel?: string;
  selectedFallbackLabel?: string;
  selectedFallbackSublabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    const q = normalizeArabic(query);
    if (!q) return options;
    const digitsOnly = q.replace(/[\s\-+]/g, '');
    return options.filter((opt) => {
      const haystack = normalizeArabic(
        `${opt.label} ${opt.sublabel || ''} ${opt.badge || ''} ${opt.searchText || ''}`,
      );
      if (haystack.includes(q)) return true;
      if (digitsOnly.length >= 2) {
        const hayDigits = haystack.replace(/[\s\-+]/g, '');
        if (hayDigits.includes(digitsOnly)) return true;
      }
      return false;
    });
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 15);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [open]);

  const handleOpenToggle = () => {
    if (disabled) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setHighlightedIndex(0);
      } else {
        setQuery('');
        onSearchChange?.('');
      }
      return next;
    });
  };

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    setHighlightedIndex(0);
    onSearchChange?.(nextQuery);
  };

  const selectOption = (opt: SearchableOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    setQuery('');
    onSearchChange?.('');
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        handleOpenToggle();
      }
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      setQuery('');
      onSearchChange?.('');
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length ? (prev + 1) % filteredOptions.length : 0,
      );
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredOptions.length ? (prev - 1 + filteredOptions.length) % filteredOptions.length : 0,
      );
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const target = filteredOptions[highlightedIndex];
      if (target && !target.disabled) {
        selectOption(target);
      }
    }
  };

  const displayLabel = selectedOption?.label || selectedFallbackLabel || '';
  const displaySublabel = selectedOption?.sublabel || selectedFallbackSublabel || '';

  return (
    <div ref={containerRef} className={`relative ${className}`} dir="rtl">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        disabled={disabled}
        onClick={handleOpenToggle}
        onKeyDown={handleKeyDown}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border text-right transition-colors outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
          compact
            ? 'border-[var(--gl-border)] bg-[var(--gl-surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--gl-ink)] hover:border-[var(--gl-border-strong)]'
            : 'min-h-[42px] border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2 text-sm text-[var(--gl-ink)] hover:border-[var(--gl-border-strong)] focus:border-[var(--gl-accent)]'
        } ${open ? 'border-[var(--gl-accent)] ring-2 ring-[var(--gl-accent)]/15' : ''}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
          {displayLabel ? (
            <>
              <span className="truncate font-bold text-[var(--gl-ink)]">{displayLabel}</span>
              {displaySublabel && !compact ? (
                <span className="shrink-0 truncate font-mono text-[11px] text-[var(--gl-muted)]" dir="ltr">
                  {displaySublabel}
                </span>
              ) : null}
            </>
          ) : (
            <span className="truncate text-[var(--gl-muted)]">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--gl-muted)] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          className={`absolute left-0 right-0 z-[70] mt-1.5 overflow-hidden rounded-xl border border-[var(--gl-border-strong)] bg-[var(--gl-surface)] shadow-2xl shadow-black/40 ${
            compact ? 'min-w-[230px]' : ''
          }`}
        >
          <div className="border-b border-[var(--gl-border)] p-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[var(--gl-muted)]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] py-2 pr-8 pl-8 text-xs font-semibold text-[var(--gl-ink)] outline-none placeholder:text-[var(--gl-muted)] focus:border-[var(--gl-accent)]"
              />
              {loading ? (
                <Loader2 className="absolute left-2.5 h-3.5 w-3.5 animate-spin text-[var(--gl-muted)]" />
              ) : query ? (
                <button
                  type="button"
                  onClick={() => handleQueryChange('')}
                  aria-label="مسح البحث"
                  className="absolute left-2 rounded p-0.5 text-[var(--gl-muted)] hover:text-[var(--gl-ink)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto p-1">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={opt.value || `__empty_${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    disabled={opt.disabled}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => selectOption(opt)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-right text-xs transition-colors ${
                      opt.disabled
                        ? 'cursor-not-allowed opacity-45'
                        : isHighlighted
                          ? 'bg-[var(--gl-bg)] text-[var(--gl-ink)]'
                          : 'text-[var(--gl-ink)] hover:bg-[var(--gl-bg)]'
                    } ${isSelected ? 'font-extrabold' : 'font-semibold'}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{opt.label}</span>
                      {opt.sublabel ? (
                        <span
                          className="mt-0.5 block truncate font-mono text-[11px] font-medium text-[var(--gl-muted)]"
                          dir="ltr"
                        >
                          {opt.sublabel}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {opt.badge ? (
                        <span className="rounded-md border border-[var(--gl-border)] bg-[var(--gl-bg)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--gl-muted)]">
                          {opt.badge}
                        </span>
                      ) : null}
                      {isSelected ? (
                        <Check className="h-3.5 w-3.5 text-[var(--gl-accent)]" />
                      ) : null}
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-5 text-center text-xs font-semibold text-[var(--gl-muted)]">
                {loading ? 'جارٍ البحث...' : emptyText}
              </div>
            )}
          </div>

          {footerAction ? (
            <div className="border-t border-[var(--gl-border)] p-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setQuery('');
                  onSearchChange?.('');
                  footerAction.onClick();
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--gl-bg)] px-3 py-2 text-xs font-extrabold text-[var(--gl-ink)] transition-colors hover:bg-[var(--gl-accent)] hover:text-[var(--gl-accent-ink)]"
              >
                <Plus className="h-3.5 w-3.5" />
                {footerAction.label}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
