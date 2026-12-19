import crypto from 'node:crypto';
import net from 'node:net';
import type { Platform } from '../src/types/media.ts';

const SIGNING_SECRET =
  process.env.MEDIA_SIGNING_SECRET && process.env.MEDIA_SIGNING_SECRET.length >= 16
    ? process.env.MEDIA_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');

const PLATFORM_HOSTS: Record<Platform, string[]> = {
  tiktok: [
    'tiktok.com',
    'www.tiktok.com',
    'm.tiktok.com',
    'vm.tiktok.com',
    'vt.tiktok.com',
  ],
  instagram: [
    'instagram.com',
    'www.instagram.com',
    'm.instagram.com',
    'instagr.am',
  ],
  facebook: [
    'facebook.com',
    'www.facebook.com',
    'm.facebook.com',
    'mbasic.facebook.com',
    'web.facebook.com',
    'fb.watch',
    'l.facebook.com',
    'fb.com',
    'www.fb.com',
  ],
};

const ALLOWED_MEDIA_CDN_SUFFIXES = [
  'tikwm.com',
  'tiktokcdn.com',
  'tiktokcdn-us.com',
  'tiktokcdn-eu.com',
  'tiktokv.com',
  'muscdn.com',
  'byteoversea.com',
  'ibytedtos.com',
  'ibyteimg.com',
  'fbcdn.net',
  'cdninstagram.com',
  'instagram.com',
  'akamaihd.net',
  'fbsbx.com',
  'xx.fbcdn.net',
];

export function isPrivateOrReservedIp(host: string): boolean {
  const cleanHost = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    cleanHost === 'localhost' ||
    cleanHost === 'ip6-localhost' ||
    cleanHost.endsWith('.local') ||
    cleanHost.endsWith('.internal')
  ) {
    return true;
  }

  const ipVersion = net.isIP(cleanHost);
  if (ipVersion === 4) {
    const parts = cleanHost.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  if (ipVersion === 6) {
    if (
      cleanHost === '::1' ||
      cleanHost === '::' ||
      cleanHost.startsWith('fe80:') ||
      cleanHost.startsWith('fc') ||
      cleanHost.startsWith('fd') ||
      cleanHost.startsWith('::ffff:127.') ||
      cleanHost.startsWith('::ffff:10.') ||
      cleanHost.startsWith('::ffff:192.168.') ||
      cleanHost.startsWith('::ffff:169.254.')
    ) {
      return true;
    }
    return false;
  }

  return false;
}

export function detectPlatformFromUrl(rawUrl: string): {
  platform: Platform;
  normalizedUrl: URL;
} | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrReservedIp(host)) {
    return null;
  }

  for (const [platform, hosts] of Object.entries(PLATFORM_HOSTS) as [
    Platform,
    string[],
  ][]) {
    if (hosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`))) {
      return { platform, normalizedUrl: parsed };
    }
  }

  return null;
}

export function isAllowedMediaCdnUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrReservedIp(host)) {
    return false;
  }

  return ALLOWED_MEDIA_CDN_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`)
  );
}

export function isAllowedPlatformHost(rawUrl: string): boolean {
  return detectPlatformFromUrl(rawUrl) !== null;
}

export function signMediaToken(
  targetUrl: string,
  kind: 'download' | 'thumbnail',
  expMs: number
): string {
  const payload = `${kind}|${expMs}|${targetUrl}`;
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(payload)
    .digest('hex');
}

export function verifyMediaToken(
  targetUrl: string,
  kind: 'download' | 'thumbnail',
  expStr: string,
  sigStr: string
): boolean {
  const expMs = Number(expStr);
  if (!Number.isFinite(expMs) || Date.now() > expMs) {
    return false;
  }

  if (!isAllowedMediaCdnUrl(targetUrl)) {
    return false;
  }

  const expected = signMediaToken(targetUrl, kind, expMs);
  const sigBuf = Buffer.from(sigStr, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function buildSignedProxyUrl(
  targetUrl: string,
  kind: 'download' | 'thumbnail',
  filename?: string
): string {
  const expMs = Date.now() + 2 * 60 * 60 * 1000; // 2 hours
  const sig = signMediaToken(targetUrl, kind, expMs);
  const params = new URLSearchParams({
    u: targetUrl,
    exp: String(expMs),
    sig,
  });
  if (kind === 'download' && filename) {
    params.set('name', filename);
  }
  return `/api/${kind}?${params.toString()}`;
}

export function sanitizeFilename(rawName: string, ext: 'mp4' | 'mp3'): string {
  const base = rawName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);

  const safeBase = base.length >= 2 ? base : 'dmstudio_video';
  return `${safeBase}.${ext}`;
}

export function sanitizeSessionCookie(raw: string | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[\r\n;]/g, '');
  if (!cleaned || cleaned.length > 512) return null;
  // Remove leading "sessionid=" if the user pasted the full key=val
  const val = cleaned.startsWith('sessionid=')
    ? cleaned.slice('sessionid='.length)
    : cleaned;
  if (!/^[a-zA-Z0-9%._:-]+$/.test(val)) return null;
  return val;
}
