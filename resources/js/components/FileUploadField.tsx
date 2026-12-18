import { CircleNotch, UploadSimple } from '@phosphor-icons/react';
import { useId, useRef, useState } from 'react';
import { api } from '../lib/api';

interface FileUploadFieldProps {
  id?: string;
  kind: 'foto' | 'dokumen';
  value: string;
  onChange: (nextUrl: string) => void;
  placeholder?: string;
  inputClassName?: string;
}

/**
 * Input URL atau unggahan file lokal tervalidasi MIME ke /api/uploads.
 */
export function FileUploadField({
  id,
  kind,
  value,
  onChange,
  placeholder,
  inputClassName,
}: FileUploadFieldProps) {
  const fallbackId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const accept =
    kind === 'foto'
      ? 'image/jpeg,image/png,image/webp'
      : '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,application/pdf';

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg('');
    setUploading(true);
    try {
      const res = await api.uploadFile(file, kind);
      onChange(res.url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunggah file.');
    } finally {
      setUploading(false);
      if (fileRef.current) {
        fileRef.current.value = '';
      }
    }
  };

  return (
    <div className="space-y-1.5 w-full">
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={id ?? fallbackId}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={
            placeholder ?? (kind === 'foto' ? 'https://... atau unggah foto' : 'https://drive.google.com/... atau unggah file')
          }
          className={
            inputClassName ??
            'min-w-[180px] flex-1 min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] px-3 text-sm'
          }
        />
        <input
          ref={fileRef}
          type="file"
          accept={accept}
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(e) => void handleFileChange(e.target.files?.[0])}
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
          className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-xs font-medium text-[var(--text)] hover:bg-[var(--nav-hover-bg)] disabled:opacity-50 cursor-pointer"
        >
          {uploading ? (
            <CircleNotch size={15} className="animate-spin" aria-hidden="true" />
          ) : (
            <UploadSimple size={15} aria-hidden="true" />
          )}
          <span>{uploading ? 'Mengunggah...' : kind === 'foto' ? 'Unggah Foto' : 'Unggah File'}</span>
        </button>
      </div>
      {errorMsg ? (
        <p role="alert" className="text-xs text-[var(--danger)]">
          {errorMsg}
        </p>
      ) : null}
    </div>
  );
}
