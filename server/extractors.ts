import crypto from 'node:crypto';
import type { ExtractedMedia, MediaFormat, Platform } from '../src/types/media.ts';
import {
  buildSignedProxyUrl,
  isAllowedMediaCdnUrl,
  isAllowedPlatformHost,
  sanitizeFilename,
  sanitizeSessionCookie,
} from './security.ts';

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export class ExtractionError extends Error {
  status: number;
  requiresCookie?: boolean;

  constructor(message: string, status = 422, requiresCookie = false) {
    super(message);
    this.status = status;
    this.requiresCookie = requiresCookie;
  }
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function unescapeJsonUrl(raw: string): string {
  return decodeHtmlEntities(
    raw
      .replace(/\\u0026/gi, '&')
      .replace(/\\u002F/gi, '/')
      .replace(/\\u003C/gi, '<')
      .replace(/\\u003E/gi, '>')
      .replace(/\\\//g, '/')
  );
}

async function safeFetchFollowingPlatformRedirects(
  startUrl: string,
  headers: Record<string, string>,
  maxRedirects = 5
): Promise<{ finalUrl: string; response: Response }> {
  let currentUrl = startUrl;
  for (let i = 0; i <= maxRedirects; i++) {
    if (!isAllowedPlatformHost(currentUrl)) {
      throw new ExtractionError(
        'La redirección del enlace apunta a un dominio no permitido.',
        400
      );
    }

    const response = await fetch(currentUrl, {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    });

    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.get('location')
    ) {
      const nextLoc = response.headers.get('location')!;
      const resolved = new URL(nextLoc, currentUrl).toString();
      currentUrl = resolved;
      continue;
    }

    return { finalUrl: currentUrl, response };
  }

  throw new ExtractionError('Demasiadas redirecciones al abrir el enlace.', 422);
}

function makeDownloadUrl(
  rawMediaUrl: string,
  title: string,
  ext: 'mp4' | 'mp3'
): string | null {
  if (!isAllowedMediaCdnUrl(rawMediaUrl)) {
    return null;
  }
  const filename = sanitizeFilename(title, ext);
  return buildSignedProxyUrl(rawMediaUrl, 'download', filename);
}

function makeThumbnailUrl(rawThumbUrl?: string): string | undefined {
  if (!rawThumbUrl) return undefined;
  if (!isAllowedMediaCdnUrl(rawThumbUrl)) return undefined;
  return buildSignedProxyUrl(rawThumbUrl, 'thumbnail');
}

// ============================================================================
// 1. TIKTOK EXTRACTOR
// ============================================================================
interface TikWmResponse {
  code?: number;
  msg?: string;
  data?: {
    id?: string;
    title?: string;
    cover?: string;
    origin_cover?: string;
    duration?: number;
    play?: string;
    hdplay?: string;
    wmplay?: string;
    music?: string;
    size?: number;
    hd_size?: number;
    wm_size?: number;
    author?: {
      unique_id?: string;
      nickname?: string;
    };
  };
}

async function extractTikTok(url: string): Promise<ExtractedMedia> {
  // Primary: TikWM fast JSON API
  try {
    const body = new URLSearchParams({ url, hd: '1' });
    const res = await fetch('https://www.tikwm.com/api/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'User-Agent': DESKTOP_UA,
        Accept: 'application/json',
      },
      body: body.toString(),
      signal: AbortSignal.timeout(15000),
    });

    if (res.ok) {
      const json = (await res.json()) as TikWmResponse;
      if (json.code === 0 && json.data) {
        const d = json.data;
        const title = d.title?.trim() || `Video de TikTok ${d.id || ''}`.trim();
        const author =
          d.author?.nickname?.trim() ||
          (d.author?.unique_id ? `@${d.author.unique_id}` : 'Creador de TikTok');
        const formats: MediaFormat[] = [];

        if (d.hdplay) {
          const dl = makeDownloadUrl(d.hdplay, `${title}_HD`, 'mp4');
          if (dl) {
            formats.push({
              id: 'tt-hd',
              label: 'Video HD (Sin marca de agua)',
              quality: 'hd',
              resolution: '1080p',
              ext: 'mp4',
              sizeBytes: d.hd_size || undefined,
              hasWatermark: false,
              downloadUrl: dl,
              directUrl: d.hdplay,
            });
          }
        }

        if (d.play && d.play !== d.hdplay) {
          const dl = makeDownloadUrl(d.play, `${title}_SD`, 'mp4');
          if (dl) {
            formats.push({
              id: 'tt-sd',
              label: d.hdplay ? 'Video Estándar (Sin marca de agua)' : 'Video MP4 (Sin marca de agua)',
              quality: d.hdplay ? 'sd' : 'hd',
              resolution: '720p',
              ext: 'mp4',
              sizeBytes: d.size || undefined,
              hasWatermark: false,
              downloadUrl: dl,
              directUrl: d.play,
            });
          }
        }

        if (d.wmplay && formats.length === 0) {
          const dl = makeDownloadUrl(d.wmplay, `${title}_WM`, 'mp4');
          if (dl) {
            formats.push({
              id: 'tt-wm',
              label: 'Video MP4 (Con marca de agua)',
              quality: 'sd',
              ext: 'mp4',
              sizeBytes: d.wm_size || undefined,
              hasWatermark: true,
              downloadUrl: dl,
              directUrl: d.wmplay,
            });
          }
        }

        if (d.music) {
          const dl = makeDownloadUrl(d.music, `${title}_audio`, 'mp3');
          if (dl) {
            formats.push({
              id: 'tt-audio',
              label: 'Solo Audio (MP3)',
              quality: 'audio',
              ext: 'mp3',
              downloadUrl: dl,
              directUrl: d.music,
            });
          }
        }

        if (formats.length > 0) {
          return {
            id: crypto.randomUUID(),
            platform: 'tiktok',
            sourceUrl: url,
            title,
            author,
            authorHandle: d.author?.unique_id ? `@${d.author.unique_id}` : undefined,
            durationSec: typeof d.duration === 'number' ? d.duration : undefined,
            thumbnailUrl: makeThumbnailUrl(d.origin_cover || d.cover),
            aspectRatio: 'vertical',
            formats,
            extractedAt: Date.now(),
          };
        }
      }
    }
  } catch {
    // Fall through to HTML fallback
  }

  // Fallback: Direct TikTok HTML rehydration JSON
  const { finalUrl, response } = await safeFetchFollowingPlatformRedirects(url, {
    'User-Agent': DESKTOP_UA,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
  });

  if (!response.ok) {
    throw new ExtractionError(
      'No se pudo obtener este video de TikTok. Verifica que sea público e inténtalo de nuevo.',
      422
    );
  }

  const html = await response.text();
  const rehydrationMatch = html.match(
    /<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/
  );
  if (rehydrationMatch?.[1]) {
    try {
      const parsed = JSON.parse(rehydrationMatch[1]);
      const itemStruct =
        parsed?.['__DEFAULT_SCOPE__']?.['webapp.video-detail']?.itemInfo
          ?.itemStruct;
      if (itemStruct?.video?.playAddr) {
        const title = itemStruct.desc || 'Video de TikTok';
        const author =
          itemStruct.author?.nickname ||
          itemStruct.author?.uniqueId ||
          'TikTok';
        const playUrl = itemStruct.video.playAddr;
        const dl = makeDownloadUrl(playUrl, title, 'mp4');
        if (dl) {
          return {
            id: crypto.randomUUID(),
            platform: 'tiktok',
            sourceUrl: finalUrl,
            title,
            author,
            authorHandle: itemStruct.author?.uniqueId
              ? `@${itemStruct.author.uniqueId}`
              : undefined,
            durationSec: itemStruct.video?.duration,
            thumbnailUrl: makeThumbnailUrl(itemStruct.video?.cover),
            aspectRatio: 'vertical',
            formats: [
              {
                id: 'tt-fallback-hd',
                label: 'Video MP4',
                quality: 'hd',
                ext: 'mp4',
                downloadUrl: dl,
                directUrl: playUrl,
              },
            ],
            extractedAt: Date.now(),
          };
        }
      }
    } catch {
      // Ignore JSON parse errors
    }
  }

  throw new ExtractionError(
    'No se encontró un archivo de video descargable en este enlace de TikTok.',
    422
  );
}

// ============================================================================
// 2. FACEBOOK EXTRACTOR
// ============================================================================
async function extractFacebook(url: string): Promise<ExtractedMedia> {
  const { finalUrl, response } = await safeFetchFollowingPlatformRedirects(url, {
    'User-Agent': DESKTOP_UA,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
  });

  if (!response.ok) {
    throw new ExtractionError(
      'No se pudo cargar la página de Facebook. Asegúrate de que el video sea público.',
      422
    );
  }

  const html = await response.text();

  const hdMatch =
    html.match(/"browser_native_hd_url"\s*:\s*"([^"]+)"/) ||
    html.match(/"playable_url_quality_hd"\s*:\s*"([^"]+)"/) ||
    html.match(/"hd_src"\s*:\s*"([^"]+)"/);

  const sdMatch =
    html.match(/"browser_native_sd_url"\s*:\s*"([^"]+)"/) ||
    html.match(/"playable_url"\s*:\s*"([^"]+)"/) ||
    html.match(/"sd_src"\s*:\s*"([^"]+)"/);

  const ogVideoMatch = html.match(
    /<meta[^>]+property=["']og:video(?::url)?["'][^>]+content=["']([^"']+)["']/i
  );

  const hdRaw = hdMatch?.[1] ? unescapeJsonUrl(hdMatch[1]) : null;
  const sdRaw = sdMatch?.[1]
    ? unescapeJsonUrl(sdMatch[1])
    : ogVideoMatch?.[1]
      ? decodeHtmlEntities(ogVideoMatch[1])
      : null;

  const titleMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<title>([^<]+)<\/title>/i);

  const thumbMatch =
    html.match(/"preferred_thumbnail"\s*:\s*\{\s*"image"\s*:\s*\{\s*"uri"\s*:\s*"([^"]+)"/) ||
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);

  const authorMatch =
    html.match(/"owner"\s*:\s*\{[^}]*"name"\s*:\s*"([^"]+)"/) ||
    html.match(/"actors"\s*:\s*\[\s*\{[^}]*"name"\s*:\s*"([^"]+)"/);

  const durationMatch = html.match(/"playable_duration_in_ms"\s*:\s*(\d+)/);

  const rawTitle = titleMatch?.[1]
    ? decodeHtmlEntities(titleMatch[1])
        .replace(/\s*\|\s*Facebook$/i, '')
        .trim()
    : 'Video de Facebook';
  const title = rawTitle || 'Video de Facebook';
  const author = authorMatch?.[1]
    ? unescapeJsonUrl(authorMatch[1])
    : 'Facebook';
  const thumbRaw = thumbMatch?.[1] ? unescapeJsonUrl(thumbMatch[1]) : undefined;

  const formats: MediaFormat[] = [];
  if (hdRaw) {
    const dl = makeDownloadUrl(hdRaw, `${title}_HD`, 'mp4');
    if (dl) {
      formats.push({
        id: 'fb-hd',
        label: 'Video HD (MP4)',
        quality: 'hd',
        resolution: '1080p / HD',
        ext: 'mp4',
        downloadUrl: dl,
        directUrl: hdRaw,
      });
    }
  }

  if (sdRaw && sdRaw !== hdRaw) {
    const dl = makeDownloadUrl(sdRaw, `${title}_SD`, 'mp4');
    if (dl) {
      formats.push({
        id: 'fb-sd',
        label: hdRaw ? 'Video SD (MP4)' : 'Video MP4',
        quality: hdRaw ? 'sd' : 'hd',
        resolution: 'SD',
        ext: 'mp4',
        downloadUrl: dl,
        directUrl: sdRaw,
      });
    }
  }

  if (formats.length === 0) {
    throw new ExtractionError(
      'No se encontró un video público descargable en ese enlace de Facebook. Si pertenece a un grupo privado o perfil restringido, Facebook bloquea el acceso directo.',
      422
    );
  }

  const isReel = /\/reel\/|\/share\/r\//i.test(finalUrl);

  return {
    id: crypto.randomUUID(),
    platform: 'facebook',
    sourceUrl: finalUrl,
    title,
    author,
    durationSec: durationMatch?.[1]
      ? Math.round(Number(durationMatch[1]) / 1000)
      : undefined,
    thumbnailUrl: makeThumbnailUrl(thumbRaw),
    aspectRatio: isReel ? 'vertical' : 'landscape',
    formats,
    extractedAt: Date.now(),
  };
}

// ============================================================================
// 3. INSTAGRAM EXTRACTOR
// ============================================================================
function extractInstagramShortcode(urlStr: string): string | null {
  const m = urlStr.match(
    /instagram\.com\/(?:[^/]+\/)?(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i
  );
  return m?.[1] || null;
}

function shortcodeToMediaId(shortcode: string): string {
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let id = 0n;
  for (const ch of shortcode) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) break;
    id = id * 64n + BigInt(idx);
  }
  return id.toString();
}

async function extractInstagram(
  url: string,
  sessionCookieRaw?: string
): Promise<ExtractedMedia> {
  const cleanSession = sanitizeSessionCookie(sessionCookieRaw);
  const { finalUrl } = await safeFetchFollowingPlatformRedirects(url, {
    'User-Agent': DESKTOP_UA,
  }).catch(() => ({ finalUrl: url }));

  const shortcode = extractInstagramShortcode(finalUrl) || extractInstagramShortcode(url);
  if (!shortcode) {
    throw new ExtractionError(
      'El enlace de Instagram no parece corresponder a un Reel, video o publicación válida.',
      400
    );
  }

  const canonicalUrl = `https://www.instagram.com/reel/${shortcode}/`;

  // Strategy 1: If user provided optional sessionid cookie, query Instagram API v1 directly
  if (cleanSession) {
    try {
      const mediaId = shortcodeToMediaId(shortcode);
      const apiRes = await fetch(
        `https://www.instagram.com/api/v1/media/${mediaId}/info/`,
        {
          headers: {
            'User-Agent': DESKTOP_UA,
            'X-IG-App-ID': '936619743392459',
            Accept: 'application/json',
            Cookie: `sessionid=${cleanSession};`,
          },
          signal: AbortSignal.timeout(12000),
        }
      );

      if (apiRes.ok) {
        const data = await apiRes.json();
        const item = data?.items?.[0];
        const versions: Array<{ url: string; width?: number; height?: number }> =
          item?.video_versions || [];
        if (versions.length > 0) {
          const sorted = [...versions].sort(
            (a, b) => (b.width || 0) * (b.height || 0) - (a.width || 0) * (a.height || 0)
          );
          const best = sorted[0];
          const title =
            item?.caption?.text?.split('\n')[0]?.trim() ||
            `Reel de Instagram ${shortcode}`;
          const author =
            item?.user?.full_name ||
            (item?.user?.username ? `@${item.user.username}` : 'Instagram');
          const thumbRaw = item?.image_versions2?.candidates?.[0]?.url;

          const formats: MediaFormat[] = [];
          const bestDl = makeDownloadUrl(best.url, `${title}_HD`, 'mp4');
          if (bestDl) {
            formats.push({
              id: 'ig-hd',
              label: 'Video HD (MP4)',
              quality: 'hd',
              resolution:
                best.width && best.height ? `${best.width}×${best.height}` : 'HD',
              ext: 'mp4',
              downloadUrl: bestDl,
              directUrl: best.url,
            });
          }

          if (sorted.length > 1) {
            const low = sorted[sorted.length - 1];
            if (low.url !== best.url) {
              const lowDl = makeDownloadUrl(low.url, `${title}_SD`, 'mp4');
              if (lowDl) {
                formats.push({
                  id: 'ig-sd',
                  label: 'Video Ligero (MP4)',
                  quality: 'sd',
                  resolution:
                    low.width && low.height ? `${low.width}×${low.height}` : 'SD',
                  ext: 'mp4',
                  downloadUrl: lowDl,
                  directUrl: low.url,
                });
              }
            }
          }

          if (formats.length > 0) {
            return {
              id: crypto.randomUUID(),
              platform: 'instagram',
              sourceUrl: canonicalUrl,
              title,
              author,
              authorHandle: item?.user?.username
                ? `@${item.user.username}`
                : undefined,
              durationSec:
                typeof item?.video_duration === 'number'
                  ? Math.round(item.video_duration)
                  : undefined,
              thumbnailUrl: makeThumbnailUrl(thumbRaw),
              aspectRatio: 'vertical',
              formats,
              extractedAt: Date.now(),
            };
          }
        }
      }
    } catch {
      // Fall through to anonymous strategies
    }
  }

  // Strategy 2: Instagram /embed/captioned/ HTML endpoint
  try {
    const embedRes = await fetch(
      `https://www.instagram.com/reel/${shortcode}/embed/captioned/`,
      {
        headers: {
          'User-Agent': DESKTOP_UA,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
          ...(cleanSession ? { Cookie: `sessionid=${cleanSession};` } : {}),
        },
        signal: AbortSignal.timeout(12000),
      }
    );

    if (embedRes.ok) {
      const html = await embedRes.text();
      const videoMatch = html.match(/"video_url"\s*:\s*"([^"]+)"/);
      if (videoMatch?.[1]) {
        const videoRaw = unescapeJsonUrl(videoMatch[1]);
        const thumbMatch =
          html.match(/"display_url"\s*:\s*"([^"]+)"/) ||
          html.match(/class="EmbeddedMediaImage"[^>]+src="([^"]+)"/);
        const userMatch = html.match(/"username"\s*:\s*"([^"]+)"/);
        const captionMatch = html.match(/class="Caption"[^>]*>([\s\S]*?)<\/div>/);

        const cleanCaption = captionMatch?.[1]
          ? decodeHtmlEntities(captionMatch[1].replace(/<[^>]+>/g, ' '))
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 120)
          : '';
        const title = cleanCaption || `Video de Instagram (${shortcode})`;
        const author = userMatch?.[1] ? `@${userMatch[1]}` : 'Instagram';
        const thumbRaw = thumbMatch?.[1]
          ? unescapeJsonUrl(thumbMatch[1])
          : undefined;

        const dl = makeDownloadUrl(videoRaw, title, 'mp4');
        if (dl) {
          return {
            id: crypto.randomUUID(),
            platform: 'instagram',
            sourceUrl: canonicalUrl,
            title,
            author,
            authorHandle: userMatch?.[1] ? `@${userMatch[1]}` : undefined,
            thumbnailUrl: makeThumbnailUrl(thumbRaw),
            aspectRatio: 'vertical',
            formats: [
              {
                id: 'ig-embed-hd',
                label: 'Video MP4 (Original)',
                quality: 'hd',
                resolution: 'HD',
                ext: 'mp4',
                downloadUrl: dl,
                directUrl: videoRaw,
              },
            ],
            extractedAt: Date.now(),
          };
        }
      }
    }
  } catch {
    // Fall through
  }

  // Strategy 3: Instagram GraphQL with fresh CSRF/MID cookies
  try {
    const seedRes = await fetch('https://www.instagram.com/', {
      headers: { 'User-Agent': DESKTOP_UA },
      signal: AbortSignal.timeout(10000),
    });
    const rawCookies = seedRes.headers.getSetCookie
      ? seedRes.headers.getSetCookie()
      : [];
    const cookieHeader = rawCookies.map((c) => c.split(';')[0]).join('; ');
    const csrf = cookieHeader.match(/csrftoken=([^;]+)/)?.[1] || '';

    for (const docId of ['8845758582119845', '10015901848480474']) {
      const params = new URLSearchParams({
        variables: JSON.stringify({
          shortcode,
          fetch_tagged_user_count: null,
          hoisted_comment_id: null,
          hoisted_reply_id: null,
        }),
        doc_id: docId,
      });

      const gqlRes = await fetch('https://www.instagram.com/graphql/query', {
        method: 'POST',
        headers: {
          'User-Agent': DESKTOP_UA,
          'Content-Type': 'application/x-www-form-urlencoded',
          'X-IG-App-ID': '936619743392459',
          'X-CSRFToken': csrf,
          'X-FB-LSD': 'AVqbxe3J_YA',
          Cookie: cleanSession
            ? `${cookieHeader}; sessionid=${cleanSession}`
            : cookieHeader,
        },
        body: params.toString(),
        signal: AbortSignal.timeout(12000),
      });

      if (gqlRes.ok) {
        const gqlJson = await gqlRes.json();
        const media = gqlJson?.data?.xdt_shortcode_media;
        if (media?.video_url) {
          const title =
            media?.edge_media_to_caption?.edges?.[0]?.node?.text
              ?.split('\n')[0]
              ?.trim() || `Video de Instagram (${shortcode})`;
          const author = media?.owner?.username
            ? `@${media.owner.username}`
            : 'Instagram';
          const dl = makeDownloadUrl(media.video_url, title, 'mp4');
          if (dl) {
            return {
              id: crypto.randomUUID(),
              platform: 'instagram',
              sourceUrl: canonicalUrl,
              title,
              author,
              authorHandle: media?.owner?.username
                ? `@${media.owner.username}`
                : undefined,
              durationSec:
                typeof media?.video_duration === 'number'
                  ? Math.round(media.video_duration)
                  : undefined,
              thumbnailUrl: makeThumbnailUrl(media.display_url),
              aspectRatio: 'vertical',
              formats: [
                {
                  id: 'ig-gql-hd',
                  label: 'Video HD (MP4)',
                  quality: 'hd',
                  resolution: 'HD',
                  ext: 'mp4',
                  downloadUrl: dl,
                  directUrl: media.video_url,
                },
              ],
              extractedAt: Date.now(),
            };
          }
        }
      }
    }
  } catch {
    // Fall through
  }

  throw new ExtractionError(
    cleanSession
      ? 'No se pudo extraer este video de Instagram. Verifica que el enlace sea válido o actualiza tu cookie sessionid en Ajustes.'
      : 'Instagram restringió la extracción anónima desde el servidor. Pega tu cookie sessionid opcional en Ajustes para desbloquear descargas de Instagram al instante.',
    422,
    !cleanSession
  );
}

export async function extractMediaFromUrl(
  platform: Platform,
  url: string,
  instagramSessionId?: string
): Promise<ExtractedMedia> {
  switch (platform) {
    case 'tiktok':
      return extractTikTok(url);
    case 'facebook':
      return extractFacebook(url);
    case 'instagram':
      return extractInstagram(url, instagramSessionId);
  }
}
