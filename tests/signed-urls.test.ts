// Zwischenspeicher für signierte Bildadressen (07.12.2026): gleiche Adresse über Neuladen hinweg,
// damit das Gerät Bilder nicht ständig neu herunterlädt (Supabase-Datenverkehr).
import test from 'node:test'
import assert from 'node:assert/strict'
import { signedUrls, signedUrl } from '../src/lib/signedUrls.ts'

function fakeClient(uid: () => string) {
  let calls = 0, n = 0
  const sb = {
    auth: { getSession: async () => ({ data: { session: uid() ? { user: { id: uid() } } : null } }) },
    storage: { from: (bucket: string) => ({ createSignedUrls: async (paths: string[], ttl: number) => {
      calls++
      assert.equal(ttl, 24 * 3600)
      return { data: paths.map(p => ({ path: p, signedUrl: `https://x/${bucket}/${p}?token=${++n}` })) }
    } }) },
  }
  return { sb: sb as any, calls: () => calls }
}

test('gleiche Pfade bekommen beim zweiten Mal dieselbe Adresse ohne neue Signatur', async () => {
  const f = fakeClient(() => 'u-1')
  const a = await signedUrls(f.sb, 'media', ['wiki/a.jpg', 'wiki/b.jpg', 'wiki/a.jpg', null, 'https://extern/bild.jpg'])
  const b = await signedUrls(f.sb, 'media', ['wiki/a.jpg', 'wiki/b.jpg'])
  assert.equal(f.calls(), 1)
  assert.equal(a.size, 2)
  assert.equal(a.get('wiki/a.jpg'), b.get('wiki/a.jpg'))
  assert.equal(await signedUrl(f.sb, 'media', 'wiki/b.jpg'), a.get('wiki/b.jpg'))
  assert.equal(f.calls(), 1)
})

test('gleichzeitige Anfragen signieren einen Pfad nur einmal', async () => {
  const f = fakeClient(() => 'u-2')
  const [a, b] = await Promise.all([signedUrls(f.sb, 'media', ['news/x.jpg']), signedUrls(f.sb, 'media', ['news/x.jpg'])])
  assert.equal(f.calls(), 1)
  assert.equal(a.get('news/x.jpg'), b.get('news/x.jpg'))
})

test('andere Person übernimmt keine Adressen der vorigen', async () => {
  let uid = 'u-3'
  const f = fakeClient(() => uid)
  const a = await signedUrls(f.sb, 'media', ['wiki/c.jpg'])
  uid = 'u-4'
  const b = await signedUrls(f.sb, 'media', ['wiki/c.jpg'])
  assert.equal(f.calls(), 2)
  assert.notEqual(a.get('wiki/c.jpg'), b.get('wiki/c.jpg'))
})

test('Bucket gehört zum Schlüssel', async () => {
  const f = fakeClient(() => 'u-5')
  const a = await signedUrls(f.sb, 'media', ['x.jpg'])
  const b = await signedUrls(f.sb, 'profile-photos', ['x.jpg'])
  assert.equal(f.calls(), 2)
  assert.notEqual(a.get('x.jpg'), b.get('x.jpg'))
})
