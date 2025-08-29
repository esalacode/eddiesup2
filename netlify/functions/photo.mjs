// netlify/functions/photo.mjs
function sleep(ms){ return new Promise(r => setTimeout(r, ms)); }

export default async function handler(req) {
  try {
    const { blobs } = await import('@netlify/blobs');
    const store = blobs.getStore({ name: 'uploads' });

    const url = new URL(req.url);
    // path: /.netlify/functions/photo/<splat> or via redirect /p/<splat>
    const key = decodeURIComponent(url.pathname.replace(/^.*\/photo\/?/, '').replace(/^.*\/p\/?/, '')) || url.searchParams.get('key');
    if (!key) return new Response('Missing key', { status: 400 });

    // Exponential backoff to reduce read-after-write 404s
    let data = null, meta = null;
    for (let i=0, delay=150; i<18; i++) {
      data = await store.get(key, { type: 'stream' });
      if (data) { meta = await store.getMetadata(key); break; }
      await sleep(delay);
      delay = Math.min(Math.floor(delay * 1.8), 2000);
    }
    if (!data) return new Response('Not found', { status: 404 });

    const contentType = meta?.contentType || 'application/octet-stream';
    const fname = key.split('/').pop();

    if (req.method === 'HEAD') {
      // Only headers for polling
      return new Response(null, {
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=31536000, immutable',
          'Content-Disposition': `inline; filename="${fname}"`
        }
      });
    }

    return new Response(data, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Content-Disposition': `inline; filename="${fname}"`
      }
    });
  } catch (e) {
    return new Response('Error: ' + (e?.message || String(e)), { status: 500 });
  }
}
