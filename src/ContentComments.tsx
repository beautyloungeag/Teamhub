// Kommentare an News, Wissensartikeln und Terminen (Renée 02.12.: «Add a comment überall möglich, damit die
// Mitarbeiterinnen Fragen zu den Artikeln stellen oder die News kommentieren können»). Rechte liegen in der Datenbank:
// lesen und schreiben darf, wer den Inhalt sieht (content_comments + can_see_content), löschen nur die Verfasserin oder das Büro.
// Name, Zeit und Person setzt die Datenbank. Eine Mitteilung geht an die Verfasserin des Inhalts und alle, die mitschreiben.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Send, Trash2 } from 'lucide-react'
import { supabase } from './lib/supabase'
import { useApp, fmtDate, fmtTime, isoDay } from './store'
import { Avatar } from './People'

export type CommentTarget = 'news' | 'wiki' | 'event'
type Row = { id: string; author_id: string | null; author_name: string; body: string; created_at: string }

const when = (s: string) => isoDay(new Date(s)) === isoDay() ? fmtTime(s) : `${fmtDate(s, { day: '2-digit', month: '2-digit' })}, ${fmtTime(s)}`

export function ContentComments({ kind, id, title, placeholder }: { kind: CommentTarget; id: string; title?: string; placeholder?: string }) {
  const { me, staff, t } = useApp()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [v, setV] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(false)
  const alive = useRef(true)
  const load = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase.from('content_comments').select('id, author_id, author_name, body, created_at').eq('target_kind', kind).eq('target_id', id).order('created_at')
    if (alive.current) setRows((data ?? []) as Row[])
  }, [kind, id])
  useEffect(() => { alive.current = true; void load(); return () => { alive.current = false } }, [load])
  const send = async () => {
    const body = v.trim()
    if (!supabase || !body || busy) return
    setBusy(true); setError(false)
    const { error: e } = await supabase.from('content_comments').insert({ target_kind: kind, target_id: id, body, author_id: me.id })
    if (!alive.current) return
    setBusy(false)
    if (e) { setError(true); return }
    setV(''); void load()
  }
  const remove = async (cid: string) => {
    if (!supabase) return
    setRows(r => r?.filter(x => x.id !== cid) ?? null)
    await supabase.from('content_comments').delete().eq('id', cid)
    void load()
  }
  const office = me.app_role === 'buero'
  return (
    <section className="mt-8" aria-label={t('Kommentare')}>
      <h3 className="text-[15px] font-semibold text-ink">{title ?? t('Kommentare')}{rows && rows.length > 0 && <span className="text-mute font-normal"> · {rows.length}</span>}</h3>
      {rows === null ? <p className="mt-3 text-[13px] text-mute">{t('Lädt …')}</p>
        : rows.length === 0 ? <p className="mt-2 text-[13px] text-mute">{t('Noch keine Kommentare. Frag oder schreib als Erste etwas dazu.')}</p>
        : <div className="mt-2">{rows.map(c => {
            const p = c.author_id ? staff.find(s => s.id === c.author_id) : null
            const name = p ? `${p.first} ${p.last}` : c.author_name || t('Ehemalige Person')
            return <div key={c.id} className="py-2.5 border-b border-line text-[14px] flex gap-2.5">
              {p ? <Avatar s={p} photo={p.photo} size="w-8 h-8 text-[11px] shrink-0" /> : <span className="w-8 h-8 rounded-full bg-sage-100 text-mute text-[11px] flex items-center justify-center shrink-0">{name.slice(0, 1)}</span>}
              <div className="min-w-0 flex-1"><p className="text-[12.5px]"><span className="text-ink font-medium">{name}</span><span className="text-mute"> · {when(c.created_at)}</span></p>
                <p className="mt-0.5 whitespace-pre-wrap break-words">{c.body}</p></div>
              {(c.author_id === me.id || office) && <button onClick={() => void remove(c.id)} aria-label={t('Kommentar löschen')} title={t('Kommentar löschen')} className="w-8 h-8 shrink-0 flex items-center justify-center text-mute hover:text-alert"><Trash2 size={15} /></button>}
            </div>
          })}</div>}
      {error && <p role="alert" className="mt-3 text-[14px] text-alert">{t('Kommentar konnte nicht gesendet werden. Dein Entwurf bleibt erhalten. Bitte erneut versuchen.')}</p>}
      <div className="flex items-end gap-2 mt-3">
        <textarea value={v} rows={2} onChange={e => setV(e.target.value)} maxLength={4000}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(hover: hover)').matches) { e.preventDefault(); void send() } }}
          aria-label={placeholder ?? t('Kommentar schreiben …')} placeholder={placeholder ?? t('Kommentar schreiben …')} className="flex-1 min-w-0 min-h-11 max-h-40 resize-y rounded-[8px] bg-sage-50 px-3 py-2.5 text-[16px] md:text-[14px] outline-none" />
        <button disabled={busy || !v.trim()} onClick={() => void send()} aria-label={t('Kommentar senden')} className="h-11 w-11 shrink-0 rounded-[8px] bg-olive-700 text-white flex items-center justify-center disabled:opacity-40"><Send size={18} /></button>
      </div>
    </section>
  )
}
