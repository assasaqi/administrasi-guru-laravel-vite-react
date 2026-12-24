import {
  ArrowCounterClockwise,
  Eraser,
  ListBullets,
  ListNumbers,
  Sparkle,
  TextAlignCenter,
  TextAlignJustify,
  TextAlignLeft,
  TextAlignRight,
  TextB,
  TextItalic,
  TextUnderline,
} from '@phosphor-icons/react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  enhanceDocReadView,
  hasDocContent,
  normalizeDocHtml,
  plainTextToDocHtml,
  safeSetDocHTML,
  stripFormattingKeepStructure,
  tidyDocContent,
  toDocHtml,
  type DocAlignment,
} from '../lib/docTextFormat';

export type DocFormatState = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  ul: boolean;
  ol: boolean;
  align: DocAlignment;
};

export const DEFAULT_FORMAT_STATE: DocFormatState = {
  bold: false,
  italic: false,
  underline: false,
  ul: false,
  ol: false,
  align: 'left',
};

const ALIGN_CLASSES = [
  'doc-align-left',
  'doc-align-center',
  'doc-align-right',
  'doc-align-justify',
] as const;

export type DocCommand =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'ul'
  | 'ol'
  | 'align-left'
  | 'align-center'
  | 'align-right'
  | 'align-justify';

function findClosestBlock(node: Node | null, root: HTMLElement): HTMLElement | null {
  let curr: Node | null = node;
  while (curr && curr !== root) {
    if (curr.nodeType === Node.ELEMENT_NODE) {
      const tag = (curr as HTMLElement).tagName.toLowerCase();
      if (tag === 'p' || tag === 'li' || tag === 'div') {
        return curr as HTMLElement;
      }
    }
    curr = curr.parentNode;
  }
  return null;
}

function getSelectedBlocks(root: HTMLElement): HTMLElement[] {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return [];
  const range = sel.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return [];

  const allBlocks = Array.from(root.querySelectorAll<HTMLElement>('p, li, div'));
  const hit = allBlocks.filter((block) => {
    try {
      return range.intersectsNode(block);
    } catch {
      return false;
    }
  });

  if (hit.length > 0) return hit;

  const single = findClosestBlock(range.startContainer, root);
  return single ? [single] : [];
}

function ensureParagraphWrapper(root: HTMLElement): HTMLElement {
  const hasBlock = root.querySelector('p, ul, ol, div');
  if (!hasBlock) {
    const p = document.createElement('p');
    if (root.childNodes.length > 0) {
      while (root.firstChild) p.append(root.firstChild);
    } else {
      p.append(document.createElement('br'));
    }
    root.append(p);
    return p;
  }
  return (root.querySelector('p, li, div') as HTMLElement) ?? root;
}

export function queryEditorFormatState(root: HTMLElement | null): DocFormatState {
  if (!root) return DEFAULT_FORMAT_STATE;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !root.contains(sel.anchorNode)) {
    return DEFAULT_FORMAT_STATE;
  }

  let bold = false;
  let italic = false;
  let underline = false;
  let ul = false;
  let ol = false;

  try {
    bold = document.queryCommandState('bold');
    italic = document.queryCommandState('italic');
    underline = document.queryCommandState('underline');
    ul = document.queryCommandState('insertUnorderedList');
    ol = document.queryCommandState('insertOrderedList');
  } catch {
    // Beberapa lingkungan (mis. jsdom) tidak mengimplementasikan queryCommandState.
  }

  let align: DocAlignment = 'left';
  const block = findClosestBlock(sel.anchorNode, root);
  if (block) {
    if (block.classList.contains('doc-align-center')) align = 'center';
    else if (block.classList.contains('doc-align-right')) align = 'right';
    else if (block.classList.contains('doc-align-justify')) align = 'justify';
    else {
      const styleAlign = block.style.textAlign;
      if (styleAlign === 'center' || styleAlign === 'right' || styleAlign === 'justify') {
        align = styleAlign;
      }
    }
  }

  return { bold, italic, underline, ul, ol, align };
}

export function applyEditorCommand(root: HTMLElement, command: DocCommand): void {
  root.focus();

  if (command.startsWith('align-')) {
    const targetAlign = command.replace('align-', '') as DocAlignment;
    let blocks = getSelectedBlocks(root);
    if (blocks.length === 0) {
      blocks = [ensureParagraphWrapper(root)];
    }

    for (const block of blocks) {
      block.classList.remove(...ALIGN_CLASSES);
      block.style.removeProperty('text-align');
      if (targetAlign !== 'left') {
        block.classList.add(`doc-align-${targetAlign}`);
      }
    }
    return;
  }

  try {
    document.execCommand('styleWithCSS', false, 'false');
    if (command === 'bold') document.execCommand('bold');
    else if (command === 'italic') document.execCommand('italic');
    else if (command === 'underline') document.execCommand('underline');
    else if (command === 'ul') document.execCommand('insertUnorderedList');
    else if (command === 'ol') document.execCommand('insertOrderedList');
  } catch {
    // Abaikan jika browser/env tidak mendukung execCommand.
  }
}

/* ------------------------------------------------------------------ */
/* Toolbar Format Dokumen (mengikuti panduan WAI-ARIA Toolbar)         */
/* ------------------------------------------------------------------ */

type DocFormatToolbarProps = {
  activeFieldId?: string;
  activeFieldLabel?: string;
  formatState: DocFormatState;
  onCommand: (cmd: DocCommand) => void;
  onTidyActive: () => void;
  onClearActiveFormat: () => void;
  onTidyAll?: () => void;
  feedbackMessage: string;
  canUndo: boolean;
  onUndo: () => void;
  sticky?: boolean;
  compact?: boolean;
  ariaLabel?: string;
};

export function DocFormatToolbar({
  activeFieldId,
  activeFieldLabel,
  formatState,
  onCommand,
  onTidyActive,
  onClearActiveFormat,
  onTidyAll,
  feedbackMessage,
  canUndo,
  onUndo,
  sticky = true,
  compact = false,
  ariaLabel = 'Alat format tulisan',
}: DocFormatToolbarProps) {
  const toolbarRef = useRef<HTMLDivElement | null>(null);

  // Fallback roving tabindex hanya bila browser belum mendukung `focusgroup` native.
  useEffect(() => {
    const bar = toolbarRef.current;
    if (!bar || 'focusGroup' in HTMLElement.prototype) return;

    const getItems = () =>
      Array.from(bar.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));

    const items = getItems();
    items.forEach((btn, idx) => {
      btn.tabIndex = idx === 0 ? 0 : -1;
    });

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      const list = getItems();
      if (!target || !list.includes(target as HTMLButtonElement)) return;
      list.forEach((btn) => {
        btn.tabIndex = btn === target ? 0 : -1;
      });
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const list = getItems();
      const idx = list.indexOf(document.activeElement as HTMLButtonElement);
      if (idx === -1 || list.length === 0) return;

      const rtl = getComputedStyle(bar).direction === 'rtl';
      let nextIdx: number | null = null;

      if (event.key === 'ArrowRight') nextIdx = (idx + (rtl ? -1 : 1) + list.length) % list.length;
      else if (event.key === 'ArrowLeft')
        nextIdx = (idx + (rtl ? 1 : -1) + list.length) % list.length;
      else if (event.key === 'Home') nextIdx = 0;
      else if (event.key === 'End') nextIdx = list.length - 1;

      if (nextIdx !== null) {
        event.preventDefault();
        list[nextIdx]?.focus();
      }
    };

    bar.addEventListener('focusin', onFocusIn);
    bar.addEventListener('keydown', onKeyDown);
    return () => {
      bar.removeEventListener('focusin', onFocusIn);
      bar.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const keepSelection = (e: ReactMouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
  };

  const disabledActive = !activeFieldId;

  return (
    <div className={`no-print space-y-1.5 ${sticky ? 'sticky top-2 z-20' : ''}`.trim()}>
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label={ariaLabel}
        aria-controls={activeFieldId}
        {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
        className={`doc-toolbar ${compact ? 'doc-toolbar-compact' : ''}`.trim()}
      >
        <div role="group" aria-label="Gaya teks" className="doc-toolbar-group">
          <button
            type="button"
            className="doc-toolbar-btn"
            aria-label="Tebal (Ctrl+B)"
            title="Tebal (Ctrl+B)"
            aria-pressed={formatState.bold}
            aria-disabled={disabledActive || undefined}
            onMouseDown={keepSelection}
            onClick={() => !disabledActive && onCommand('bold')}
          >
            <TextB size={16} weight="bold" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="doc-toolbar-btn"
            aria-label="Miring (Ctrl+I)"
            title="Miring (Ctrl+I)"
            aria-pressed={formatState.italic}
            aria-disabled={disabledActive || undefined}
            onMouseDown={keepSelection}
            onClick={() => !disabledActive && onCommand('italic')}
          >
            <TextItalic size={16} weight="bold" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="doc-toolbar-btn"
            aria-label="Garis bawah (Ctrl+U)"
            title="Garis bawah (Ctrl+U)"
            aria-pressed={formatState.underline}
            aria-disabled={disabledActive || undefined}
            onMouseDown={keepSelection}
            onClick={() => !disabledActive && onCommand('underline')}
          >
            <TextUnderline size={16} weight="bold" aria-hidden="true" />
          </button>
        </div>

        <span role="separator" aria-orientation="vertical" className="doc-toolbar-sep" />

        <div role="group" aria-label="Daftar" className="doc-toolbar-group">
          <button
            type="button"
            className="doc-toolbar-btn"
            aria-label="Daftar poin"
            title="Daftar poin"
            aria-pressed={formatState.ul}
            aria-disabled={disabledActive || undefined}
            onMouseDown={keepSelection}
            onClick={() => !disabledActive && onCommand('ul')}
          >
            <ListBullets size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="doc-toolbar-btn"
            aria-label="Daftar bernomor"
            title="Daftar bernomor"
            aria-pressed={formatState.ol}
            aria-disabled={disabledActive || undefined}
            onMouseDown={keepSelection}
            onClick={() => !disabledActive && onCommand('ol')}
          >
            <ListNumbers size={17} aria-hidden="true" />
          </button>
        </div>

        <span role="separator" aria-orientation="vertical" className="doc-toolbar-sep" />

        <div role="group" aria-label="Perataan teks" className="doc-toolbar-group">
          <button
            type="button"
            className="doc-toolbar-btn"
            aria-label="Rata kiri"
            title="Rata kiri"
            aria-pressed={!disabledActive && formatState.align === 'left'}
            aria-disabled={disabledActive || undefined}
            onMouseDown={keepSelection}
            onClick={() => !disabledActive && onCommand('align-left')}
          >
            <TextAlignLeft size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="doc-toolbar-btn"
            aria-label="Rata tengah"
            title="Rata tengah"
            aria-pressed={!disabledActive && formatState.align === 'center'}
            aria-disabled={disabledActive || undefined}
            onMouseDown={keepSelection}
            onClick={() => !disabledActive && onCommand('align-center')}
          >
            <TextAlignCenter size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="doc-toolbar-btn"
            aria-label="Rata kanan"
            title="Rata kanan"
            aria-pressed={!disabledActive && formatState.align === 'right'}
            aria-disabled={disabledActive || undefined}
            onMouseDown={keepSelection}
            onClick={() => !disabledActive && onCommand('align-right')}
          >
            <TextAlignRight size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="doc-toolbar-btn"
            aria-label="Rata kanan-kiri (Justify)"
            title="Rata kanan-kiri (Justify)"
            aria-pressed={!disabledActive && formatState.align === 'justify'}
            aria-disabled={disabledActive || undefined}
            onMouseDown={keepSelection}
            onClick={() => !disabledActive && onCommand('align-justify')}
          >
            <TextAlignJustify size={16} aria-hidden="true" />
          </button>
        </div>

        <span role="separator" aria-orientation="vertical" className="doc-toolbar-sep" />

        <div role="group" aria-label="Perapihan otomatis" className="doc-toolbar-group sm:ml-auto">
          <button
            type="button"
            className="doc-toolbar-btn doc-toolbar-btn-labeled"
            aria-label={
              activeFieldLabel
                ? `Rapikan teks pada ${activeFieldLabel}`
                : 'Rapikan teks kolom aktif'
            }
            title="Rapikan spasi, tanda baca, dan daftar pada kolom aktif"
            aria-disabled={disabledActive || undefined}
            onMouseDown={keepSelection}
            onClick={() => !disabledActive && onTidyActive()}
          >
            <Sparkle size={15} weight="duotone" aria-hidden="true" />
            <span>Rapikan</span>
          </button>
          <button
            type="button"
            className="doc-toolbar-btn"
            aria-label="Bersihkan format teks kolom aktif"
            title="Bersihkan format (tebal/miring/rata) kolom aktif"
            aria-disabled={disabledActive || undefined}
            onMouseDown={keepSelection}
            onClick={() => !disabledActive && onClearActiveFormat()}
          >
            <Eraser size={16} aria-hidden="true" />
          </button>
          {onTidyAll ? (
            <button
              type="button"
              className="doc-toolbar-btn doc-toolbar-btn-labeled doc-toolbar-btn-accent"
              aria-label="Rapikan tulisan seluruh kolom"
              title="Rapikan seluruh kolom isi sekaligus (1 klik)"
              onMouseDown={keepSelection}
              onClick={onTidyAll}
            >
              <Sparkle size={15} weight="fill" aria-hidden="true" />
              <span>Rapikan Semua</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Live region di luar toolbar (aturan WAI-ARIA) + tombol Urungkan */}
      {!compact || feedbackMessage || canUndo ? (
        <div className="flex min-h-[18px] flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[var(--text-muted)]">
          <p role="status" className="truncate">
            {feedbackMessage ||
              (activeFieldLabel
                ? `Kolom aktif: ${activeFieldLabel}`
                : 'Klik salah satu kolom isian untuk memakai alat format tulisan.')}
          </p>
          {canUndo ? (
            <button
              type="button"
              onClick={onUndo}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              <ArrowCounterClockwise size={12} weight="bold" aria-hidden="true" />
              <span>Urungkan</span>
            </button>
          ) : null}
        </div>
      ) : (
        <p role="status" className="visually-hidden">
          {feedbackMessage}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bidang Isian Rich Text Lembar Dokumen                               */
/* ------------------------------------------------------------------ */

type DocRichFieldProps = {
  id: string;
  labelId: string;
  value: string;
  placeholder?: string;
  minRows?: number;
  onChange: (html: string) => void;
  onActivate: (el: HTMLElement) => void;
  onSelectionChange: (el: HTMLElement) => void;
  registerElement: (el: HTMLElement | null) => void;
};

export function DocRichField({
  id,
  labelId,
  value,
  placeholder,
  minRows = 3,
  onChange,
  onActivate,
  onSelectionChange,
  registerElement,
}: DocRichFieldProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string | null>(null);
  const [empty, setEmpty] = useState(() => !hasDocContent(value));

  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      editorRef.current = node;
      registerElement(node);
    },
    [registerElement],
  );

  // Sinkronkan nilai eksternal ke DOM dengan aman (native setHTML + fallback DOMPurify).
  // Lewati penulisan ulang bila isi DOM saat ini sudah ekuivalen agar kursor/seleksi tidak melompat.
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;

    const canonical = toDocHtml(value);
    setEmpty(!hasDocContent(canonical));

    if (lastEmittedRef.current === canonical) {
      return;
    }

    if (normalizeDocHtml(el.innerHTML) === canonical) {
      lastEmittedRef.current = canonical;
      return;
    }

    lastEmittedRef.current = canonical;
    void safeSetDocHTML(el, canonical);
  }, [value]);

  const emitCurrentHtml = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const normalized = normalizeDocHtml(el.innerHTML);
    lastEmittedRef.current = normalized;
    setEmpty(!hasDocContent(normalized));
    onChange(normalized);
  }, [onChange]);

  const handlePaste = (event: ReactClipboardEvent<HTMLDivElement>) => {
    const el = editorRef.current;
    if (!el) return;

    event.preventDefault();
    const rawHtml = event.clipboardData.getData('text/html');
    const rawText = event.clipboardData.getData('text/plain');

    const cleanHtml = rawHtml ? normalizeDocHtml(rawHtml) : plainTextToDocHtml(rawText);
    if (!cleanHtml) return;

    // Sisipkan fragmen bersih pada posisi kursor tanpa membawa gaya sampah Word/PDF
    try {
      const inserted = document.execCommand('insertHTML', false, cleanHtml);
      if (!inserted) {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          range.deleteContents();
          const tmp = document.createElement('div');
          void safeSetDocHTML(tmp, cleanHtml).then(() => {
            const frag = document.createDocumentFragment();
            while (tmp.firstChild) frag.append(tmp.firstChild);
            range.insertNode(frag);
            emitCurrentHtml();
          });
          return;
        }
      }
    } catch {
      el.append(document.createTextNode(rawText));
    }

    emitCurrentHtml();
    onSelectionChange(el);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const el = editorRef.current;
    if (!el) return;
    const mod = event.ctrlKey || event.metaKey;
    if (!mod) return;

    const key = event.key.toLowerCase();
    if (key === 'b' || key === 'i' || key === 'u') {
      event.preventDefault();
      applyEditorCommand(el, key === 'b' ? 'bold' : key === 'i' ? 'italic' : 'underline');
      emitCurrentHtml();
      onSelectionChange(el);
    }
  };

  const minHeightRem = Math.max(4.5, minRows * 1.55);

  return (
    <div
      ref={setRef}
      id={id}
      role="textbox"
      tabIndex={0}
      aria-multiline="true"
      aria-labelledby={labelId}
      contentEditable
      dir="auto"
      suppressContentEditableWarning
      data-empty={empty ? 'true' : undefined}
      data-placeholder={placeholder}
      style={{ minBlockSize: `${minHeightRem}rem` }}
      className="doc-rich-editor"
      onInput={() => {
        emitCurrentHtml();
        if (editorRef.current) onSelectionChange(editorRef.current);
      }}
      onFocus={() => {
        if (editorRef.current) {
          onActivate(editorRef.current);
          onSelectionChange(editorRef.current);
        }
      }}
      onKeyUp={() => {
        if (editorRef.current) onSelectionChange(editorRef.current);
      }}
      onMouseUp={() => {
        if (editorRef.current) onSelectionChange(editorRef.current);
      }}
      onPaste={handlePaste}
      onKeyDown={handleKeyDown}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Renderer Aman untuk Tampilan Cetak / PDF                            */
/* ------------------------------------------------------------------ */

export function RichDocContent({
  value,
  className = '',
  fallback = '',
}: {
  value: string | undefined | null;
  className?: string;
  fallback?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const empty = !hasDocContent(value);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || empty) return;
    let cancelled = false;
    void safeSetDocHTML(el, toDocHtml(value)).then(() => {
      if (!cancelled && containerRef.current === el) {
        enhanceDocReadView(el);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [value, empty]);

  if (empty) {
    return fallback ? <span className={className}>{fallback}</span> : null;
  }

  return <div ref={containerRef} dir="auto" className={`doc-rich-content ${className}`.trim()} />;
}

/* ------------------------------------------------------------------ */
/* Komponen Bidang Teks Kaya Mandiri (untuk form 1 kolom teks)         */
/* ------------------------------------------------------------------ */

type RichTextFieldProps = {
  label: string;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  rows?: number;
  required?: boolean;
  surface?: boolean;
  className?: string;
};

export function RichTextField({
  label,
  value,
  onChange,
  placeholder,
  rows = 3,
  required = false,
  surface = false,
  className = '',
}: RichTextFieldProps) {
  const uid = useId();
  const fieldId = `rtf-${uid}`;
  const labelId = `rtf-lbl-${uid}`;
  const editorElRef = useRef<HTMLElement | null>(null);
  const [formatState, setFormatState] = useState<DocFormatState>(DEFAULT_FORMAT_STATE);
  const [undoValue, setUndoValue] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const handleSel = () => {
      const el = editorElRef.current;
      if (el && document.activeElement === el) {
        setFormatState(queryEditorFormatState(el));
      }
    };
    document.addEventListener('selectionchange', handleSel);
    return () => document.removeEventListener('selectionchange', handleSel);
  }, []);

  const handleCommand = useCallback(
    (cmd: DocCommand) => {
      const el = editorElRef.current;
      if (!el) return;
      applyEditorCommand(el, cmd);
      const next = normalizeDocHtml(el.innerHTML);
      onChange(next);
      setFormatState(queryEditorFormatState(el));
    },
    [onChange],
  );

  const handleTidy = useCallback(() => {
    if (!hasDocContent(value)) {
      setFeedback('Kolom masih kosong.');
      return;
    }
    const next = tidyDocContent(value);
    if (next === value) {
      setFeedback('Tulisan sudah rapi.');
      return;
    }
    setUndoValue(value);
    onChange(next);
    setFeedback('Tulisan berhasil dirapikan.');
  }, [value, onChange]);

  const handleClear = useCallback(() => {
    if (!hasDocContent(value)) {
      setFeedback('Kolom masih kosong.');
      return;
    }
    const cleaned = stripFormattingKeepStructure(value);
    setUndoValue(value);
    onChange(cleaned);
    setFeedback('Format dibersihkan.');
  }, [value, onChange]);

  const handleUndo = useCallback(() => {
    if (undoValue === null) return;
    onChange(undoValue);
    setUndoValue(null);
    setFeedback('Perapihan dibatalkan.');
  }, [undoValue, onChange]);

  return (
    <div className={`form-field ${className}`.trim()}>
      <span
        id={labelId}
        onClick={() => editorElRef.current?.focus()}
        className="form-label cursor-pointer"
      >
        {label}
      </span>

      <div className={`doc-rich-box ${surface ? 'doc-rich-box-surface' : ''}`.trim()}>
        <DocFormatToolbar
          activeFieldId={fieldId}
          activeFieldLabel={label.replace(/\s*\*$/, '')}
          formatState={formatState}
          onCommand={handleCommand}
          onTidyActive={handleTidy}
          onClearActiveFormat={handleClear}
          feedbackMessage={feedback}
          canUndo={undoValue !== null}
          onUndo={handleUndo}
          sticky={false}
          compact
          ariaLabel={`Alat format tulisan ${label.replace(/\s*\*$/, '')}`}
        />
        <DocRichField
          id={fieldId}
          labelId={labelId}
          minRows={rows}
          value={value}
          placeholder={placeholder}
          onChange={onChange}
          onActivate={(el) => setFormatState(queryEditorFormatState(el))}
          onSelectionChange={(el) => setFormatState(queryEditorFormatState(el))}
          registerElement={(el) => {
            editorElRef.current = el;
          }}
        />
      </div>

      {/* Validasi required native agar submit form tetap memfokuskan editor bila kosong */}
      {required ? (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={hasDocContent(value) ? 'ok' : ''}
          onChange={() => {}}
          onInvalid={(e) => {
            e.currentTarget.setCustomValidity(`Kolom "${label.replace(/\s*\*$/, '')}" wajib diisi.`);
            editorElRef.current?.focus();
          }}
          onInput={(e) => e.currentTarget.setCustomValidity('')}
          className="sr-only"
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Hook Bersama untuk Modal/Form Multi-Kolom (ATP, KKTP, Bahan, LKPD)  */
/* ------------------------------------------------------------------ */

export function useRichMultiForm<K extends string>({
  keys,
  labels,
  getValue,
  applyValues,
  resetTrigger,
}: {
  keys: readonly K[];
  labels: Record<K, string>;
  getValue: (key: K) => string;
  applyValues: (patch: Partial<Record<K, string>>) => void;
  resetTrigger?: unknown;
}) {
  const [activeKey, setActiveKey] = useState<K | null>(null);
  const [formatState, setFormatState] = useState<DocFormatState>(DEFAULT_FORMAT_STATE);
  const [undoPatch, setUndoPatch] = useState<Partial<Record<K, string>> | null>(null);
  const [feedback, setFeedback] = useState('');
  const refs = useRef<Partial<Record<K, HTMLElement | null>>>({});

  const getValueRef = useRef(getValue);
  getValueRef.current = getValue;
  const applyValuesRef = useRef(applyValues);
  applyValuesRef.current = applyValues;

  useEffect(() => {
    setActiveKey(null);
    setFormatState(DEFAULT_FORMAT_STATE);
    setUndoPatch(null);
    setFeedback('');
  }, [resetTrigger]);

  useEffect(() => {
    if (!activeKey) return;
    const handleSel = () => {
      const el = refs.current[activeKey] ?? null;
      if (el && document.activeElement === el) {
        setFormatState(queryEditorFormatState(el));
      }
    };
    document.addEventListener('selectionchange', handleSel);
    return () => document.removeEventListener('selectionchange', handleSel);
  }, [activeKey]);

  const onCommand = useCallback(
    (cmd: DocCommand) => {
      if (!activeKey) return;
      const el = refs.current[activeKey];
      if (!el) return;
      applyEditorCommand(el, cmd);
      const nextHtml = normalizeDocHtml(el.innerHTML);
      applyValuesRef.current({ [activeKey]: nextHtml } as Partial<Record<K, string>>);
      setFormatState(queryEditorFormatState(el));
    },
    [activeKey],
  );

  const tidyField = useCallback(
    (key: K) => {
      const before = getValueRef.current(key) ?? '';
      const label = labels[key] ?? String(key);
      if (!hasDocContent(before)) {
        setFeedback(`Kolom "${label}" masih kosong.`);
        return;
      }
      const after = tidyDocContent(before);
      if (after === before) {
        setFeedback(`Tulisan pada "${label}" sudah rapi.`);
        return;
      }
      setUndoPatch({ [key]: before } as Partial<Record<K, string>>);
      applyValuesRef.current({ [key]: after } as Partial<Record<K, string>>);
      setFeedback(`Tulisan pada "${label}" berhasil dirapikan.`);
    },
    [labels],
  );

  const clearActiveFormat = useCallback(() => {
    if (!activeKey) return;
    const before = getValueRef.current(activeKey) ?? '';
    const label = labels[activeKey] ?? String(activeKey);
    if (!hasDocContent(before)) {
      setFeedback(`Kolom "${label}" masih kosong.`);
      return;
    }
    const cleaned = stripFormattingKeepStructure(before);
    setUndoPatch({ [activeKey]: before } as Partial<Record<K, string>>);
    applyValuesRef.current({ [activeKey]: cleaned } as Partial<Record<K, string>>);
    setFeedback(`Format pada "${label}" dibersihkan.`);
  }, [activeKey, labels]);

  const tidyAll = useCallback(() => {
    const prevSnapshot: Partial<Record<K, string>> = {};
    const nextPatch: Partial<Record<K, string>> = {};
    let changed = 0;

    for (const key of keys) {
      const before = getValueRef.current(key) ?? '';
      if (!hasDocContent(before)) continue;
      const after = tidyDocContent(before);
      if (after !== before) {
        prevSnapshot[key] = before;
        nextPatch[key] = after;
        changed += 1;
      }
    }

    if (changed === 0) {
      setFeedback('Seluruh kolom tulisan sudah rapi.');
      return;
    }

    setUndoPatch(prevSnapshot);
    applyValuesRef.current(nextPatch);
    setFeedback(`${changed} kolom tulisan berhasil dirapikan otomatis.`);
  }, [keys]);

  const undo = useCallback(() => {
    if (!undoPatch) return;
    applyValuesRef.current(undoPatch);
    setUndoPatch(null);
    setFeedback('Perapihan otomatis dibatalkan.');
  }, [undoPatch]);

  return {
    activeKey,
    activeFieldLabel: activeKey ? labels[activeKey] : undefined,
    formatState,
    feedback,
    canUndo: undoPatch !== null,
    onCommand,
    tidyField,
    tidyActive: () => {
      if (activeKey) tidyField(activeKey);
    },
    clearActiveFormat,
    tidyAll,
    undo,
    bindField: (key: K) => ({
      onActivate: (el: HTMLElement) => {
        setActiveKey(key);
        setFormatState(queryEditorFormatState(el));
      },
      onSelectionChange: (el: HTMLElement) => {
        setActiveKey(key);
        setFormatState(queryEditorFormatState(el));
      },
      registerElement: (el: HTMLElement | null) => {
        refs.current[key] = el;
      },
      focus: () => refs.current[key]?.focus(),
    }),
  };
}

