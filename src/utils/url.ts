export function safeExternalHref(url?: string): string | undefined {
  const trimmed = (url || '').trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function isExternalUrl(url?: string): url is string {
  return Boolean(safeExternalHref(url));
}

export function safeMediaHref(url?: string): string | undefined {
  const trimmed = (url || '').trim();
  if (!trimmed) return undefined;
  const external = safeExternalHref(trimmed);
  if (external) return external;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.startsWith('/src/')) {
    return trimmed;
  }
  return undefined;
}

