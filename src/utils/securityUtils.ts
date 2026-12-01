export interface BaseUrlHeaderInput {
  configuredAppUrl?: string | null;
  forwardedProto?: string | string[] | null;
  protocol?: string | null;
  hostHeader?: string | null;
  fallbackPort?: number;
}

const SAFE_HOST_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*(?::(\d{1,5}))?$/;

export function isValidHttpHostHeader(rawHost: string | undefined | null): boolean {
  const host = (rawHost || '').trim();
  if (!host || host.length > 253) return false;
  const match = SAFE_HOST_PATTERN.exec(host);
  if (!match) return false;
  if (match[1]) {
    const port = Number.parseInt(match[1], 10);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return false;
    }
  }
  return true;
}

export function resolveSafeBaseUrlFromHeaders(input: BaseUrlHeaderInput): string {
  const fallbackPort = input.fallbackPort && input.fallbackPort > 0 ? input.fallbackPort : 3000;
  const configured = (input.configuredAppUrl || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        !parsed.username &&
        !parsed.password &&
        isValidHttpHostHeader(parsed.host)
      ) {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      // Fall through to validated request host
    }
  }

  const rawForwarded = Array.isArray(input.forwardedProto)
    ? input.forwardedProto[0]
    : input.forwardedProto;
  const firstForwarded = (rawForwarded || '').split(',')[0].trim().toLowerCase();
  const rawProto = (input.protocol || '').trim().toLowerCase();
  const proto = firstForwarded === 'https' || rawProto === 'https' ? 'https' : 'http';

  const candidateHost = (input.hostHeader || '').trim();
  if (isValidHttpHostHeader(candidateHost)) {
    return `${proto}://${candidateHost}`;
  }

  return `http://localhost:${fallbackPort}`;
}

export function isAllowedGoogleMediaUrl(rawUrl: string | undefined | null): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254'
    ) {
      return false;
    }
    return (
      host === 'generativelanguage.googleapis.com' ||
      host.endsWith('.googleapis.com') ||
      host.endsWith('.googleusercontent.com')
    );
  } catch {
    return false;
  }
}
