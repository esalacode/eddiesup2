// netlify/functions/upload.mjs
export default async function handler(req) {
  try {
    if (req.method !== 'POST') return new Response('Use POST', { status: 405 });

    // Access Netlify Blobs
    const { blobs } = await import('@netlify/blobs');
    const store = blobs.getStore({ name: 'uploads' });

    const ct = req.headers.get('content-type') || '';
    if (!ct.includes('multipart/form-data')) {
      return new Response('Expected multipart/form-data', { status: 400 });
    }
    const form = await req.formData();
    const file = form.get('file');
    if (!file || typeof file.arrayBuffer !== 'function') {
      return new Response('Missing file', { status: 400 });
    }

    const buf = new Uint8Array(await file.arrayBuffer());

    // Determine content type
    let contentType = file.type || '';
    if (!contentType || contentType === 'application/octet-stream') {
      // light magic-number sniff
      const head = Array.from(buf.slice(0, 16)).map(b => b.toString(16).padStart(2, '0')).join('');
      const isJPEG = head.startsWith('ffd8ff');
      const isPNG = head.startsWith('89504e470d0a1a0a');
      const isWEBP = head.startsWith('52494646') && head.slice(16, 24) === '57454250';
      const isHEIC = head.startswith?.('00018') || head.startswith?.('6674797068656963'); // ftypheic
      if (isJPEG) contentType = 'image/jpeg';
      else if (isPNG) contentType = 'image/png';
      else if (isWEBP) contentType = 'image/webp';
      else if (isHEIC) contentType = 'image/heic';
      else contentType = 'application/octet-stream';
    }

    const extMap = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/heic': 'heic',
      'video/mp4': 'mp4',
      'video/quicktime': 'mov',
      'video/webm': 'webm',
      'application/octet-stream': 'bin'
    };
    const ext = extMap[contentType] || 'bin';

    // Key: YYYY-MM-DD/<6char random>.<ext>
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth()+1).padStart(2,'0');
    const d = String(now.getDate()).padStart(2,'0');
    const rnd = Math.random().toString(36).slice(2, 8);
    const key = `${y}-${m}-${d}/${rnd}.${ext}`;

    await store.set(key, buf, { contentType });

    // Return serving URL via /p/<key>
    const url = `/p/${encodeURIComponent(key)}`;
    return new Response(JSON.stringify({ url }), {
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (e) {
    return new Response('Upload error: ' + (e?.message || String(e)), { status: 500 });
  }
}
