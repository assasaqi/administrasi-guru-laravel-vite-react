import { ArrowClockwise } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';

interface GrecaptchaApi {
  ready: (cb: () => void) => void;
  render: (
    container: HTMLElement,
    params: {
      sitekey: string;
      theme?: 'light' | 'dark';
      size?: 'normal' | 'compact';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    },
  ) => number;
  reset: (widgetId?: number) => void;
}

declare global {
  interface Window {
    grecaptcha?: GrecaptchaApi;
    __simpaRecaptchaPromise?: Promise<GrecaptchaApi>;
  }
}

const RECAPTCHA_SCRIPT_SRC = 'https://www.google.com/recaptcha/api.js?render=explicit&hl=id';

function loadRecaptchaScript(): Promise<GrecaptchaApi> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('reCAPTCHA hanya tersedia di browser.'));
  }

  if (window.grecaptcha && typeof window.grecaptcha.ready === 'function') {
    return Promise.resolve(window.grecaptcha);
  }

  if (window.__simpaRecaptchaPromise) {
    return window.__simpaRecaptchaPromise;
  }

  window.__simpaRecaptchaPromise = new Promise<GrecaptchaApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-simpa-recaptcha="true"]',
    );
    const script = existing ?? document.createElement('script');

    const cleanup = () => {
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onError);
    };

    const onLoad = () => {
      cleanup();
      if (window.grecaptcha && typeof window.grecaptcha.ready === 'function') {
        resolve(window.grecaptcha);
      } else {
        window.__simpaRecaptchaPromise = undefined;
        reject(new Error('Layanan Google reCAPTCHA tidak merespons.'));
      }
    };

    const onError = () => {
      cleanup();
      script.remove();
      window.__simpaRecaptchaPromise = undefined;
      reject(new Error('Gagal memuat skrip Google reCAPTCHA.'));
    };

    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);

    if (!existing) {
      script.src = RECAPTCHA_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.dataset.simpaRecaptcha = 'true';
      document.head.appendChild(script);
    }
  });

  return window.__simpaRecaptchaPromise;
}

interface RecaptchaWidgetProps {
  siteKey: string;
  resetKey: number;
  onTokenChange: (token: string) => void;
}

export function RecaptchaWidget({
  siteKey,
  resetKey,
  onTokenChange,
}: RecaptchaWidgetProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<number | null>(null);
  const onTokenChangeRef = useRef(onTokenChange);
  onTokenChangeRef.current = onTokenChange;

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    if (!host || !siteKey) return;

    setStatus('loading');
    onTokenChangeRef.current('');
    host.replaceChildren();
    widgetIdRef.current = null;

    loadRecaptchaScript()
      .then((grecaptcha) => {
        if (cancelled || !hostRef.current) return;
        grecaptcha.ready(() => {
          if (cancelled || !hostRef.current) return;
          try {
            const slot = document.createElement('div');
            hostRef.current.replaceChildren(slot);
            const id = grecaptcha.render(slot, {
              sitekey: siteKey,
              callback: (token) => {
                onTokenChangeRef.current(token);
              },
              'expired-callback': () => {
                onTokenChangeRef.current('');
              },
              'error-callback': () => {
                onTokenChangeRef.current('');
              },
            });
            widgetIdRef.current = id;
            setStatus('ready');
          } catch {
            setStatus('error');
          }
        });
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error');
        }
      });

    return () => {
      cancelled = true;
      widgetIdRef.current = null;
      host.replaceChildren();
    };
  }, [siteKey, retryCount]);

  useEffect(() => {
    if (resetKey === 0) return;
    onTokenChangeRef.current('');
    if (widgetIdRef.current !== null && window.grecaptcha) {
      try {
        window.grecaptcha.reset(widgetIdRef.current);
      } catch {
        // Abaikan jika widget sedang dimuat ulang.
      }
    }
  }, [resetKey]);

  return (
    <div className="space-y-2 pt-1">
      {status === 'loading' ? (
        <p className="text-center text-xs text-[#6d7a63]" role="status" aria-live="polite">
          Memuat verifikasi Google reCAPTCHA...
        </p>
      ) : null}

      <div className="flex justify-center overflow-x-auto">
        <div ref={hostRef} className="min-h-[78px]" />
      </div>

      {status === 'error' ? (
        <div
          role="alert"
          className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]"
        >
          <p>
            Gagal memuat Google reCAPTCHA. Pastikan koneksi internet aktif dan Site Key sudah benar.
          </p>
          <button
            type="button"
            onClick={() => setRetryCount((c) => c + 1)}
            className="mt-1.5 inline-flex items-center gap-1 font-semibold underline underline-offset-2 hover:opacity-80 cursor-pointer"
          >
            <ArrowClockwise size={13} aria-hidden="true" />
            <span>Muat Ulang reCAPTCHA</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
