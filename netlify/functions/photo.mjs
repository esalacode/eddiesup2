import { getStore } from '@netlify/blobs';
const STORE = 'photos-v1';

async function sleep(ms){ return new Promise(r => setTimeout(r, ms)); }

export default async (req) => {
  try {
    const url = new URL(req.url);
    const prefix = '/.netlify/functions/photo/';
    let key = url.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length) : '';
    key = decodeURIComponent(key);

    if (!key) return new Response('Not found', { status: 404 });

    const store = getStore(STORE);

    // Try up to 5 times in case of propagation lag
    for (let attempt=0; attempt<5; attempt++) {
      const got = await store.getWithMetadata(key, { type: 'stream' });
      if (got && got.body) {
        const ct = got?.metadata?.contentType || 'application/octet-stream';
        return new Response(got.body, {
          status: 200,
          headers: {
            'Content-Type': ct,
            'Cache-Control': 'public, max-age=31536000, immutable',
            'Content-Disposition': `inline; filename="${key.split('/').pop()}"`,
          },
        });
      }
      await sleep(150);
    }

    return new Response('Not found', { status: 404 });
  } catch (err) {
    return new Response('Server error', { status: 500 });
  }
};