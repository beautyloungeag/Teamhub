// Team-Listen (Renée 02.12.): interne Listen je Studio, in die alle etwas eintragen können, z. B. eine Bestellungsliste.
// Jeder Eintrag trägt automatisch Person, Datum und Uhrzeit; abhaken ebenso. Stempel und Rechte setzt die Datenbank
// (team_lists, team_list_entries, Trigger team_list_stamp): sehen und schreiben darf das Studio, das Büro alles,
// Liste löschen die Person, die sie angelegt hat, oder die Leitung.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { supabase } from './lib/supabase'
import { useApp, fmtDate, fmtTime, isoDay } from './store'
import { toast } from './Toast'

type List = { id: string; branch_id: string; title: string; created_by: string | null; created_by_name: string; created_at: string }
type Entry = { id: string; list_id: string; body: string; created_by: string | null; created_by_name: string; created_at: string; done_at: string | null; done_by_name: string | null }

const stamp = (s: string) => `${isoDay(new Date(s)) === isoDay() ? '' : fmtDate(s, { day: '2-digit', month: '2-digit' }) + ', '}${fmtTime(s)}`

export function TeamLists({ compact }: { compact?: boolean }) {
  const { me, branches, t } = useApp()
  const office = me.app_role === 'buero'
  const mine = [me.branch_id, ...(me.extra ?? [])].filter(b => b !== 'buero')
  const studios = branches.filter(b => !b.is_office && (office || mine.includes(b.id)))
  const [branch, setBranch] = useState(studios.find(b => b.id === me.branch_id)?.id ?? studios[0]?.id ?? '')
  const [lists, setLists] = useState<List[] | null>(null), [entries, setEntries] = useState<Entry[]>([])
  const [openId, setOpenId] = useState<string | null>(null), [newTitle, setNewTitle] = useState(''), [adding, setAdding] = useState(false)
  const alive = useRef(true)
  const load = useCallback(async () => {
    if (!supabase || !branch) return
    const { data: ls } = await supabase.from('team_lists').select('id, branch_id, title, created_by, created_by_name, created_at').eq('branch_id', branch).is('archived_at', null).order('created_at')
    const ids = (ls ?? []).map(l => l.id)
    const { data: es } = ids.length ? await supabase.from('team_list_entries').select('id, list_id, body, created_by, created_by_name, created_at, done_at, done_by_name').in('list_id', ids).order('created_at') : { data: [] }
    if (!alive.current) return
    setLists((ls ?? []) as List[]); setEntries((es ?? []) as Entry[])
  }, [branch])
  useEffect(() => { alive.current = true; setLists(null); void load(); return () => { alive.current = false } }, [load])
  const createList = async () => {
    const title = newTitle.trim()
    if (!supabase || !title || !branch) return
    const { data, error } = await supabase.from('team_lists').insert({ branch_id: branch, title }).select('id').single()
    if (error) { toast(t('Das hat nicht geklappt'), 'error'); return }
    setNewTitle(''); setAdding(false); setOpenId(data.id); void load()
  }
  const lead = office || (me.app_role === 'filialleitung' && mine.includes(branch))
  if (!studios.length) return null
  return (
    <div>
      {studios.length > 1 && <div className="mb-4 flex gap-2 overflow-x-auto [scrollbar-width:none]">{studios.map(b =>
        <button key={b.id} onClick={() => setBranch(b.id)} className={`h-9 px-3.5 rounded-full text-[15px] shrink-0 ${b.id === branch ? 'bg-olive-700 text-white' : 'bg-white text-ink/80'}`}>{b.name}</button>)}</div>}
      {lists === null ? <p className="text-[15px] text-mute">{t('Lädt …')}</p>
        : <div className="space-y-3">
          {lists.length === 0 && <div className="rounded-[16px] bg-white p-4 text-[15.5px] text-mute">{t('Noch keine Liste. Lege zum Beispiel eine Bestellungsliste an: alle im Studio können eintragen, was fehlt.')}</div>}
          {lists.map(l => <ListCard key={l.id} l={l} entries={entries.filter(e => e.list_id === l.id)} open={openId === l.id} onToggle={() => setOpenId(openId === l.id ? null : l.id)} canDelete={lead || l.created_by === me.id} reload={load} compact={compact} />)}
          {adding ? <div className="rounded-[16px] bg-white p-3 flex gap-2">
              <input autoFocus value={newTitle} onChange={e => setNewTitle(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void createList(); if (e.key === 'Escape') setAdding(false) }} maxLength={120} placeholder={t('Name der Liste, z. B. Bestellung')} aria-label={t('Name der Liste')} className="flex-1 min-w-0 h-11 rounded-[10px] bg-sage-50 px-3 text-[16px] outline-none" />
              <button disabled={!newTitle.trim()} onClick={() => void createList()} className="h-11 px-4 rounded-[10px] bg-olive-700 text-white text-[15px] disabled:opacity-40">{t('Anlegen')}</button>
            </div>
            : <button onClick={() => setAdding(true)} className="h-11 px-4 rounded-full bg-white text-[15.5px] text-olive-800 inline-flex items-center gap-2"><Plus size={17} />{t('Neue Liste')}</button>}
        </div>}
    </div>
  )
}

function ListCard({ l, entries, open, onToggle, canDelete, reload, compact }: { l: List; entries: Entry[]; open: boolean; onToggle: () => void; canDelete: boolean; reload: () => Promise<void>; compact?: boolean }) {
  const { me, t } = useApp()
  const [v, setV] = useState(''), [busy, setBusy] = useState(false)
  const openN = entries.filter(e => !e.done_at).length
  const sorted = [...entries].sort((a, b) => Number(!!a.done_at) - Number(!!b.done_at) || a.created_at.localeCompare(b.created_at))
  const add = async () => {
    const body = v.trim()
    if (!supabase || !body || busy) return
    setBusy(true)
    const { error } = await supabase.from('team_list_entries').insert({ list_id: l.id, body })
    setBusy(false)
    if (error) { toast(t('Das hat nicht geklappt'), 'error'); return }
    setV(''); void reload()
  }
  const tick = async (e: Entry) => {
    if (!supabase) return
    const { error } = await supabase.from('team_list_entries').update({ done_at: e.done_at ? null : new Date().toISOString() }).eq('id', e.id)
    if (error) toast(t('Das hat nicht geklappt'), 'error'); void reload()
  }
  const removeEntry = async (e: Entry) => { if (!supabase) return; const { error } = await supabase.from('team_list_entries').delete().eq('id', e.id); if (error) toast(t('Das hat nicht geklappt'), 'error'); void reload() }
  const removeList = async () => {
    if (!supabase || !confirm(t('Liste „{name}“ mit allen Einträgen löschen?', { name: l.title }))) return
    const { error } = await supabase.from('team_lists').delete().eq('id', l.id)
    if (error) toast(t('Das hat nicht geklappt'), 'error'); else toast(t('Liste gelöscht')); void reload()
  }
  return <div className="rounded-[16px] bg-white overflow-hidden">
    <button onClick={onToggle} aria-expanded={open} className="w-full px-4 py-3.5 flex items-center gap-3 text-left">
      <span className="flex-1 min-w-0"><span className="block text-[17px] font-medium truncate">{l.title}</span>
        <span className="block text-[13.5px] text-mute mt-0.5">{openN ? t('{n} offen', { n: openN }) : entries.length ? t('Alles erledigt') : t('Noch leer')} · {t('von {name}', { name: l.created_by_name || t('Ehemalige Person') })}</span></span>
      {open ? <ChevronDown size={18} className="text-sage-400 shrink-0" /> : <ChevronRight size={18} className="text-sage-400 shrink-0" />}
    </button>
    {open && <div className="px-4 pb-4">
      <div className="divide-y divide-line border-t border-line">
        {sorted.map(e => <div key={e.id} className="py-2.5 flex items-start gap-3">
          <button onClick={() => void tick(e)} aria-label={e.done_at ? t('Wieder öffnen') : t('Erledigt')} className={`mt-0.5 w-6 h-6 rounded-[7px] shrink-0 flex items-center justify-center ${e.done_at ? 'bg-done text-white' : 'shadow-[inset_0_0_0_1.5px_#979E92]'}`}>{e.done_at && <Check size={14} strokeWidth={3} />}</button>
          <div className="flex-1 min-w-0">
            <p className={`text-[16px] break-words ${e.done_at ? 'line-through text-mute' : ''}`}>{e.body}</p>
            <p className="text-[12.5px] text-mute mt-0.5">{e.created_by_name || t('Ehemalige Person')} · {stamp(e.created_at)}{e.done_at && <> · {t('erledigt von {name}', { name: e.done_by_name ?? '' })}, {stamp(e.done_at)}</>}</p>
          </div>
          {(e.created_by === me.id || canDelete) && <button onClick={() => void removeEntry(e)} aria-label={t('Eintrag löschen')} className="w-8 h-8 shrink-0 flex items-center justify-center text-mute hover:text-alert"><Trash2 size={15} /></button>}
        </div>)}
      </div>
      <div className="mt-3 flex gap-2">
        <input value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void add() }} maxLength={500} placeholder={t('Eintragen, z. B. Wattepads nachbestellen')} aria-label={t('Neuer Eintrag')} className={`flex-1 min-w-0 h-11 rounded-[10px] bg-sage-50 px-3 ${compact ? 'text-[14px]' : 'text-[16px]'} outline-none`} />
        <button disabled={busy || !v.trim()} onClick={() => void add()} aria-label={t('Eintragen')} className="h-11 w-11 rounded-[10px] bg-olive-700 text-white flex items-center justify-center disabled:opacity-40"><Plus size={18} /></button>
      </div>
      {canDelete && <button onClick={() => void removeList()} className="mt-3 text-[13.5px] text-mute hover:text-alert inline-flex items-center gap-1.5"><Trash2 size={13} />{t('Liste löschen')}</button>}
    </div>}
  </div>
}
