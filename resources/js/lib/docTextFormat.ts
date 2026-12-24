import { safeHttpUrl } from '@madrasah/shared';

/**
 * Utilitas format, sanitasi HTML, konversi teks lama, dan perapihan otomatis
 * untuk lembar dokumen Modul Ajar.
 */

export const DOC_ALLOWED_ELEMENTS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'ul',
  'ol',
  'li',
] as const;

export const DOC_ALLOWED_ATTRS = ['class'] as const;

export type DocAlignment = 'left' | 'center' | 'right' | 'justify';

const ALLOWED_ALIGN_CLASSES = new Set<string>([
  'doc-align-left',
  'doc-align-center',
  'doc-align-right',
  'doc-align-justify',
]);

const HTML_TAG_RE = /<\/?(?:p|div|ul|ol|li|strong|b|em|i|u|br|span|h[1-6])\b[^>]*>/i;

const BULLET_PREFIX_RE = /^(?:[-*•▪◦●‣–—]\s+|o\s+(?=[A-Za-zÀ-ÿ]))/;
const NUMBER_PREFIX_RE = /^\d{1,3}[.)]\s+/;
const SUB_LETTER_PREFIX_RE = /^[a-z][.)]\s+/;

const ABBREVIATIONS_NO_CAP = new Set([
  'dkk',
  'dll',
  'dsb',
  'dst',
  'hlm',
  'hal',
  'no',
  'mis',
  'cth',
  'dr',
  'drs',
  'dra',
  'prof',
  'ust',
  'kh',
  'hj',
  'h',
  's',
  'm',
  'qs',
  'hr',
  'saw',
  'swt',
  'ra',
  'as',
  'al',
  'st',
  'jl',
  'kp',
  'rt',
  'rw',
  'kec',
  'kab',
  'prov',
  'tgl',
  'thn',
  'jp',
  'sd',
  's.d',
]);

type SanitizerElement = HTMLElement & {
  setHTML?: (
    html: string,
    options?: {
      sanitizer?: {
        elements?: readonly string[];
        attributes?: readonly string[];
      };
    },
  ) => void;
};

let domPurifyPromise: Promise<(typeof import('dompurify'))['default']> | null = null;

function loadDOMPurify() {
  domPurifyPromise ??= import('dompurify').then((mod) => mod.default ?? mod);
  return domPurifyPromise;
}

/**
 * Menyisipkan HTML dokumen secara aman ke elemen DOM.
 * Menggunakan native Sanitizer API (`Element.prototype.setHTML`) bila tersedia,
 * dengan fallback lazy-load DOMPurify (code-split) pada browser lain.
 */
export async function safeSetDocHTML(el: HTMLElement, rawHtml: string): Promise<void> {
  const html = normalizeDocHtml(rawHtml);
  const sanitizerEl = el as SanitizerElement;

  if ('setHTML' in Element.prototype && typeof sanitizerEl.setHTML === 'function') {
    sanitizerEl.setHTML(html, {
      sanitizer: {
        elements: [...DOC_ALLOWED_ELEMENTS],
        attributes: [...DOC_ALLOWED_ATTRS],
      },
    });
    return;
  }

  const DOMPurify = await loadDOMPurify();
  el.innerHTML = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [...DOC_ALLOWED_ELEMENTS, '#text'],
    ALLOWED_ATTR: [...DOC_ALLOWED_ATTRS],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    KEEP_CONTENT: false,
  });
}

export function isFormattedDocHtml(value: string): boolean {
  return HTML_TAG_RE.test(value);
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/**
 * Mengekstrak teks polos dari nilai dokumen (HTML maupun teks biasa) untuk
 * cek keterisian kolom atau pencarian.
 */
export function extractPlainText(value: string): string {
  if (!value) return '';
  if (!isFormattedDocHtml(value)) return value.trim();

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(`<body>${value}</body>`, 'text/html');
    return (doc.body.textContent ?? '').replaceAll('\u00A0', ' ').trim();
  }

  return value
    .replace(/<[^>]+>/g, ' ')
    .replaceAll('&nbsp;', ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasDocContent(value: string | undefined | null): boolean {
  return extractPlainText(String(value ?? '')).length > 0;
}

/**
 * Mengonversi teks polos (mis. data lama atau salinan teks biasa) menjadi
 * HTML terstruktur (<p>, <ul>, <ol>) dengan aman.
 */
export function plainTextToDocHtml(text: string): string {
  const normalized = text
    .replace(/\r\n?/g, '\n')
    .replaceAll('\u00A0', ' ')
    .replace(/[\u200B\uFEFF]/g, '');

  if (!normalized.trim()) return '';

  const rawLines = normalized.split('\n');
  const out: string[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let listItems: string[] = [];
  let paraLines: string[] = [];

  const flushList = () => {
    if (!listType || listItems.length === 0) return;
    out.push(`<${listType}>${listItems.map((li) => `<li>${li}</li>`).join('')}</${listType}>`);
    listType = null;
    listItems = [];
  };

  const flushPara = () => {
    if (paraLines.length === 0) return;
    out.push(`<p>${paraLines.join('<br>')}</p>`);
    paraLines = [];
  };

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      flushPara();
      continue;
    }

    if (BULLET_PREFIX_RE.test(line)) {
      flushPara();
      if (listType !== 'ul') {
        flushList();
        listType = 'ul';
      }
      listItems.push(escapeHtml(line.replace(BULLET_PREFIX_RE, '').trim()));
      continue;
    }

    if (NUMBER_PREFIX_RE.test(line)) {
      flushPara();
      if (listType !== 'ol') {
        flushList();
        listType = 'ol';
      }
      listItems.push(escapeHtml(line.replace(NUMBER_PREFIX_RE, '').trim()));
      continue;
    }

    flushList();
    paraLines.push(escapeHtml(line));
  }

  flushList();
  flushPara();

  return out.join('');
}

function detectAlignmentClass(el: Element): string | null {
  for (const cls of Array.from(el.classList)) {
    if (ALLOWED_ALIGN_CLASSES.has(cls)) return cls;
  }

  const alignAttr = (el.getAttribute('align') ?? '').trim().toLowerCase();
  if (alignAttr === 'left' || alignAttr === 'center' || alignAttr === 'right' || alignAttr === 'justify') {
    return alignAttr === 'left' ? null : `doc-align-${alignAttr}`;
  }

  const styleAttr = el.getAttribute('style') ?? '';
  const match = styleAttr.match(/text-align\s*:\s*(left|center|right|justify)/i);
  if (match) {
    const val = match[1].toLowerCase();
    return val === 'left' ? null : `doc-align-${val}`;
  }

  return null;
}

function serializeCleanInline(node: Node, outDoc: Document): Node[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = (node.textContent ?? '').replace(/[\u200B\uFEFF]/g, '');
    return text ? [outDoc.createTextNode(text)] : [];
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  // Drop unsafe / non-content subtrees completely
  if (
    tag === 'script' ||
    tag === 'style' ||
    tag === 'iframe' ||
    tag === 'object' ||
    tag === 'embed' ||
    tag === 'meta' ||
    tag === 'link' ||
    tag === 'title' ||
    tag === 'xml' ||
    tag === 'svg'
  ) {
    return [];
  }

  if (tag === 'br') {
    return [outDoc.createElement('br')];
  }

  const children: Node[] = [];
  for (const child of Array.from(el.childNodes)) {
    children.push(...serializeCleanInline(child, outDoc));
  }

  // Check inline formatting tags or Word/Google Docs inline styles
  const styleAttr = el.getAttribute('style') ?? '';
  const isBold =
    tag === 'strong' ||
    tag === 'b' ||
    /font-weight\s*:\s*(?:bold|[6-9]00)/i.test(styleAttr);
  const isItalic =
    tag === 'em' ||
    tag === 'i' ||
    /font-style\s*:\s*italic/i.test(styleAttr);
  const isUnderline =
    tag === 'u' ||
    /text-decoration(?:-line)?\s*:[^;]*underline/i.test(styleAttr);

  if (children.length === 0) return [];

  let wrapped: Node[] = children;
  if (isUnderline) {
    const u = outDoc.createElement('u');
    u.append(...wrapped);
    wrapped = [u];
  }
  if (isItalic) {
    const em = outDoc.createElement('em');
    em.append(...wrapped);
    wrapped = [em];
  }
  if (isBold) {
    const strong = outDoc.createElement('strong');
    strong.append(...wrapped);
    wrapped = [strong];
  }

  return wrapped;
}

function appendCleanBlocks(parent: Element, target: HTMLElement, outDoc: Document): void {
  let pendingInline: Node[] = [];

  const flushInlineAsParagraph = (alignClass?: string | null) => {
    if (pendingInline.length === 0) return;
    const p = outDoc.createElement('p');
    if (alignClass) p.className = alignClass;
    p.append(...pendingInline);
    pendingInline = [];
    // Keep non-empty paragraphs (either text or meaningful break)
    const text = (p.textContent ?? '').replaceAll('\u00A0', ' ').trim();
    if (text.length > 0) {
      target.append(p);
    }
  };

  for (const child of Array.from(parent.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const txt = (child.textContent ?? '').replace(/[\u200B\uFEFF]/g, '');
      if (txt.trim() || pendingInline.length > 0) {
        pendingInline.push(outDoc.createTextNode(txt));
      }
      continue;
    }

    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const el = child as Element;
    const tag = el.tagName.toLowerCase();

    if (
      tag === 'script' ||
      tag === 'style' ||
      tag === 'iframe' ||
      tag === 'object' ||
      tag === 'embed' ||
      tag === 'meta' ||
      tag === 'link' ||
      tag === 'title' ||
      tag === 'xml' ||
      tag === 'svg'
    ) {
      continue;
    }

    if (tag === 'ul' || tag === 'ol') {
      flushInlineAsParagraph();
      const listEl = outDoc.createElement(tag);
      const listAlign = detectAlignmentClass(el);
      if (listAlign) listEl.className = listAlign;

      for (const liNode of Array.from(el.children)) {
        if (liNode.tagName.toLowerCase() !== 'li') continue;
        const li = outDoc.createElement('li');
        const liAlign = detectAlignmentClass(liNode);
        if (liAlign) li.className = liAlign;
        for (const grand of Array.from(liNode.childNodes)) {
          li.append(...serializeCleanInline(grand, outDoc));
        }
        const txt = (li.textContent ?? '').replaceAll('\u00A0', ' ').trim();
        if (txt.length > 0) {
          listEl.append(li);
        }
      }
      if (listEl.children.length > 0) {
        target.append(listEl);
      }
      continue;
    }

    if (
      tag === 'p' ||
      tag === 'div' ||
      tag === 'section' ||
      tag === 'article' ||
      tag === 'blockquote' ||
      /^h[1-6]$/.test(tag)
    ) {
      flushInlineAsParagraph();

      // If this container wraps nested block elements (e.g. divs/lists from Word), recurse.
      const hasNestedBlocks = Array.from(el.children).some((c) =>
        /^(?:p|div|ul|ol|section|article|blockquote|h[1-6]|table|tr)$/i.test(c.tagName),
      );
      if (hasNestedBlocks) {
        appendCleanBlocks(el, target, outDoc);
        continue;
      }

      const p = outDoc.createElement('p');
      const alignClass = detectAlignmentClass(el);
      if (alignClass) p.className = alignClass;

      const isHeading = /^h[1-6]$/.test(tag);
      const inlineNodes: Node[] = [];
      for (const grand of Array.from(el.childNodes)) {
        inlineNodes.push(...serializeCleanInline(grand, outDoc));
      }

      if (isHeading && inlineNodes.length > 0) {
        const strong = outDoc.createElement('strong');
        strong.append(...inlineNodes);
        p.append(strong);
      } else {
        p.append(...inlineNodes);
      }

      const txt = (p.textContent ?? '').replaceAll('\u00A0', ' ').trim();
      if (txt.length > 0) {
        target.append(p);
      }
      continue;
    }

    if (tag === 'table' || tag === 'tbody' || tag === 'thead' || tag === 'tfoot') {
      flushInlineAsParagraph();
      const rows = el.querySelectorAll('tr');
      rows.forEach((tr) => {
        const cells = Array.from(tr.children)
          .map((cell) => (cell.textContent ?? '').replace(/\s+/g, ' ').trim())
          .filter(Boolean);
        if (cells.length > 0) {
          const p = outDoc.createElement('p');
          p.textContent = cells.join(' — ');
          target.append(p);
        }
      });
      continue;
    }

    // Inline element at top level
    pendingInline.push(...serializeCleanInline(el, outDoc));
  }

  flushInlineAsParagraph();
}

/**
 * Menormalkan & membersihkan HTML dari editor atau clipboard (Word/PDF/Google Docs)
 * agar hanya menyisakan tag aman dan kelas perataan yang diizinkan.
 */
export function normalizeDocHtml(rawHtml: string): string {
  if (!rawHtml || !rawHtml.trim()) return '';

  if (typeof DOMParser === 'undefined') {
    return isFormattedDocHtml(rawHtml) ? rawHtml.trim() : plainTextToDocHtml(rawHtml);
  }

  const parser = new DOMParser();
  const parsed = parser.parseFromString(`<body>${rawHtml}</body>`, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const container = outDoc.createElement('div');

  appendCleanBlocks(parsed.body, container, outDoc);
  return container.innerHTML;
}

/**
 * Mengubah nilai tersimpan (baik teks polos lama maupun HTML baru) menjadi
 * HTML kanonis siap tampil di editor atau cetakan.
 */
export function toDocHtml(value: string | undefined | null): string {
  const raw = String(value ?? '');
  if (!raw.trim()) return '';
  return isFormattedDocHtml(raw) ? normalizeDocHtml(raw) : plainTextToDocHtml(raw);
}

/* ------------------------------------------------------------------ */
/* Mesin Auto-Tidy ("Rapikan Tulisan Otomatis")                        */
/* ------------------------------------------------------------------ */

function tidySentenceText(text: string): string {
  let out = text
    .replaceAll('\u00A0', ' ')
    .replace(/[\u200B\uFEFF]/g, '')
    .replace(/[\t ]+/g, ' ');

  // Hapus spasi sebelum tanda baca penutup & setelah kurung buka
  out = out.replace(/ +([,.;:?!)\]])/g, '$1');
  out = out.replace(/([(\[]) +/g, '$1');

  // Pastikan ada 1 spasi setelah koma, titik koma, tanda seru, tanda tanya sebelum huruf/kurung buka
  out = out.replace(/([,;?!])(?=[A-Za-zÀ-ÿ\u0600-\u06FF(])/g, '$1 ');

  // Spasi setelah titik dua jika bukan format waktu (07:30) atau URL (https://)
  out = out.replace(/:(?=[A-Za-zÀ-ÿ\u0600-\u06FF(])/g, (match, offset: number, full: string) => {
    const after = full.slice(offset + 1, offset + 3);
    if (after === '//') return match;
    return ': ';
  });

  // Kapitalkan huruf Latin setelah . ? ! jika bukan singkatan atau gelar bertitik (mis. S.Ag., M.Pd.)
  out = out.replace(
    /([A-Za-zÀ-ÿ0-9.]+)?([.?!])\s+([a-z])/g,
    (full, prevWord: string | undefined, punct: string, nextChar: string) => {
      if (punct === '.' && prevWord) {
        const lower = prevWord.toLowerCase();
        if (lower.length === 1 || lower.includes('.') || ABBREVIATIONS_NO_CAP.has(lower)) {
          return full;
        }
      }
      return `${prevWord ?? ''}${punct} ${nextChar.toUpperCase()}`;
    },
  );

  return out;
}

function tidyElementTextNodes(el: HTMLElement): void {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    textNodes.push(current as Text);
    current = walker.nextNode();
  }

  for (const node of textNodes) {
    const raw = node.nodeValue ?? '';
    if (!raw) continue;
    node.nodeValue = tidySentenceText(raw);
  }

  // Trim spasi di awal & akhir blok
  if (textNodes.length > 0) {
    const first = textNodes[0];
    first.nodeValue = (first.nodeValue ?? '').replace(/^\s+/, '');
    const last = textNodes[textNodes.length - 1];
    last.nodeValue = (last.nodeValue ?? '').replace(/\s+$/, '');
  }

  // Kapitalkan huruf Latin pertama pada awal blok (lewati URL & teks Arab)
  const fullPlain = (el.textContent ?? '').trim();
  if (fullPlain && !/^(?:https?:\/\/|www\.)/i.test(fullPlain)) {
    for (const node of textNodes) {
      const val = node.nodeValue ?? '';
      if (!val.trim()) continue;
      const firstNonSpaceIdx = val.search(/\S/);
      if (firstNonSpaceIdx >= 0) {
        const ch = val[firstNonSpaceIdx];
        if (ch >= 'a' && ch <= 'z') {
          node.nodeValue =
            val.slice(0, firstNonSpaceIdx) +
            ch.toUpperCase() +
            val.slice(firstNonSpaceIdx + 1);
        }
      }
      break;
    }
  }
}

function stripLeadingRegexFromElement(el: HTMLElement, regex: RegExp): boolean {
  const fullText = (el.textContent ?? '').trimStart();
  const match = fullText.match(regex);
  if (!match) return false;

  let toRemove = match[0].length;
  // Also strip any leading whitespace before the prefix
  const rawLeadingSpaces = (el.textContent ?? '').length - fullText.length;
  toRemove += rawLeadingSpaces;

  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode() as Text | null;
  while (node && toRemove > 0) {
    const val = node.nodeValue ?? '';
    if (val.length <= toRemove) {
      toRemove -= val.length;
      node.nodeValue = '';
    } else {
      node.nodeValue = val.slice(toRemove);
      toRemove = 0;
    }
    node = walker.nextNode() as Text | null;
  }

  return true;
}

function splitParagraphByBr(p: HTMLElement, outDoc: Document): HTMLElement[] {
  const alignClass = detectAlignmentClass(p);
  const parts: Node[][] = [[]];

  for (const child of Array.from(p.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE && (child as Element).tagName.toLowerCase() === 'br') {
      parts.push([]);
    } else {
      parts[parts.length - 1].push(child.cloneNode(true));
    }
  }

  const lines = parts
    .map((nodes) => {
      const seg = outDoc.createElement('p');
      if (alignClass) seg.className = alignClass;
      seg.append(...nodes);
      return seg;
    })
    .filter((seg) => (seg.textContent ?? '').replaceAll('\u00A0', ' ').trim().length > 0);

  if (lines.length <= 1) return lines;

  // Gabungkan baris terpotong akibat copy-paste PDF (baris sebelumnya panjang tanpa tanda baca akhir,
  // baris berikutnya mulai huruf kecil dan bukan daftar/poin)
  const merged: HTMLElement[] = [lines[0]];
  for (let i = 1; i < lines.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = lines[i];
    const prevText = (prev.textContent ?? '').trim();
    const currText = (curr.textContent ?? '').trim();

    const currIsList =
      BULLET_PREFIX_RE.test(currText) ||
      NUMBER_PREFIX_RE.test(currText) ||
      SUB_LETTER_PREFIX_RE.test(currText);
    const prevEndsSentence = /[.?!:;]$/.test(prevText);
    const currStartsLower = /^[a-z]/.test(currText);

    if (!currIsList && !prevEndsSentence && prevText.length >= 35 && currStartsLower) {
      prev.append(outDoc.createTextNode(' '));
      while (curr.firstChild) {
        prev.append(curr.firstChild);
      }
    } else {
      merged.push(curr);
    }
  }

  return merged;
}

function removeEmptyInlineTags(root: HTMLElement): void {
  const inlineSelectors = 'strong, b, em, i, u';
  let changed = true;
  while (changed) {
    changed = false;
    root.querySelectorAll(inlineSelectors).forEach((el) => {
      if ((el.textContent ?? '') === '' && el.querySelector('br') === null) {
        el.remove();
        changed = true;
      }
    });
  }
}

/**
 * Merapikan tulisan secara otomatis dalam 1 klik:
 * - Memperbaiki spasi ganda, tanda baca, dan baris kosong berlebih
 * - Menyambung potongan baris PDF yang terputus di tengah kalimat
 * - Menyeragamkan daftar poin (•/-/*) menjadi <ul> dan penomoran (1./2)) menjadi <ol>
 * - Merapikan kapitalisasi awal kalimat/poin tanpa merusak teks Arab atau singkatan
 * - Mempertahankan format Tebal, Miring, Garis Bawah, dan Perataan teks
 */
export function tidyDocContent(value: string): string {
  const baseHtml = toDocHtml(value);
  if (!baseHtml) return '';

  if (typeof DOMParser === 'undefined') {
    return baseHtml;
  }

  const parser = new DOMParser();
  const parsed = parser.parseFromString(`<body>${baseHtml}</body>`, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const result = outDoc.createElement('div');

  // Step 1: Kumpulkan blok terpecah per baris <br>
  const blocks: HTMLElement[] = [];
  for (const child of Array.from(parsed.body.children)) {
    const tag = child.tagName.toLowerCase();
    if (tag === 'p') {
      blocks.push(...splitParagraphByBr(child as HTMLElement, outDoc));
    } else if (tag === 'ul' || tag === 'ol') {
      const listClone = outDoc.importNode(child, true) as HTMLElement;
      blocks.push(listClone);
    }
  }

  // Step 2: Konversi paragraf berawalan bullet/nomor menjadi <ul>/<ol> dan rapikan teks
  let activeList: HTMLUListElement | HTMLOListElement | null = null;
  let activeListTag: 'ul' | 'ol' | null = null;

  const closeActiveList = () => {
    if (activeList && activeList.children.length > 0) {
      result.append(activeList);
    }
    activeList = null;
    activeListTag = null;
  };

  for (const block of blocks) {
    const tag = block.tagName.toLowerCase();

    if (tag === 'ul' || tag === 'ol') {
      if (activeListTag !== tag) {
        closeActiveList();
        activeList = outDoc.createElement(tag) as HTMLUListElement | HTMLOListElement;
        activeListTag = tag;
      }
      const prefixRe = tag === 'ul' ? BULLET_PREFIX_RE : NUMBER_PREFIX_RE;
      for (const li of Array.from(block.children)) {
        if (li.tagName.toLowerCase() !== 'li') continue;
        const cleanLi = outDoc.importNode(li, true) as HTMLElement;
        stripLeadingRegexFromElement(cleanLi, prefixRe);
        tidyElementTextNodes(cleanLi);
        removeEmptyInlineTags(cleanLi);
        if ((cleanLi.textContent ?? '').trim()) {
          activeList!.append(cleanLi);
        }
      }
      continue;
    }

    // Paragraf biasa: cek apakah sebenarnya item daftar bullet atau nomor
    const rawText = (block.textContent ?? '').replaceAll('\u00A0', ' ').trim();
    if (!rawText) continue;

    if (BULLET_PREFIX_RE.test(rawText)) {
      if (activeListTag !== 'ul') {
        closeActiveList();
        activeList = outDoc.createElement('ul');
        activeListTag = 'ul';
      }
      const li = outDoc.createElement('li');
      const alignClass = detectAlignmentClass(block);
      if (alignClass) li.className = alignClass;
      while (block.firstChild) li.append(block.firstChild);
      stripLeadingRegexFromElement(li, BULLET_PREFIX_RE);
      tidyElementTextNodes(li);
      removeEmptyInlineTags(li);
      if ((li.textContent ?? '').trim()) {
        activeList!.append(li);
      }
      continue;
    }

    if (NUMBER_PREFIX_RE.test(rawText)) {
      if (activeListTag !== 'ol') {
        closeActiveList();
        activeList = outDoc.createElement('ol');
        activeListTag = 'ol';
      }
      const li = outDoc.createElement('li');
      const alignClass = detectAlignmentClass(block);
      if (alignClass) li.className = alignClass;
      while (block.firstChild) li.append(block.firstChild);
      stripLeadingRegexFromElement(li, NUMBER_PREFIX_RE);
      tidyElementTextNodes(li);
      removeEmptyInlineTags(li);
      if ((li.textContent ?? '').trim()) {
        activeList!.append(li);
      }
      continue;
    }

    closeActiveList();
    tidyElementTextNodes(block);
    removeEmptyInlineTags(block);
    if ((block.textContent ?? '').trim()) {
      result.append(block);
    }
  }

  closeActiveList();
  return result.innerHTML;
}

/**
 * Menghapus semua format inline (tebal/miring/garis bawah) & perataan,
 * tetapi tetap mempertahankan struktur paragraf dan daftar yang rapi.
 */
export function stripFormattingKeepStructure(value: string): string {
  const baseHtml = toDocHtml(value);
  if (!baseHtml || typeof DOMParser === 'undefined') return baseHtml;

  const parser = new DOMParser();
  const parsed = parser.parseFromString(`<body>${baseHtml}</body>`, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const result = outDoc.createElement('div');

  for (const child of Array.from(parsed.body.children)) {
    const tag = child.tagName.toLowerCase();
    if (tag === 'ul' || tag === 'ol') {
      const list = outDoc.createElement(tag);
      for (const li of Array.from(child.children)) {
        const text = (li.textContent ?? '').replaceAll('\u00A0', ' ').trim();
        if (!text) continue;
        const cleanLi = outDoc.createElement('li');
        cleanLi.textContent = text;
        list.append(cleanLi);
      }
      if (list.children.length > 0) result.append(list);
    } else {
      const text = (child.textContent ?? '').replaceAll('\u00A0', ' ').trim();
      if (!text) continue;
      const p = outDoc.createElement('p');
      p.textContent = text;
      result.append(p);
    }
  }

  return result.innerHTML;
}

const DOC_READ_URL_RE = /(https?:\/\/[^\s<>"']+|\/api\/uploads\/(?:foto|dokumen)\/[a-zA-Z0-9_.-]+)/gi;

const DOC_SUBHEADING_RE =
  /^(?:PERTEMUAN\s+\d+(?:\s*(?:&|-|s\.d\.?)\s*\d+)?(?:\s*\([^)]+\))?|KEGIATAN\s+(?:PENDAHULUAN|INTI|PENUTUP)(?:\s*\([^)]+\))?|ASESMEN\s+(?:DIAGNOSTIK|FORMATIF|SUMATIF)(?:\s*\([^)]+\))?|PRAKTIK\s+PEDAGOGIK|KEMITRAAN\s+PEMBELAJARAN|LINGKUNGAN\s+BELAJAR|PEMANFAATAN\s+DIGITAL|(?:Capaian Pembelajaran(?:\s*\(CP\))?|Tujuan Pembelajaran|Indikator Ketercapaian Tujuan Pembelajaran(?:\s*\(IKTP\))?|Dimensi Profil Lulusan|Tema Kurikulum Berbasis Cinta(?:\s*\(KBC\))?|Ringkasan Materi Pokok(?:\s*\([^)]+\))?|Refleksi\s+(?:Peserta Didik|Pendidik|Guru)(?:\s*\([^)]+\))?|Karakteristik Materi Pelajaran|Jenis Pengetahuan yang Akan Dicapai|Topik Pembelajaran Kontekstual|Lintas Disiplin Ilmu|Iklim\/Budaya Madrasah|Kebutuhan Belajar)\s*:?)$/i;

function trimMatchedUrl(raw: string): { url: string; trailing: string } {
  let url = raw;
  let trailing = '';

  while (url.length > 0) {
    const last = url[url.length - 1];
    if (last === '.' || last === ',' || last === ';' || last === '!' || last === '?' || last === ']' || last === '}') {
      trailing = last + trailing;
      url = url.slice(0, -1);
      continue;
    }
    if (last === ')') {
      const openCount = (url.match(/\(/g) ?? []).length;
      const closeCount = (url.match(/\)/g) ?? []).length;
      if (closeCount > openCount) {
        trailing = last + trailing;
        url = url.slice(0, -1);
        continue;
      }
    }
    break;
  }

  return { url, trailing };
}

function linkifyTextNode(doc: Document, textNode: Text): boolean {
  const value = textNode.nodeValue ?? '';
  DOC_READ_URL_RE.lastIndex = 0;
  let match = DOC_READ_URL_RE.exec(value);
  if (!match) return false;

  const frag = doc.createDocumentFragment();
  let lastIndex = 0;
  let replaced = false;

  while (match) {
    const rawCandidate = match[0];
    const start = match.index;
    const { url, trailing } = trimMatchedUrl(rawCandidate);
    const valid = safeHttpUrl(url);

    if (valid) {
      if (start > lastIndex) {
        frag.append(doc.createTextNode(value.slice(lastIndex, start)));
      }
      const anchor = doc.createElement('a');
      anchor.href = valid;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.className = 'doc-inline-link';
      anchor.textContent = url;
      frag.append(anchor);
      if (trailing) {
        frag.append(doc.createTextNode(trailing));
      }
      replaced = true;
    } else {
      frag.append(doc.createTextNode(value.slice(lastIndex, start + rawCandidate.length)));
    }

    lastIndex = start + rawCandidate.length;
    match = DOC_READ_URL_RE.exec(value);
  }

  if (!replaced) return false;
  if (lastIndex < value.length) {
    frag.append(doc.createTextNode(value.slice(lastIndex)));
  }
  textNode.parentNode?.replaceChild(frag, textNode);
  return true;
}

/**
 * Penyempurna tampilan baca (hanya pada DOM view/cetak, tidak mengubah nilai tersimpan):
 * - Mengubah URL http(s) & /api/uploads/... menjadi tautan aktif yang aman
 * - Menandai baris sub-judul pertemuan/bagian agar lebih mudah dipindai
 */
export function enhanceDocReadView(container: HTMLElement): void {
  const doc = container.ownerDocument;

  for (const p of Array.from(container.querySelectorAll<HTMLParagraphElement>('p'))) {
    for (const child of Array.from(p.childNodes)) {
      if (child.nodeType !== Node.TEXT_NODE) continue;
      const prevOk = !child.previousSibling || child.previousSibling.nodeName === 'BR';
      const nextOk = !child.nextSibling || child.nextSibling.nodeName === 'BR';
      if (!prevOk || !nextOk) continue;

      const text = (child.nodeValue ?? '').trim();
      if (!text || !DOC_SUBHEADING_RE.test(text)) continue;

      const strong = doc.createElement('strong');
      strong.className = 'doc-subheading';
      strong.textContent = text;
      p.replaceChild(strong, child);
    }
  }

  const walker = doc.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const targets: Text[] = [];
  let node = walker.nextNode();
  while (node) {
    const parentEl = node.parentElement;
    if (parentEl && !parentEl.closest('a')) {
      targets.push(node as Text);
    }
    node = walker.nextNode();
  }
  for (const textNode of targets) {
    linkifyTextNode(doc, textNode);
  }
}
