// Bildspeicher im Service Worker (07.12.2026): ein Bild je Gerät nur einmal laden, egal wie oft
// die App neu signiert. Geprüft wird die echte public/sw.js mit nachgebautem Cache und Netz.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const HOST = 'https://vdekbelklbctqwucibzn.supabase.co'
const SIGN = HOST + '/storage/v1/object/sign/media/wiki/alle/a.jpg'

function worker() {
  const handlers: any = {}, stores = new Map<string, Map<string, Response>>(), calls: string[] = []
  let net: (url: string) => Promise<Response> = async () => new Response(new Blob(['bild']), { status: 200, headers: { 'content-type': 'image/jpeg' } })
  const caches = {
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map())
      const m = stores.get(name)!
      return { match: async (k: string) => m.get(k)?.clone(), put: async (k: string, r: Response) => { m.set(k, r) }, keys: async () => [...m.keys()], delete: async (k: string) => m.delete(k) }
    },
    delete: async (name: string) => stores.delete(name),
    keys: async () => [...stores.keys()], match: async () => undefined,
  }
  const self: any = { location: { origin: 'https://teamhub.example.invalid' }, addEventListener: (k: string, fn: any) => { handlers[k] = fn }, skipWaiting() {}, clients: { claim() {}, matchAll: async () => [] }, registration: {} }
  const fetch = async (input: any) => { const url = typeof input === 'string' ? input : input.url; calls.push(url); return net(url) }
  vm.runInNewContext(fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), { self, caches, fetch, Response, Blob, URL, Date, Number, String, Math, Promise, navigator: {}, console })
  const get = async (url: string, over: any = {}) => {
    const waits: Promise<unknown>[] = []
    let answer: Promise<Response> | undefined
    const request = { method: 'GET', url, destination: 'image', mode: 'no-cors', headers: new Headers(), ...over }
    handlers.fetch({ request, respondWith: (p: Promise<Response>) => { answer = p }, waitUntil: (p: Promise<unknown>) => waits.push(p) })
    const res = answer ? await answer : undefined
    await Promise.all(waits)
    return res
  }
  const message = async (data: any) => { let w: any; handlers.message({ data, ports: [], waitUntil: (p: any) => { w = p } }); await w }
  return { get, message, calls, stores, setNet: (f: typeof net) => { net = f } }
}

test('zweiter Abruf desselben Bildes mit neuem Token kommt aus dem Gerätespeicher', async () => {
  const w = worker()
  const a = await w.get(SIGN + '?token=eins')
  assert.equal(await a!.text(), 'bild')
  const b = await w.get(SIGN + '?token=zwei')
  assert.equal(await b!.text(), 'bild')
  assert.equal(w.calls.length, 1, 'nur ein Netzabruf')
  assert.equal(w.calls[0], SIGN + '?token=eins')
})

test('Fehlerantworten und Nicht-Bilder werden nie gespeichert', async () => {
  const w = worker()
  w.setNet(async () => new Response('{"error":"InvalidJWT"}', { status: 400, headers: { 'content-type': 'application/json' } }))
  assert.equal((await w.get(SIGN + '?token=alt'))!.status, 400)
  w.setNet(async () => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }))
  await w.get(SIGN + '?token=html')
  assert.equal(w.stores.get('teamhub-media-v1')?.size ?? 0, 0)
  w.setNet(async () => new Response(new Blob(['ok']), { status: 200, headers: { 'content-type': 'image/png' } }))
  assert.equal(await (await w.get(SIGN + '?token=neu'))!.text(), 'ok')
  assert.equal(w.calls.length, 3)
})

test('Videos, Teilabrufe, andere Hosts und eigene fetch-Aufrufe bleiben unberührt', async () => {
  const w = worker()
  assert.equal(await w.get(SIGN.replace('a.jpg', 'film.mp4') + '?token=x', { destination: 'video' }), undefined)
  assert.equal(await w.get(SIGN + '?token=x', { headers: new Headers({ range: 'bytes=0-99' }) }), undefined)
  assert.equal(await w.get('https://i.ytimg.com/vi/abc/hqdefault.jpg'), undefined)
  assert.equal(await w.get(SIGN + '?token=x', { destination: '' }), undefined)
  assert.equal(await w.get(HOST + '/storage/v1/object/public/media/x.jpg'), undefined)
  assert.equal(w.calls.length, 0)
})

test('ohne Netz hilft auch ein altes Bild, und der Speicher bleibt begrenzt', async () => {
  const w = worker()
  await w.get(SIGN + '?token=1')
  const media = w.stores.get('teamhub-media-v1')!
  // Eintrag künstlich älter als 30 Tage machen
  media.set(SIGN, new Response(new Blob(['alt']), { headers: { 'content-type': 'image/jpeg', 'x-th-at': String(Date.now() - 31 * 864e5) } }))
  w.setNet(async () => { throw new Error('offline') })
  assert.equal(await (await w.get(SIGN + '?token=2'))!.text(), 'alt')
  w.setNet(async () => new Response(new Blob(['frisch']), { status: 200, headers: { 'content-type': 'image/jpeg' } }))
  assert.equal(await (await w.get(SIGN + '?token=3'))!.text(), 'frisch')
  assert.equal(await (await w.get(SIGN + '?token=4'))!.text(), 'frisch')
  for (let i = 0; i < 405; i++) await w.get(SIGN.replace('a.jpg', `n${i}.jpg`) + '?token=t')
  assert.equal(media.size, 400)
})

test('Abmelden und Personenwechsel leeren den Bildspeicher, dieselbe Person nicht', async () => {
  const w = worker()
  await w.message({ type: 'push-identity', employeeId: 'anna' })
  await w.get(SIGN + '?token=1')
  await w.message({ type: 'push-identity', employeeId: null })
  await w.message({ type: 'push-identity', employeeId: 'anna' })
  assert.equal(w.stores.get('teamhub-media-v1')?.size, 1, 'gleiche Person: bleibt')
  await w.message({ type: 'push-identity', employeeId: 'berta' })
  assert.equal(w.stores.has('teamhub-media-v1'), false, 'andere Person: geleert')
  await w.get(SIGN + '?token=2')
  await w.message({ type: 'media-clear' })
  assert.equal(w.stores.has('teamhub-media-v1'), false, 'Abmelden: geleert')
})
