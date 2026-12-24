import { Link as LinkIcon, PencilSimple, Printer } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { safeHttpUrl } from '@madrasah/shared';
import { hasDocContent } from '../lib/docTextFormat';
import { RichDocContent } from './DocRichEditor';
import { ModalDialog } from './ModalDialog';

export interface PreviewField {
  label: string;
  value?: string | number | null;
  rich?: boolean;
  href?: string | null;
}

export interface PreviewSection {
  title?: string;
  fields: PreviewField[];
}

interface DocPreviewModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  sections?: PreviewSection[];
  extraContent?: ReactNode;
  onEdit?: () => void;
  onPrint?: () => void;
  size?: 'md' | 'lg';
}

export function DocPreviewModal({
  open,
  onClose,
  title,
  subtitle,
  sections = [],
  extraContent,
  onEdit,
  onPrint,
  size = 'lg',
}: DocPreviewModalProps) {
  const handlePrint = () => {
    if (!onPrint) return;
    onClose();
    window.setTimeout(() => {
      onPrint();
    }, 120);
  };

  const handleEdit = () => {
    if (!onEdit) return;
    onClose();
    onEdit();
  };

  return (
    <ModalDialog open={open} onClose={onClose} size={size} title={title}>
      <div className="space-y-4">
        {subtitle ? (
          <p className="text-sm font-medium text-[var(--text-muted)]">{subtitle}</p>
        ) : null}

        {sections.map((section, sIdx) => {
          const visibleFields = section.fields.filter((f) => {
            if (f.href) return true;
            if (f.rich) return hasDocContent(String(f.value ?? ''));
            return f.value !== undefined && f.value !== null && String(f.value).trim() !== '';
          });

          if (visibleFields.length === 0) return null;

          return (
            <section
              key={section.title ?? sIdx}
              className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4"
            >
              {section.title ? (
                <h2 className="border-b border-[var(--border-subtle)] pb-2 text-xs font-bold uppercase tracking-wide text-[var(--text)]">
                  {section.title}
                </h2>
              ) : null}
              <dl className="space-y-3">
                {visibleFields.map((field) => {
                  const safeUrl = field.href ? safeHttpUrl(field.href) : null;
                  return (
                    <div key={field.label} className="space-y-1">
                      <dt className="text-xs font-semibold text-[var(--text-muted)]">
                        {field.label}
                      </dt>
                      <dd className="text-sm leading-relaxed text-[var(--text)]">
                        {safeUrl ? (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 font-medium text-[var(--primary)] hover:underline break-all"
                          >
                            <LinkIcon size={15} aria-hidden="true" />
                            <span>{field.value || safeUrl}</span>
                          </a>
                        ) : field.rich ? (
                          <RichDocContent value={String(field.value ?? '')} fallback="-" />
                        ) : (
                          <span className="whitespace-pre-line">{String(field.value ?? '-')}</span>
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          );
        })}

        {extraContent}

        <div className="form-actions sticky -bottom-4 z-10 bg-[var(--surface)]/95 pb-4 backdrop-blur-sm sm:-bottom-6 sm:pb-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-[20px] border border-[var(--border-subtle)] px-4 text-sm font-medium hover:bg-[var(--nav-hover-bg)] cursor-pointer"
          >
            Tutup
          </button>
          {onEdit ? (
            <button
              type="button"
              onClick={handleEdit}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
            >
              <PencilSimple size={16} aria-hidden="true" />
              <span>Edit</span>
            </button>
          ) : null}
          {onPrint ? (
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[20px] bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)] cursor-pointer"
            >
              <Printer size={16} aria-hidden="true" />
              <span>Cetak PDF</span>
            </button>
          ) : null}
        </div>
      </div>
    </ModalDialog>
  );
}
