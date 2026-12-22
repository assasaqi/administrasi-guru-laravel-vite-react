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
    <div className="w-full min-w-0 space-y-1.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <input
          id={id ?? fallbackId}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={
            placeholder ?? (kind === 'foto' ? 'https://... atau unggah foto' : 'https://drive.google.com/... atau unggah file')
          }
          className={inputClassName ?? 'form-control flex-1'}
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
          className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--border)] hover:bg-[var(--nav-hover-bg)] disabled:opacity-50 sm:w-auto cursor-pointer"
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
