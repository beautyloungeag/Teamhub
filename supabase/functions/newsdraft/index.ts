// Marc entwirft News fürs Büro (Update-Meeting 25.09.): Text aus einer Stichwortangabe und auf Wunsch ein Bild.
// Nur Rolle Büro. Veröffentlicht wird nichts – das Büro prüft und schickt selbst ab.
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { aiJson } from '../_shared/openai.ts'

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const url = Deno.env.get('SUPABASE_URL')!, anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const user = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
  const { data: me } = await user.rpc('current_employee')
  if (me?.app_role !== 'buero' && me?.app_role !== 'filialleitung') return json({ ok: false, error: 'forbidden' }, 403)
  const body = await req.json().catch(() => ({}))

  if (body.action === 'text') {
    const brief = String(body.brief ?? '').slice(0, 3000)
    if (brief.trim().length < 3) return json({ ok: false, error: 'empty' }, 400)
    try {
      const out = await aiJson<{ title: string; teaser: string; body: string; image_prompt: string }>([
        'Du schreibst interne News für das Team der Beautylounge AG, sechs Kosmetikstudios in der Region Basel (rund 50 Mitarbeiterinnen).',
        'Stil: freundlich, klar und kurz, Schweizer Hochdeutsch (ss statt ß), das Team wird mit „ihr“ angesprochen. Keine Emojis, keine Floskeln, keine Ausrufezeichen-Ketten.',
        'Höchstens 120 Wörter im Text, Absätze mit einer Leerzeile getrennt. Erfinde keine Daten, Preise oder Namen, die nicht in der Vorgabe stehen.',
        'Titel höchstens 60 Zeichen, Kurzfassung höchstens 140 Zeichen.',
        'image_prompt: kurze englische Bildbeschreibung für ein ruhiges, hochwertiges Foto passend zur News (warmes Licht, Kosmetikstudio, keine Schrift im Bild, keine erkennbaren Gesichter).',
        'Gib nur JSON zurück: {"title":string,"teaser":string,"body":string,"image_prompt":string}',
      ].join('\n'), `Vorgabe vom Büro:\n${brief}`)
      return json({ ok: true, title: String(out.title ?? ''), teaser: String(out.teaser ?? ''), body: String(out.body ?? ''), image_prompt: String(out.image_prompt ?? '') })
    } catch { return json({ ok: false, error: 'ai_unavailable' }, 503) }
  }

  // News aus einem Wissensartikel oder einer Schulung (Renée 02.12.): Jarvis fasst zusammen, die News verweist darauf.
  // Gelesen wird mit den Rechten der Person (RLS), das Titelbild wird in den News-Ordner kopiert.
  if (body.action === 'from') {
    const articleId = typeof body.article_id === 'string' ? body.article_id : null, eventId = typeof body.event_id === 'string' ? body.event_id : null
    if (!articleId === !eventId) return json({ ok: false, error: 'bad_request' }, 400)
    let source = '', image: string | null = null, kind: 'wiki' | 'event' = 'wiki'
    if (articleId) {
      const { data: a } = await user.from('wiki_articles').select('id, title, category, intro, body, cover_path, access_level').eq('id', articleId).maybeSingle()
      if (!a) return json({ ok: false, error: 'not_found' }, 404)
      source = `Wissensartikel „${a.title}“ (Thema ${a.category})\nKurzfassung: ${a.intro ?? ''}\n\n${String(a.body ?? '').slice(0, 12000)}`
      image = a.access_level === 'alle' ? a.cover_path : null
    } else {
      kind = 'event'
      const { data: e } = await user.from('events').select('id, title, kind, description, starts_at, ends_at, place, link, register_until, image_path').eq('id', eventId).maybeSingle()
      if (!e) return json({ ok: false, error: 'not_found' }, 404)
      const f = (d: string | null) => d ? new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(d)) : ''
      source = `${e.kind} „${e.title}“\nWann: ${f(e.starts_at)}${e.ends_at ? ' bis ' + f(e.ends_at) : ''}\nOrt: ${e.place ?? ''}${e.register_until ? '\nAnmeldung bis: ' + f(e.register_until) : ''}\n\n${String(e.description ?? '').slice(0, 6000)}`
      image = e.image_path
    }
    try {
      const out = await aiJson<{ title: string; teaser: string; body: string }>([
        'Du schreibst interne News für das Team der Beautylounge AG, sechs Kosmetikstudios in der Region Basel.',
        kind === 'wiki'
          ? 'Aus einem Wissensartikel machst du eine kurze News: was ist neu oder wichtig, das Wesentliche in drei bis fünf Sätzen. Am Ende ein Satz, dass der ganze Artikel im Wissen steht (die App zeigt darunter einen Knopf «Zum Artikel»).'
          : 'Aus einer Schulung oder einem Termin machst du eine kurze Ankündigung: worum geht es, für wen, wann und wo. Am Ende ein Satz, dass man sich in der App anmelden kann (die App zeigt darunter einen Knopf «Zur Schulung»).',
        'Stil: freundlich, klar, Schweizer Hochdeutsch (ss statt ß), das Team wird mit „ihr“ angesprochen. Keine Emojis, keine Floskeln.',
        'Höchstens 90 Wörter im Text, Absätze mit einer Leerzeile. Nur Fakten aus der Vorlage, nichts erfinden.',
        'Titel höchstens 60 Zeichen, Kurzfassung höchstens 140 Zeichen.',
        'Gib nur JSON zurück: {"title":string,"teaser":string,"body":string}',
      ].join('\n'), source)
      let path: string | null = null
      if (image) {
        const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
        const { data: blob } = await admin.storage.from('media').download(image)
        if (blob) {
          const ext = (image.split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
          const target = `news/${new Date().toISOString().slice(0, 10)}-${crypto.randomUUID().slice(0, 8)}.${ext}`
          const { error } = await admin.storage.from('media').upload(target, blob, { contentType: blob.type || 'image/jpeg' })
          if (!error) path = target
        }
      }
      return json({ ok: true, title: String(out.title ?? ''), teaser: String(out.teaser ?? ''), body: String(out.body ?? ''), image_path: path, article_id: articleId, event_id: eventId })
    } catch { return json({ ok: false, error: 'ai_unavailable' }, 503) }
  }

  if (body.action === 'image') {
    const prompt = String(body.prompt ?? '').slice(0, 1500)
    const key = Deno.env.get('OPENAI_API_KEY')
    if (!key || !prompt.trim()) return json({ ok: false, error: 'empty' }, 400)
    try {
      const r = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: Deno.env.get('IMAGE_MODEL') ?? 'gpt-image-2.5-sunburst', prompt: `${prompt}. Calm premium photography, natural light, muted olive and stone tones, no text, no logos, no recognizable faces.`, size: '1536x1024', n: 1 }),
        signal: AbortSignal.timeout(120000),
      })
      if (!r.ok) throw new Error(`openai_${r.status}`)
      const b64 = (await r.json()).data?.[0]?.b64_json
      if (!b64) throw new Error('no_image')
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
      const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
      const path = `news/${new Date().toISOString().slice(0, 10)}-${crypto.randomUUID().slice(0, 8)}.png`
      const { error } = await admin.storage.from('media').upload(path, bytes, { contentType: 'image/png' })
      if (error) throw error
      return json({ ok: true, path })
    } catch (e) { return json({ ok: false, error: 'ai_unavailable', detail: String(e) }, 503) }
  }
  // Titelbild für einen Wissensartikel aus seinem Inhalt (Büro 19.11.): erst eine Bildidee aus Titel und Text, dann das Bild.
  // Ablage unter wiki/<Sichtbarkeit>/, damit die Leserechte des Artikels auch für sein Titelbild gelten.
  if (body.action === 'cover') {
    if (me?.app_role !== 'buero') return json({ ok: false, error: 'forbidden' }, 403)
    const title = String(body.title ?? '').slice(0, 200), intro = String(body.intro ?? '').slice(0, 400), text = String(body.text ?? '').slice(0, 1500), topic = String(body.topic ?? '').slice(0, 80)
    const level = ['alle', 'filialleitung', 'buero'].includes(body.level) ? body.level : 'alle'
    const key = Deno.env.get('OPENAI_API_KEY')
    if (!key || !title.trim()) return json({ ok: false, error: 'empty' }, 400)
    try {
      const idea = await aiJson<{ image_prompt: string }>([
        'Du beschreibst ein Titelbild für einen internen Wissensartikel der Beautylounge AG (Kosmetikstudios in der Region Basel).',
        'image_prompt: eine kurze englische Bildbeschreibung (höchstens 60 Wörter) für ein ruhiges, hochwertiges Foto, das das Thema des Artikels zeigt: ein konkretes Motiv aus dem Studioalltag, warmes natürliches Licht.',
        'Keine Schrift im Bild, keine Logos, keine erkennbaren Gesichter, keine Markennamen.',
        'Gib nur JSON zurück: {"image_prompt":string}',
      ].join('\n'), `Thema: ${topic}\nTitel: ${title}\nKurzfassung: ${intro}\nTextanfang: ${text}`)
      const prompt = String(idea.image_prompt ?? '').slice(0, 1200) || title
      const r = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: Deno.env.get('IMAGE_MODEL') ?? 'gpt-image-2.5-sunburst', prompt: `${prompt}. Calm premium photography, natural light, muted olive and stone tones, no text, no logos, no recognizable faces.`, size: '1536x1024', n: 1 }),
        signal: AbortSignal.timeout(120000),
      })
      if (!r.ok) throw new Error(`openai_${r.status}`)
      const b64 = (await r.json()).data?.[0]?.b64_json
      if (!b64) throw new Error('no_image')
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
      const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
      const path = `wiki/${level}/${Date.now()}-titelbild-${crypto.randomUUID().slice(0, 8)}.png`
      const { error } = await admin.storage.from('media').upload(path, bytes, { contentType: 'image/png' })
      if (error) throw error
      return json({ ok: true, path })
    } catch (e) { return json({ ok: false, error: 'ai_unavailable', detail: String(e) }, 503) }
  }
  return json({ ok: false, error: 'unknown_action' }, 400)
})
