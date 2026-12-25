// Fetches, inflates and decodes the baked resort off the main thread, so scrolling never stutters while it loads.
self.onmessage = async ({ data }) => {
  try {
    const res = await fetch(data.url); if (!res.ok) throw Error('scene ' + res.status);
    const total = data.size, reader = res.body.getReader(); let got = 0;
    const counted = new ReadableStream({ async pull(c) { const { done, value } = await reader.read(); if (done) return c.close(); got += value.length; self.postMessage({ progress: Math.min(1, got / total) }); c.enqueue(value); } });
    const raw = await new Response(counted.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const len = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, len))), B = new Uint8Array(raw, 4 + len), list = [];
    const dec = ([at, n, st, wide], signed) => {
      const c = n / st, out = wide === 4 ? new Uint32Array(n) : wide === 2 ? new Uint16Array(n) : new Uint8Array(n); let o = at;
      for (let k = 0; k < st; k++) {
        let p = 0;
        if (wide === 1) for (let i = 0; i < c; i++) out[i * st + k] = p = (p + B[o + i]) & 255;
        else if (wide === 2) for (let i = 0; i < c; i++) { const d = B[o + i] | B[o + i + c] << 8; out[i * st + k] = p = (p + ((d >>> 1) ^ -(d & 1))) & 65535; }
        else for (let i = 0; i < c; i++) { const d = (B[o + i] | B[o + i + c] << 8 | B[o + i + 2 * c] << 16 | B[o + i + 3 * c] << 24) >>> 0; out[i * st + k] = p = (p + ((d >>> 1) ^ -(d & 1))) | 0; }
        o += c * wide;
      }
      list.push(out.buffer); return signed === 'f' ? new Float32Array(out.buffer) : signed ? wide === 2 ? new Int16Array(out.buffer) : new Int8Array(out.buffer) : out;
    };
    for (const g of [...Object.values(head.meshes), ...Object.values(head.veg)]) { g.pos = dec(g.pos, 1); g.nor = dec(g.nor, 1); g.uv = dec(g.uv, 1); g.tint = dec(g.tint); g.idx = dec(g.idx); if (g.sky) { g.sky = dec(g.sky); g.lamp = dec(g.lamp); } }
    for (const [k, i] of Object.entries(head.inst)) { i.m = dec(i.m, k === 'tuft' ? 1 : 'f'); if (i.e) i.e = dec(i.e); }
    self.postMessage({ head }, list);
  } catch (e) { self.postMessage({ error: String(e) }); }
};
