import type { CourseDocument } from '../types/foundry';

export interface TallyPopupOptions {
  key?: string;
  layout?: 'default' | 'modal';
  width?: number;
  alignLeft?: boolean;
  hideTitle?: boolean;
  overlay?: boolean;
  emoji?: {
    text: string;
    animation:
      | 'none'
      | 'wave'
      | 'tada'
      | 'heart-beat'
      | 'spin'
      | 'flash'
      | 'bounce'
      | 'rubber-band'
      | 'head-shake';
  };
  autoClose?: number;
  showOnce?: boolean;
  doNotShowAfterSubmit?: boolean;
  customFormUrl?: string;
  hiddenFields?: Record<string, string | number | boolean>;
  onOpen?: () => void;
  onClose?: () => void;
  onPageView?: (page: number) => void;
  onSubmit?: (payload: unknown) => void;
}

interface TallyGlobal {
  openPopup: (formId: string, options?: TallyPopupOptions) => void;
  closePopup: (formId: string) => void;
  loadEmbeds?: () => void;
}

declare global {
  interface Window {
    Tally?: TallyGlobal;
  }
}

const TALLY_EMBED_SCRIPT_SRC = 'https://tally.so/widgets/embed.js';

export function extractTallyFormId(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host !== 'tally.so' && !host.endsWith('.tally.so')) {
      return null;
    }
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length >= 2 && ['r', 'forms', 'embed'].includes(segments[0].toLowerCase())) {
      const candidate = segments[1].trim();
      return /^[a-zA-Z0-9_-]{4,32}$/.test(candidate) ? candidate : null;
    }
    if (segments.length === 1 && /^[a-zA-Z0-9_-]{4,32}$/.test(segments[0])) {
      return segments[0];
    }
    return null;
  } catch {
    return null;
  }
}

function ensureTallyScriptLoaded(timeoutMs = 2500): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }
  if (window.Tally && typeof window.Tally.openPopup === 'function') {
    return Promise.resolve(true);
  }

  let script = document.querySelector<HTMLScriptElement>(
    `script[src="${TALLY_EMBED_SCRIPT_SRC}"]`
  );

  if (script?.dataset.tallyError === 'true') {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.clearInterval(poller);
      resolve(ok);
    };

    const timer = window.setTimeout(() => {
      finish(Boolean(window.Tally && typeof window.Tally.openPopup === 'function'));
    }, timeoutMs);

    const poller = window.setInterval(() => {
      if (window.Tally && typeof window.Tally.openPopup === 'function') {
        finish(true);
      } else if (script?.dataset.tallyError === 'true') {
        finish(false);
      }
    }, 100);

    if (!script) {
      script = document.createElement('script');
      script.src = TALLY_EMBED_SCRIPT_SRC;
      script.async = true;
      document.head.appendChild(script);
    }

    const checkReady = () => {
      if (window.Tally && typeof window.Tally.openPopup === 'function') {
        finish(true);
      } else {
        finish(false);
      }
    };

    const onError = () => {
      if (script) script.dataset.tallyError = 'true';
      finish(false);
    };

    script.addEventListener('load', checkReady, { once: true });
    script.addEventListener('error', onError, { once: true });
  });
}

export async function openTallyWaitlistPopup(params: {
  formId: string;
  course: CourseDocument;
  onSubmitted?: () => void;
  onUnavailable?: () => void;
}): Promise<boolean> {
  const { formId, course, onSubmitted, onUnavailable } = params;
  const loaded = await ensureTallyScriptLoaded();

  if (!loaded || !window.Tally || typeof window.Tally.openPopup !== 'function') {
    onUnavailable?.();
    return false;
  }

  try {
    window.Tally.openPopup(formId, {
      layout: 'modal',
      width: 520,
      alignLeft: true,
      hideTitle: true,
      overlay: true,
      emoji: {
        text: '👋',
        animation: 'wave',
      },
      autoClose: 1800,
      hiddenFields: {
        courseId: course.id,
        courseSlug: course.slug,
        courseTitle: course.title,
        cohort: `Cohort ${course.cohort_number ?? 1}`,
        originPage: typeof window !== 'undefined' ? window.location.pathname : '/',
      },
      onSubmit: () => {
        if (onSubmitted) {
          window.setTimeout(() => {
            try {
              window.Tally?.closePopup(formId);
            } catch {
              // Ignore if already closed
            }
            onSubmitted();
          }, 1200);
        }
      },
    });
    return true;
  } catch {
    onUnavailable?.();
    return false;
  }
}
