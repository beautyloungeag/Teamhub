// Signierte Bildadressen mit Zwischenspeicher (07.12.2026, Supabase-Datenverkehr 266 % des Pro-Kontingents).
//
// Vorher signierte die App bei jedem Neuladen (alle 2 Minuten und bei jedem Zurückwechseln) alle
// Bilder neu. Jede Adresse hatte dadurch ein neues Token, der Browser kannte sie nicht und lud
// jedes sichtbare Bild in voller Größe erneut: rund 230 Downloads je Wiki-Titelbild am Tag,
// 23 GB pro Tag allein für die Wiki-Bilder.
//
// Jetzt gilt eine signierte Adresse 24 Stunden und wird bis drei Stunden vor Ablauf
// wiederverwendet, auch nach einem Neustart der App (localStorage, je angemeldeter Person).
// Gleiche Adresse heißt: Das Handy nimmt das Bild aus seinem Zwischenspeicher
// (Cache-Control der Dateien: max-age=604800 bei neuen Uploads).
// Der Client wird übergeben statt importiert, damit die Tests ihren nachgebauten Client benutzen.
import type { SupabaseClient } from '@supabase/supabase-js'

const TTL = 24 * 3600
const RENEW_BEFORE = 3 * 3600
const KEY = 'th-signed-urls-v1'
const MAX_ENTRIES = 3000

type Entry = { url: string; exp: number }
let owner: string | null = null
let cache: Record<string, Entry> = {}
const inflight = new Map<string, Promise<string | null>>()

const now = () => Math.floor(Date.now() / 1000)

async function ensureOwner(sb: SupabaseClient) {
  let uid = ''
  try { const { data } = await sb.auth.getSession(); uid = data.session?.user?.id ?? '' } catch { uid = '' }
  if (uid === owner) return
  // Andere Person oder abgemeldet: nichts aus dem alten Speicher übernehmen
  owner = uid
  cache = {}
  if (!uid) return
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (raw?.uid === uid && raw.entries && typeof raw.entries === 'object') {
      const t = now()
      for (const [k, e] of Object.entries(raw.entries as Record<string, Entry>)) if (e?.url && e.exp - t > RENEW_BEFORE) cache[k] = e
    }
  } catch { cache = {} }
}

function save() {
  if (!owner) return
  try {
    const keys = Object.keys(cache)
    if (keys.length > MAX_ENTRIES) for (const k of keys.sort((a, b) => cache[a].exp - cache[b].exp).slice(0, keys.length - MAX_ENTRIES)) delete cache[k]
    localStorage.setItem(KEY, JSON.stringify({ uid: owner, entries: cache }))
  } catch { /* Speicher voll oder privat: dann eben nur im Arbeitsspeicher */ }
}

/** Signierte Adressen für mehrere Pfade eines Buckets. Fehlende Pfade (kein Recht, gelöscht) fehlen in der Antwort. */
export async function signedUrls(sb: SupabaseClient | null, bucket: string, paths: (string | null | undefined)[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const wanted = [...new Set(paths.filter((p): p is string => !!p && !/^https?:/.test(p)))]
  if (!sb || !wanted.length) return out
  await ensureOwner(sb)
  const t = now(), need: string[] = [], waits: Promise<void>[] = []
  for (const p of wanted) {
    const k = `${bucket}/${p}`, e = cache[k]
    if (e && e.exp - t > RENEW_BEFORE) out.set(p, e.url)
    else if (inflight.has(k)) waits.push(inflight.get(k)!.then(u => { if (u) out.set(p, u) }))
    else need.push(p)
  }
  if (need.length) {
    const job = sb.storage.from(bucket).createSignedUrls(need, TTL).then(({ data }) => {
      const got = new Map<string, string>()
      for (const x of data ?? []) if (x.signedUrl && x.path) { got.set(x.path, x.signedUrl); cache[`${bucket}/${x.path}`] = { url: x.signedUrl, exp: t + TTL } }
      save()
      return got
    }).catch(() => new Map<string, string>())
    for (const p of need) inflight.set(`${bucket}/${p}`, job.then(m => m.get(p) ?? null))
    const got = await job
    for (const p of need) inflight.delete(`${bucket}/${p}`)
    got.forEach((u, p) => out.set(p, u))
  }
  await Promise.all(waits)
  return out
}

export async function signedUrl(sb: SupabaseClient | null, bucket: string, path: string | null | undefined): Promise<string | null> {
  if (!path) return null
  return (await signedUrls(sb, bucket, [path])).get(path) ?? null
}

/** Als Objekt für Komponenten, die { pfad: adresse } erwarten. */
export async function signedUrlRecord(sb: SupabaseClient | null, bucket: string, paths: (string | null | undefined)[]): Promise<Record<string, string>> {
  return Object.fromEntries(await signedUrls(sb, bucket, paths))
}
