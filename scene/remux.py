"""Copies only the picture track of an MP4 into a new file that starts playing at once: python scene/remux.py in.mp4 out.mp4"""
import struct, sys
d = open(sys.argv[1], 'rb').read()
def boxes(a, b):
    while a < b - 7:
        n, t = struct.unpack('>I4s', d[a:a + 8]); h = 8
        if n == 1: n = struct.unpack('>Q', d[a + 8:a + 16])[0]; h = 16
        if n < h: return
        yield t.decode('latin1'), a, h, n; a += n
find = lambda a, b, k: next((x for x in boxes(a, b) if x[0] == k), None)
inner = lambda x: (x[1] + x[2], x[1] + x[3])
raw = lambda x: d[x[1]:x[1] + x[3]]
moov = find(0, len(d), 'moov'); trak = next(t for t in boxes(*inner(moov)) if t[0] == 'trak' and raw(find(*inner(find(*inner(t), 'mdia')), 'hdlr'))[16:20] == b'vide')
mdia = find(*inner(trak), 'mdia'); minf = find(*inner(mdia), 'minf'); stbl = find(*inner(minf), 'stbl'); S = {x[0]: raw(x) for x in boxes(*inner(stbl))}
u = lambda b, o: struct.unpack('>I', b[o:o + 4])[0]
fixed, count = u(S['stsz'], 12), u(S['stsz'], 16); sizes = [fixed or u(S['stsz'], 20 + 4 * i) for i in range(count)]
chunks = [u(S['stco'], 16 + 4 * i) for i in range(u(S['stco'], 12))]; runs = [struct.unpack('>III', S['stsc'][16 + 12 * i:28 + 12 * i]) for i in range(u(S['stsc'], 12))]
data, i = b'', 0
for c, off in enumerate(chunks, 1):
    per = [r[1] for r in runs if r[0] <= c][-1]
    for _ in range(per):
        if i < count: data += d[off:off + sizes[i]]; off += sizes[i]; i += 1
assert i == count
box = lambda t, b: struct.pack('>I4s', len(b) + 8, t.encode()) + b
def build(start):
    parts = b''.join(raw(x) if x[0] not in ('stco', 'stsc') else box('stco', struct.pack('>III', 0, 1, start)) if x[0] == 'stco' else box('stsc', struct.pack('>IIIII', 0, 1, 1, count, 1)) for x in boxes(*inner(stbl)))
    m = b''.join(raw(x) if x[0] != 'stbl' else box('stbl', parts) for x in boxes(*inner(minf)))
    m = b''.join(raw(x) if x[0] != 'minf' else box('minf', m) for x in boxes(*inner(mdia)))
    m = b''.join(raw(x) if x[0] != 'mdia' else box('mdia', m) for x in boxes(*inner(trak)) if x[0] != 'udta')
    return box('ftyp', b'isom\0\0\2\0isomiso2avc1mp41') + box('moov', raw(find(*inner(moov), 'mvhd')) + box('trak', m))
head = build(0); head = build(len(head) + 8); open(sys.argv[2], 'wb').write(head + box('mdat', data)); print('frames', count, 'bytes', len(head) + 8 + len(data))
