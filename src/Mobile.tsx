import { captureAccountScope, isCurrentAccountScope, onAccountScopeChange } from './lib/account-scope'
import { weekdaysOf } from './lib/recurrence'
import { DESKTOP_MEDIA, scrollInPane } from './lib/mobile-viewport'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import {
  Home, ListChecks, BookOpen, LayoutGrid, Sparkles, ChevronLeft, ChevronRight, Check, Camera, MapPin, Users,
  Search, Lightbulb, AlertTriangle, CalendarDays, Send, Newspaper, Plane, Play, Video,
  ArrowUp, ArrowUpRight, LogOut, Phone, ArrowBigUp, GraduationCap, Link2, Lock, FileText, Smartphone, ExternalLink, Monitor,
  TrendingUp, MessageCircle, Clock, Share2, Circle, Mail, X, ChevronDown, Layers, Flame, ChevronsLeft, Bell } from 'lucide-react'
import { useAuth } from './lib/auth'
import { supabase } from './lib/supabase'
import { phorest, type MyDay, type StaffWeek, type ClientHit, type ClientHistory } from './lib/phorest'
import { pushState, enablePush, disablePush, testPush, reportDevice, isStandalone, isIOS, isAndroid, canPromptInstall, promptInstall, type PushState } from './lib/push'
import { useApp, isoDay, addDays, zurichHour, type Lang, type News, type WikiArticle, type WikiBlock, type ItemMedia, type Staff, type Ticket } from './store'
import { Terminbuch, EventCalendar } from './Calendar'
import { TONE, toneOf, type Tone } from './tones'
import { tr, locale } from './lib/i18n'
import { emojiOf, AREAS, areaOf, fuzzyIncludes } from './lib/wiki'
import { wikiProgress } from './lib/wiki-progress'
import { areaLook } from './lib/area-look'
import { slidesOf, type Slide, type SlideBody } from './lib/wiki-slides'
import { ViewportOverlay } from './ViewportOverlay'
import { ChatHub, ChatRoom, useChatUnread } from './Chats'
import { ContentComments } from './ContentComments'
import { TeamLists } from './TeamLists'
import { assignedToEvent, eventPhoto } from './lib/event-access'
import { celebrate } from './lib/celebrate'
import { TimeView } from './Time'
import { Inbox, MailRead, useMailUnread, type MailItem } from './Mail'
import { ContactLocked } from './ContactLock'
import { BMark } from './Logo'
import { Comments, Media } from './TicketParts'
import { QuizRunner } from './QuizRunner'
import { PollForm } from './Poll'
import { MyPerformance } from './Performance'
import { BenniChat, openNewBenniChat, askBenniOnce, BenniWorking, BenniText, type Step } from './BenniChat'
import { MyTodos, useTodos, isForMe, isLate, useDue, reloadTodos } from './Todos'
import { Avatar, ContactRow } from './People'
import { SideNav } from './Nav'
import { useStandbyRequests, answerStandby, reloadStandby, timeSpan } from './standby'
export { Avatar }
import { toast } from './Toast'

// Name des KI-Reiters (im Vertrag „Marc Beau“, im abgestimmten Prototyp „Marc“)
export const ASSISTANT = 'Marc'
// Im Backoffice heisst der Assistent Jarvis (Inhaberin 19.11.): er bedient das Backoffice, Marc bleibt der Assistent der Mitarbeiterinnen in der App.
export const OFFICE_ASSISTANT = 'Jarvis'

type Tab = 'home' | 'tasks' | 'ai' | 'wiki' | 'menu'
type Sub = null | { k: 'news-list' } | { k: 'news'; item: News } | { k: 'wiki'; item: WikiArticle } | { k: 'wiki-cat'; key: string; name: string } | { k: 'onboarding' } | { k: 'team' } | { k: 'profile'; item: Staff }
  | { k: 'me' } | { k: 'conn' } | { k: 'book' } | { k: 'tickets'; learning?: boolean } | { k: 'ticket'; id: string } | { k: 'clients'; cid?: string } | { k: 'events'; focus?: string } | { k: 'inbox' } | { k: 'time' } | { k: 'install' } | { k: 'perf' }
  | { k: 'marc' } | { k: 'chat'; id: string } | { k: 'area'; key: string } | { k: 'mail'; uid: number; item?: MailItem }


export default function Mobile({ onSwitch }: { onSwitch?: () => void }) {
  const { signOut } = useAuth()
  return <Shell onLogout={signOut} onSwitch={onSwitch} />
}

/* ---------- Primitives ---------- */
const Card = ({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick?: () => void }) =>
  onClick ? <button onClick={onClick} className={`w-full text-left rounded-[16px] bg-white ${className}`}>{children}</button>
    : <div className={`rounded-[16px] bg-white ${className}`}>{children}</div>
const Row = ({ icon, title, sub, onClick, right }: { icon?: ReactNode; title: string; sub?: string; onClick?: () => void; right?: ReactNode }) => (
  <button onClick={onClick} className="w-full flex items-center gap-3 px-4 py-3.5 text-left">
    {icon && <span className="min-w-6 flex items-center justify-center text-olive-700 shrink-0">{icon}</span>}
    <span className="flex-1 min-w-0"><span className="block text-[17px] truncate">{title}</span>{sub && <span className="block text-[13px] text-mute truncate mt-0.5">{sub}</span>}</span>
    {right ?? <ChevronRight size={18} className="text-sage-400 shrink-0" />}
  </button>
)
const List = ({ children }: { children: ReactNode }) => <Card className="divide-y divide-sage-50 overflow-hidden">{children}</Card>
const Title = ({ children, sub, right }: { children: ReactNode; sub?: string; right?: ReactNode }) => (
  <div className="mobile-page-head px-5 pt-3 pb-4 flex flex-wrap items-end justify-between gap-3">
    <div className="mobile-page-title min-w-0 flex-1">{sub && <p className="text-[14.5px] text-mute">{sub}</p>}<h1 className="text-[30px] leading-tight">{children}</h1></div>{right}
  </div>
)
const Label = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div className="flex items-baseline justify-between mt-8 mb-2.5 px-1"><h2 className="rubric text-ink/70">{children}</h2>{action}</div>
)
const Chips = ({ items, value, onChange, label = x => x }: { items: string[]; value: string; onChange: (v: string) => void; label?: (x: string) => string }) => (
  <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5">
    {items.map(x => <button key={x} onClick={() => onChange(x)} className={`shrink-0 px-3.5 h-8 rounded-full text-[14.5px] transition ${value === x ? 'bg-olive-700 text-white' : 'bg-white text-ink'}`}>{label(x)}</button>)}
  </div>
)
const Btn = ({ children, onClick, ghost, disabled }: { children: ReactNode; onClick?: () => void; ghost?: boolean; disabled?: boolean }) =>
  <button disabled={disabled} onClick={onClick} className={`w-full h-12 rounded-2xl font-medium flex items-center justify-center gap-2 disabled:opacity-60 ${ghost ? 'bg-white text-ink' : 'bg-olive-700 text-white'}`}>{children}</button>
const SearchBox = ({ value, onChange, placeholder, onSubmit }: { value: string; onChange: (v: string) => void; placeholder: string; onSubmit?: () => void }) => (
  <div className="min-w-0 h-11 rounded-2xl bg-white px-3.5 flex items-center gap-2"><Search size={18} className="text-mute shrink-0" />
    <input value={value} onChange={e => onChange(e.target.value)} aria-label={placeholder} placeholder={placeholder} enterKeyHint={onSubmit ? 'search' : 'done'} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (onSubmit) onSubmit(); else e.currentTarget.blur() } }} className="min-w-0 flex-1 bg-transparent outline-none text-[17px] placeholder:text-mute" /></div>
)
const Empty = ({ children }: { children: ReactNode }) => <p className="px-4 py-4 text-[15.5px] text-mute">{children}</p>

const live = (ns: News[]) => ns.filter(n => new Date(n.publishAt).getTime() <= Date.now())

/* ---------- Shell ---------- */
function Shell({ onLogout, onSwitch }: { onLogout: () => void; onSwitch?: () => void }) {
  const { t, read, news: allNews, loading, reload, wiki } = useApp()
  const news = live(allNews)
  const [tab, setTab] = useState<Tab>('home')
  const [stack, setStack] = useState<Sub[]>([])
  const sub = stack[stack.length - 1] ?? null
  const stackRef = useRef(stack); stackRef.current = stack
  const chatUnread = useChatUnread()
  const scroller = useRef<HTMLDivElement>(null)
  const top = () => requestAnimationFrame(() => scroller.current?.scrollTo({ top: 0 }))
  // Jeder Unterbildschirm ist ein Eintrag im Browser-Verlauf: so führt die Zurück-Geste (Android) eine Ebene zurück
  const open = (s: Sub) => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); setStack(st => [...st, s]); history.pushState({ th: 1 }, ''); top() }
  const dismissInput = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() }
  const back = () => { dismissInput(); history.back() }
  const go = (x: Tab) => { dismissInput(); const n = stack.length; setStack([]); setTab(x); top(); if (n) history.go(-n) }
  useEffect(() => { const onPop = () => { setStack(st => st.slice(0, -1)); top() }; window.addEventListener('popstate', onPop); return () => window.removeEventListener('popstate', onPop) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const mustOpen = news.filter(n => n.mustRead && !read.has(n.id)).length
  // Tipp auf eine Mitteilung: ?open=news:<id> | ticket:<id> | events | tickets. Unbekannte News: erst neu laden.
  const newsRef = useRef(allNews); newsRef.current = allNews
  const wikiRef = useRef(wiki); wikiRef.current = wiki
  const [pendingNews, setPendingNews] = useState<string | null>(null)
  useEffect(() => { if (!pendingNews) return; const n = allNews.find(x => x.id === pendingNews); if (n) { setPendingNews(null); open({ k: 'news', item: n }) } }, [allNews, pendingNews]) // eslint-disable-line react-hooks/exhaustive-deps
  const openUrl = (u: string) => {
    const o = new URL(u, location.origin).searchParams.get('open') ?? ''
    if (o.startsWith('news:')) { const n = newsRef.current.find(x => x.id === o.slice(5)); if (n) open({ k: 'news', item: n }); else { setPendingNews(o.slice(5)); reload() } }
    else if (o.startsWith('ticket:')) { reload(); open({ k: 'ticket', id: o.slice(7) }) }
    else if (o.startsWith('chat:')) { go('ai'); open({ k: 'chat', id: o.slice(5) }) }
    else if (o.startsWith('wiki:')) { const w = wikiRef.current.find(x => x.id === o.slice(5)); if (w) open({ k: 'wiki', item: w }); else go('wiki') }
    else if (o.startsWith('events')) open({ k: 'events', focus: o.startsWith('events:') ? o.slice(7) : undefined }); else if (o === 'tickets') open({ k: 'tickets' })
    else if (o === 'todos') { tasksView = 'me'; reloadTodos(); go('tasks') }
    else if (o === 'standby') { reloadStandby(); go('home') }
    else if (o === 'tasks') { tasksView = 'studio'; go('tasks') }
    else if (o === 'perf') open({ k: 'perf' })
    // Direktlinks aus Unterlagen und Schulungen
    else if (o === 'home' || o === 'ai' || o === 'wiki' || o === 'menu' || o === 'chats') go(o === 'chats' ? 'ai' : o)
    else if (o === 'benni' || o === 'marc') { go('ai'); open({ k: 'marc' }) }
    else if (o === 'onboarding' || o === 'book' || o === 'me' || o === 'team' || o === 'install' || o === 'news-list' || o === 'conn' || o === 'time' || o === 'inbox') open({ k: o })
    else if (o === 'clients') open({ k: 'clients' })
  }
  // „Mit Marc lernen“ aus dem Onboarding: in den Marc-Reiter wechseln, die Frage stellt der Reiter selbst
  useEffect(() => { const f = () => { if (stackRef.current[stackRef.current.length - 1]?.k !== 'marc') { go('ai'); open({ k: 'marc' }) } }; window.addEventListener('th-benni', f); return () => window.removeEventListener('th-benni', f) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    reportDevice()
    if (location.search.includes('open=') && !loading) { openUrl(location.href); history.replaceState(null, '', '/') }
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'open') { window.dispatchEvent(new Event('th-open-app')); openUrl(e.data.url) } }
    navigator.serviceWorker?.addEventListener('message', onMsg)
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg)
  }, [loading]) // eslint-disable-line react-hooks/exhaustive-deps

  let screen: ReactNode
  switch (sub?.k) {
    case 'news-list': screen = <NewsList open={open} />; break
    case 'news': screen = <NewsDetail n={sub.item} open={open} />; break
    case 'wiki': screen = <WikiDetail a={sub.item} />; break
    case 'wiki-cat': screen = <WikiCategory k={sub.key} name={sub.name} open={open} />; break
    case 'onboarding': screen = <Onboarding open={open} />; break
    case 'team': screen = <Team open={open} />; break
    case 'profile': screen = <Profile s={sub.item} open={open} />; break
    case 'me': screen = <MyProfile />; break
    case 'tickets': screen = <Tickets open={open} learning={sub.learning} />; break
    case 'marc': screen = <AI open={open} onBack={back} />; break
    case 'chat': screen = <ChatRoom id={sub.id} onBack={back} />; break
    case 'area': screen = <WikiArea k={sub.key} open={open} />; break
    case 'ticket': screen = <TicketDetail id={sub.id} />; break
    case 'clients': screen = <ClientHistoryView cid={sub.cid} />; break
    case 'events': screen = <Events focus={sub.focus} />; break
    case 'conn': screen = <Connections />; break
    case 'book': screen = <div className="calendar-screen h-full min-h-0 flex flex-col px-4 pb-3"><div className="chat-app-header shrink-0"><button onClick={back} className="h-11 flex items-center text-sage-800"><ChevronLeft size={22} />{t('Zurück')}</button><h1 className="text-[26px] font-medium tracking-tight mb-3">{t('Kundentermine')}</h1></div><div className="flex-1 min-h-0"><Terminbuch compact /></div></div>; break
    case 'inbox': screen = <Inbox onOpen={(uid, item) => open({ k: 'mail', uid, item })} />; break
    case 'mail': screen = <MailRead uid={sub.uid} item={sub.item} />; break
    case 'time': screen = <TimeView />; break
    case 'install': screen = <Install />; break
    case 'perf': screen = <MyPerformance />; break
    default:
      screen = tab === 'home' ? <Today open={open} go={go} /> : tab === 'tasks' ? <Tasks open={open} /> : tab === 'ai' ? <ChatHub onOpenMarc={() => open({ k: 'marc' })} onOpenRoom={id => open({ k: 'chat', id })} onOpenTickets={() => open({ k: 'tickets' })} />
        : tab === 'wiki' ? <Wiki open={open} /> : <MenuView open={open} onLogout={onLogout} onSwitch={onSwitch} />
  }
  const key = (sub ? sub.k + ('item' in sub ? String((sub.item as { id?: string }).id) : '') : tab) + stack.length
  // Chats (Team + Marc angeheftet) statt eines eigenen Marc-Reiters, Fokus auf Austausch im Team (Inhaberin 21.10.)
  const nav: [Tab, string, typeof Home][] = [['home', 'Heute', Home], ['tasks', 'Aufgaben', ListChecks], ['ai', 'Chats', MessageCircle], ['wiki', 'Wissen', BookOpen], ['menu', 'Menü', LayoutGrid]]
  const full = !loading && (sub?.k === 'marc' || sub?.k === 'chat' || sub?.k === 'book')
  return (
    <div className="app-mobile-root w-full min-w-0 flex-1 min-h-0 flex">
      {/* Desktop: Navigation als Seitenleiste wie im Backoffice, zuklappbar */}
      <div className="hidden md:flex">
        <SideNav
          items={nav.map(([x, label, Icon]) => ({ key: x, label: t(label), active: tab === x && (!sub || x === 'ai' && (sub.k === 'marc' || sub.k === 'chat')), dot: (x === 'home' && mustOpen > 0) || (x === 'ai' && chatUnread > 0), onClick: () => go(x),
            icon: <Icon size={18} strokeWidth={1.6} /> }))}
          extra={onSwitch ? [{ key: 'switch', label: t('Verwaltung'), icon: <Monitor size={18} strokeWidth={1.6} />, onClick: onSwitch }] : []}
          onProfile={() => open({ k: 'me' })} profileActive={sub?.k === 'me'} onLogout={onLogout} />
      </div>
      <div className="app-column relative flex-1 min-w-0 min-h-0 flex flex-col">
        {/* Marc und Team-Chats füllen die ganze Fläche und scrollen selbst (Eingabe unten) */}
        <div ref={scroller} className={`app-content-scroll min-h-0 min-w-0 w-full flex-1 no-scrollbar bg-sage-50 ${full ? 'overflow-hidden' : 'overflow-y-auto'}`}>
          {full ? screen : (
          <div className="app-page min-w-0 w-full md:mx-auto md:max-w-[760px]">
            <div className="app-top-space md:h-8" />
            {sub && <div className="px-3 pb-1 flex items-center justify-between">
              <button onClick={back} className="h-11 px-1 flex items-center gap-0.5 text-sage-800 text-[17px]"><ChevronLeft size={22} />{t('Zurück')}</button>
              <div className="flex items-center gap-2">
                {/* Im Artikel: Marc als Symbol oben statt eigenem Knopf unten (Aleksa 26.10.) */}
                {sub.k === 'wiki' && !sub.item.fromNews && <button onClick={() => openNewBenniChat(t('Ich lese gerade „{title}“. Fass mir die wichtigsten Punkte kurz zusammen, danach habe ich eine Frage.', { title: sub.item.title }))} aria-label={t('Frage an Marc')} title={t('Frage an Marc')} className={`w-11 h-11 rounded-full flex items-center justify-center ${TONE.note.bg} ${TONE.note.fg}`}><Sparkles size={19} /></button>}
                {/* Schnell zurück zur Startseite (Renée 20.10.) */}
                <button onClick={() => go('home')} aria-label={t('Zur Startseite')} className="w-11 h-11 rounded-full bg-white text-olive-800 flex items-center justify-center"><Home size={20} /></button>
              </div>
            </div>}
            {loading ? <p className="px-5 pt-10 text-mute">{t('Lädt …')}</p> :
              <motion.div key={key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
                {screen}
              </motion.div>}
          </div>)}
        </div>
        <nav className="app-bottom-nav md:hidden shrink-0 bg-white border-t border-line px-3 pt-2 grid grid-cols-5 items-end">
          {nav.map(([x, label, Icon]) => {
            const on = tab === x && (!sub || x === 'ai' && (sub.k === 'marc' || sub.k === 'chat'))
            return (
              <button key={x} onClick={() => go(x)} className={`relative flex flex-col items-center gap-1 py-1 text-[12px] ${on ? 'text-olive-800' : 'text-mute'}`}>
                <Icon size={22} strokeWidth={on ? 2.2 : 1.7} />{t(label)}
                {((x === 'home' && mustOpen > 0) || (x === 'ai' && chatUnread > 0)) && <span className={`absolute top-0.5 right-[28%] w-2 h-2 rounded-full ${x === 'ai' ? 'bg-duty' : 'bg-brass'}`} />}
              </button>
            )
          })}
        </nav>
      </div>
    </div>
  )
}

/* ---------- Aushilfe gesucht (auf Heute) ---------- */
function StandbyAsk() {
  const { me, standby, branches, t } = useApp()
  const { requests, responses } = useStandbyRequests()
  const [busy, setBusy] = useState<string | null>(null)
  const today = isoDay()
  const myDays = new Set(standby.filter(x => x.employee_id === me.id).map(x => x.day))
  const mine = (id: string) => responses.find(r => r.request_id === id && r.employee_id === me.id)?.answer
  const list = requests.filter(r => r.day >= today && r.created_by !== me.id && (r.filled_by === me.id
    || (r.status === 'offen' && (r.to_all || myDays.has(r.day)) && (!r.skill || me.skills.includes(r.skill)) && mine(r.id) !== 'nein')))
  if (!list.length) return null
  const when = (d: string) => new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(d + 'T12:00:00Z'))
  const say = async (id: string, a: 'ja' | 'nein' | null) => { setBusy(id); const ok = await answerStandby(id, me.id, a); setBusy(null); if (!ok) toast(t('Das hat nicht geklappt'), 'error'); else if (a === 'ja') toast(t('Danke, deine Zusage ist angekommen')) }
  return (<>
    <h2 className="mt-8 mb-2.5 px-1 rubric text-brass">{t(list.every(r => r.filled_by === me.id) ? 'Aushilfe' : 'Aushilfe gesucht')}</h2>
    <div className="space-y-2.5">{list.map(r => { const studio = branches.find(b => b.id === r.branch_id)?.name ?? '', a = mine(r.id)
      const detail = [when(r.day), timeSpan(r), r.skill].filter(Boolean).join(' · ')
      if (r.filled_by === me.id) return <div key={r.id} className="rounded-[16px] bg-olive-800 text-white p-4"><p className="text-[14.5px] text-sage-200">{t('Du hilfst aus')}</p><p className="mt-0.5 text-[17.5px] font-medium">{studio}</p><p className="text-[15.5px] text-sage-200 mt-0.5">{detail}</p>{r.note && <p className="text-[15.5px] mt-2">{r.note}</p>}</div>
      return <div key={r.id} className="rounded-[16px] bg-white p-4">
        <p className="text-[17.5px] font-medium">{t('{studio} sucht Aushilfe', { studio })}</p>
        <p className="text-[15.5px] text-mute mt-0.5">{detail}</p>
        {r.note && <p className="text-[15.5px] mt-2">{r.note}</p>}
        {a === 'ja' ? <p className="mt-3 text-[15px] text-ink/80 flex items-center gap-2"><Check size={15} className="text-ok" />{t('Du hast zugesagt. {name} teilt ein.', { name: r.created_by_name || t('Die Filialleitung') })} <button disabled={busy === r.id} onClick={() => say(r.id, null)} className="text-mute underline underline-offset-2">{t('Doch nicht')}</button></p>
          : <div className="mt-3 grid grid-cols-2 gap-2"><button disabled={busy === r.id} onClick={() => say(r.id, 'ja')} className="h-11 rounded-[12px] bg-olive-700 text-white text-[17px] disabled:opacity-50">{t('Ich kann')}</button><button disabled={busy === r.id} onClick={() => say(r.id, 'nein')} className="h-11 rounded-[12px] bg-sage-50 text-[17px] disabled:opacity-50">{t('Leider nicht')}</button></div>}
      </div> })}</div>
  </>)
}

/* ---------- Heute ---------- */
function useMyDay() {
  const [day, setDay] = useState<MyDay | null>(null)
  useEffect(() => { phorest<MyDay>({ action: 'my_day' }).then(setDay) }, [])
  return day
}
function Today({ open, go }: { open: (s: Sub) => void; go: (t: Tab) => void }) {
  const { me, t, done, read, opened, openNews, tasks, news: allNews, quizzes, branches, photo, wiki, tickets, events, joined, declined } = useApp()
  const news = live(allNews)
  const day = useMyDay()
  const due = useDue()
  const runs = useWikiRuns()
  const { covering } = useApp()
  const myTodos = useTodos().filter(x => isForMe(x, me, (covering ?? []).map(c => c.id)) && !x.done_at)
  const assigned = tickets.filter(x => x.assigneeId === me.id && x.status !== 'Erledigt')
  const doneN = tasks.filter(x => done.has(x.id)).length
  const next = tasks.find(x => !done.has(x.id))
  const must = news.filter(n => n.mustRead && !read.has(n.id))
  const shift = day?.shifts?.[0]
  const shiftText = day?.shifts?.length ? day.shifts.map(s => `${s.start} – ${s.end}`).join(' · ') : ''
  const shiftStudio = [...new Set((day?.shifts ?? []).map(s => branches.find(b => b.id === s.branch_id)?.name ?? me.branch))].join(', ') || me.branch
  const dateLabel = new Intl.DateTimeFormat(locale(), { timeZone: 'Europe/Zurich', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
  const hour = zurichHour()
  const hello = hour < 11 ? t('Guten Morgen') : hour < 17 ? t('Hallo') : t('Guten Abend')
  // Fokus der Startseite (Inhaberin 21.10.): News, Listen, Wissen, Chats und Lernen voneinander; Termine bleiben in Phorest
  const articles = wiki.filter(a => a.published && !a.fromNews)
  const readN = articles.filter(a => runs.read.has(a.id)).length
  const nextRead = [...articles].filter(a => !runs.read.has(a.id)).sort(newestFirst)[0]
  const learning = tickets.find(x => x.kind === 'Learning')
  const mailUnread = useMailUnread()
  // Neuigkeiten der letzten 30 Tage, die diese Person noch nicht gelesen hat
  const since = Date.now() - 30 * 864e5
  // Ungelesene News stehen ganz oben, direkt unter dem Begrüssungsbild (Inhaberin 19.11.): Pflicht-News zuerst,
  // dann das Neueste. «Gelesen» nimmt eine News von hier weg, sie bleibt unter «Alle News».
  const unreadNews = [...must, ...news.filter(n => !n.mustRead && !opened.has(n.id) && new Date(n.publishAt).getTime() > since).sort((a, b) => b.publishAt.localeCompare(a.publishAt))]
  const fresh: Fresh[] = [
    ...articles.filter(a => a.createdAt && new Date(a.createdAt).getTime() > since && !runs.read.has(a.id)).map(a => ({
      key: 'w' + a.id, at: a.createdAt!, kind: t('Wissen'), tone: 'learn' as Tone, title: a.title, teaser: a.intro || `${catName(a.cat)} · ${t('{n} Min.', { n: a.minutes })}`, photo: a.cover ?? COVER_PHOTO[areaOf(a.catKey, a.title)] ?? '/hero-studio.jpg', go: () => open({ k: 'wiki', item: a }) })),
    ...events.filter(e => new Date(e.startsAt).getTime() > Date.now() && new Date(e.createdAt).getTime() > since && !joined.has(e.id) && !declined.has(e.id) && assignedToEvent(me, e)).map(e => ({
      key: 'e' + e.id, at: e.createdAt, kind: t(e.kind === 'Schulung' ? 'Schulung' : e.kind === 'Team' ? 'Team-Event' : 'Meeting'), tone: (e.kind === 'Schulung' ? 'learn' : 'plum') as Tone, title: e.title,
      teaser: `${new Intl.DateTimeFormat(locale(), { timeZone: 'Europe/Zurich', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(e.startsAt))}${e.link ? ' · ' + t('Online') : e.place ? ' · ' + e.place : ''}`,
      photo: e.image ?? eventPhoto(e.kind), go: () => open({ k: 'events', focus: e.id }) })),
  ].sort((x, y) => y.at.localeCompare(x.at))
  const tile = (tone: Tone, big: string, label: string, onClick: () => void) =>
    <button onClick={onClick} className={`home-metric min-w-0 rounded-[18px] p-3 text-left flex flex-col gap-1 min-h-[84px] ${TONE[tone].bg} ${TONE[tone].fg}`}><span className="font-display text-[26px] leading-none">{big}</span><span className="text-[14.5px] font-semibold leading-tight">{label}</span></button>
  return (
    <div className="px-4 pb-10">
      <div className="relative h-[204px] rounded-[24px] overflow-hidden bg-olive-800">
        <img src="/hero-empfang.jpg" alt="" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-b from-ink/10 via-ink/20 to-ink/80" />
        <button onClick={() => open({ k: 'me' })} aria-label={t('Mein Profil')} className="md:hidden absolute top-3 right-3 rounded-full ring-2 ring-white/70"><Avatar s={me} photo={photo} size="w-10 h-10 text-[14px]" /></button>
        <div className="absolute left-4 right-4 bottom-4 text-white">
          <p className="text-[15px] text-white/85">{dateLabel} · {shiftStudio}</p>
          <h1 className="text-[30px] leading-tight mt-0.5">{hello}, {me.first}</h1>
          {day?.mapped && <p className="text-[16px] mt-0.5">{shift ? t('Schicht {time}', { time: shiftText }) : t('Heute frei')}</p>}
        </div>
      </div>

      {unreadNews.length > 0 && <div className="mt-3 space-y-2.5">
        {unreadNews.slice(0, 2).map(n => <NewsAlert key={n.id} n={n} quiz={quizzes.some(q => q.newsId === n.id)} onOpen={() => open({ k: 'news', item: n })} onRead={() => openNews(n.id)} />)}
        {unreadNews.length > 2 && <button onClick={() => open({ k: 'news-list' })} className="w-full h-11 rounded-[14px] bg-white text-[15.5px] font-medium">{t('Alle {n} ungelesenen News', { n: unreadNews.length })}</button>}
      </div>}
      <PushNudge />

      <div className="mt-3 grid grid-cols-3 gap-2.5">
        {tile('done', `${doneN}/${tasks.length}`, t('Checkliste'), () => { tasksView = 'studio'; go('tasks') })}
        {tile(must.length ? 'duty' : 'done', String(must.length), t('Pflicht offen'), () => must[0] ? open({ k: 'news', item: must[0] }) : open({ k: 'news-list' }))}
        {tile('learn', `${pct(readN, articles.length)} %`, t('Wissen gelesen'), () => go('wiki'))}
      </div>
      {/* Postfach und Zeiterfassung direkt erreichbar (Inhaberin 21.10.) */}
      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        <button onClick={() => open({ k: 'inbox' })} className="home-quick-action rounded-[18px] bg-white p-3 flex items-center gap-2.5 text-left min-w-0">
          <span className={`w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0 ${TONE.studio.bg} ${TONE.studio.fg}`}><Mail size={18} /></span>
          <span className="min-w-0"><span className="block text-[15.5px] font-semibold leading-tight">{t('Posteingang')}</span><span className={`block text-[13.5px] ${mailUnread ? 'text-duty font-semibold' : 'text-mute'}`}>{mailUnread ? t('{n} ungelesen', { n: mailUnread }) : t('Firmen-Mails')}</span></span>
        </button>
        <button onClick={() => open({ k: 'time' })} className="home-quick-action rounded-[18px] bg-white p-3 flex items-center gap-2.5 text-left min-w-0">
          <span className={`w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0 ${TONE.learn.bg} ${TONE.learn.fg}`}><Clock size={18} /></span>
          <span className="min-w-0"><span className="block text-[15.5px] font-semibold leading-tight">{t('Zeit & Ferien')}</span><span className="block text-[13.5px] text-mute">{t('Stempeln, Ferien')}</span></span>
        </button>
      </div>

      <ReadyCard open={open} />
      <StandbyAsk />

      {/* Neuigkeiten zum Wischen (27.10.): neue Wissensartikel und neue Schulungen, das Neueste zuerst. News stehen seit
          25.11. oben unter dem Begrüssungsbild. Gelesenes verschwindet von hier und bleibt in seiner Rubrik. */}
      <Label action={<button onClick={() => open({ k: 'news-list' })} className="text-[14.5px] text-sage-800">{t('Alle News')}</button>}>{t('Neu für dich')}</Label>
      <FreshStrip items={fresh} />

      {/* Dir zugewiesen (Renée 02.12.): Ideen und Meldungen, für die man zuständig ist, bis sie erledigt sind */}
      {assigned.length > 0 && <>
        <Label>{t('Dir zugewiesen')}</Label>
        <List>{assigned.slice(0, 4).map(x => (
          <button key={x.id} onClick={() => open({ k: 'ticket', id: x.id })} className="w-full text-left px-4 py-3.5 flex items-center gap-3">
            {x.kind === 'Idee' ? <Lightbulb size={18} className="text-note shrink-0" /> : <AlertTriangle size={18} className="text-duty shrink-0" />}
            <span className="flex-1 min-w-0"><span className="block text-[17px] truncate">{x.title}</span><span className="block text-[14px] mt-0.5 text-mute">{t(x.kind)} · {t(x.status)} · {x.branch}</span></span>
            <ChevronRight size={18} className="text-sage-400 shrink-0" />
          </button>))}</List>
      </>}

      {myTodos.length > 0 && <>
        <Label action={<button onClick={() => { tasksView = 'me'; go('tasks') }} className="text-[14.5px] text-sage-800">{t('Alle')}</button>}>{t('Für dich')}</Label>
        <List>{myTodos.slice(0, 3).map(x => (
          <button key={x.id} onClick={() => { tasksView = 'me'; go('tasks') }} className="w-full text-left px-4 py-3.5 flex items-center gap-3">
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isLate(x) ? 'bg-duty' : 'bg-note'}`} />
            <span className="flex-1 min-w-0"><span className="block text-[17px] truncate">{x.title}</span><span className={`block text-[14px] mt-0.5 ${isLate(x) ? 'text-duty' : 'text-mute'}`}>{x.due_at ? t('bis {when}', { when: due(x.due_at) }) : t('ohne Frist')}{x.created_by !== me.id && x.created_by_name ? ` · ${t('von {name}', { name: x.created_by_name })}` : ''}</span></span>
            <ChevronRight size={18} className="text-sage-400 shrink-0" />
          </button>))}</List>
      </>}

      {next && <>
        <Label action={<button onClick={() => { tasksView = 'studio'; go('tasks') }} className="text-[14.5px] text-sage-800">{t('Alle')}</button>}>{t('Studio-Checkliste')}</Label>
        <Card onClick={() => { tasksView = 'studio'; go('tasks') }} className="p-4">
          <Bar value={doneN} total={tasks.length} />
          <p className="mt-3 text-[16px]">{t('Als Nächstes:')} <span className="font-semibold">{next.title}</span>{next.time && <span className="text-mute"> · {next.time}</span>}</p>
        </Card>
      </>}

      {/* Frag Marc statt der Chat-Vorschau (Matteo 28.10.): die Chats sind unten im Reiter */}
      <button onClick={() => { go('ai'); open({ k: 'marc' }) }} className="mt-7 w-full rounded-[20px] bg-white p-4 flex items-center gap-3.5 text-left">
        <BMark className="w-12 h-12" />
        <span className="flex-1 min-w-0"><span className="block text-[17.5px] font-semibold">{t('Frag {name}', { name: ASSISTANT })}</span><span className="block text-[15px] text-mute">{t('Dein Assistent für Wissen, Abläufe und Kunden')}</span></span>
        <ChevronRight size={18} className="text-sage-400 shrink-0" />
      </button>

      {nextRead && <>
        <Label action={<button onClick={() => go('wiki')} className="text-[14.5px] text-sage-800">{t('Wissen')}</button>}>{t('Weiterlernen')}</Label>
        <button onClick={() => open({ k: 'wiki', item: nextRead })} className="w-full rounded-[20px] bg-white p-4 flex items-center gap-3.5 text-left">
          <span className={`w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0 ${TONE.learn.bg} ${TONE.learn.fg}`}><BookOpen size={22} /></span>
          <span className="flex-1 min-w-0"><span className="block text-[17px] font-semibold leading-snug">{nextRead.title}</span><span className="block text-[14.5px] text-mute mt-0.5">{catName(nextRead.cat)} · {t('{n} Min.', { n: nextRead.minutes })}</span></span>
          <ChevronRight size={18} className="text-sage-400 shrink-0" />
        </button>
      </>}

      {learning && <>
        <Label action={<button onClick={() => open({ k: 'tickets', learning: true })} className="text-[14.5px] text-sage-800">{t('Alle')}</button>}>{t('Von Kolleginnen geteilt')}</Label>
        <button onClick={() => open({ k: 'tickets', learning: true })} className="w-full rounded-[20px] bg-white overflow-hidden text-left">
          {learning.photo && learning.mediaKind !== 'video' && <img src={learning.photo} alt="" className="w-full h-[150px] object-cover" />}
          <span className="block p-4"><span className="block text-[14px] text-mute">{learning.who} · {learning.branch}{learning.mediaKind === 'video' && learning.photo ? ` · ${t('Video')}` : ''}</span><span className="block text-[17px] mt-1 leading-snug">{learning.title}</span></span>
        </button>
      </>}

    </div>
  )
}
/* ---------- News ---------- */
// Kategorien wie von der Inhaberin gewünscht; „Wichtig“ umfasst auch jede Pflicht-News
export const NEWS_CATS = ['Wichtig', 'Schulung', 'Team', 'Salon']
export const newsCat = (n: News) => n.mustRead ? 'Wichtig' : NEWS_CATS.includes(n.tag) ? n.tag : n.tag === 'Studio' || n.tag === 'Marketing' ? 'Salon' : n.tag
// Ohne eigenes Bild: Foto aus den Studios, damit jede Karte gleich gross bleibt
export const newsPhoto = (n: News) => n.image ?? (newsCat(n) === 'Team' ? '/login-studio.webp' : newsCat(n) === 'Salon' ? '/hero-empfang.jpg' : '/hero-studio.jpg')
const newsWhen = (iso: string, t: (s: string) => string) => {
  const d = new Date(iso), today = isoDay(), day = isoDay(d)
  const time = new Intl.DateTimeFormat(locale(), { timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit' }).format(d)
  return day === today ? `${t('Heute')}, ${time}` : day === addDays(-1, today) ? `${t('Gestern')}, ${time}` : new Intl.DateTimeFormat(locale(), { timeZone: 'Europe/Zurich', day: 'numeric', month: 'short' }).format(d)
}
/** Bestätigungsstand der Pflicht-News („8 von 12“), für alle sichtbar ohne Namen */
let progressCache: Map<string, { confirmed: number; total: number }> | null = null
let progressScopeVersion: number | null = null
let progressRequest: { key: string; promise: Promise<Map<string, { confirmed: number; total: number }> | null> } | null = null
onAccountScopeChange(() => { progressCache = null; progressScopeVersion = null; progressRequest = null })
function useNewsProgress() {
  const [p, setP] = useState(progressScopeVersion === captureAccountScope()?.version && progressCache ? progressCache : new Map<string, { confirmed: number; total: number }>())
  const { read, me, progressVersion } = useApp()
  useEffect(() => {
    let alive = true
    const scope = captureAccountScope(me.id)
    if (!scope || !supabase) return
    const key = `${scope.version}:${progressVersion}:${read.size}`
    if (progressRequest?.key !== key) {
      const promise = Promise.resolve(supabase.rpc('news_progress').abortSignal(scope.signal)).then(({ data, error }) => {
        if (!isCurrentAccountScope(scope) || error || progressRequest?.key !== key) return null
        progressScopeVersion = scope.version
        progressCache = new Map(((data ?? []) as { news_id: string; confirmed: number; total: number }[]).map(r => [r.news_id, { confirmed: r.confirmed, total: r.total }]))
        return progressCache
      }).catch(() => null)
      progressRequest = { key, promise }
    }
    void progressRequest.promise.then(rows => { if (alive && isCurrentAccountScope(scope) && rows) setP(rows) })
    return () => { alive = false }
  }, [read.size, me.id, progressVersion])
  return p
}
type Fresh = { key: string; at: string; kind: string; tone: Tone; title: string; teaser: string; photo: string; go: () => void }
/** Neuigkeiten als Karten zum Wischen, mit Punkten darunter */
/** Ungelesene News oben auf «Heute»: Bild, Titel, Anriss. Ein Tipp öffnet sie, «Gelesen» nimmt sie von der Startseite.
 *  Pflicht-News lassen sich nur durch Öffnen und Bestätigen erledigen. */
function NewsAlert({ n, quiz, onOpen, onRead }: { n: News; quiz: boolean; onOpen: () => void; onRead: () => void }) {
  const { t } = useApp()
  const cat = newsCat(n), tone = TONE[toneOf(cat, n.mustRead)]
  return <div className="rounded-[20px] bg-white overflow-hidden shadow-[0_1px_2px_rgba(29,34,28,.05)]">
    <button onClick={onOpen} className="w-full text-left flex gap-3 p-3">
      <img src={newsPhoto(n)} alt="" className="w-[84px] h-[84px] rounded-[14px] object-cover bg-sage-100 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[13.5px]"><span className={`px-2.5 py-0.5 rounded-full font-semibold text-white ${tone.solid}`}>{n.mustRead ? t('Bitte lesen') : t(cat)}</span><span className="text-mute truncate">{newsWhen(n.publishAt, t)}</span></span>
        <span className="mt-1 font-display text-[19px] leading-snug line-clamp-2">{n.title}</span>
        {n.teaser && <span className="mt-0.5 text-[15px] text-ink/70 leading-snug line-clamp-2">{n.teaser}</span>}
      </span>
    </button>
    <div className="px-3 pb-3 flex gap-2">
      <button onClick={onOpen} className="flex-1 h-11 rounded-[12px] bg-olive-700 text-white text-[15.5px] font-medium">{n.mustRead ? (quiz ? t('Lesen, bestätigen und Quiz') : t('Lesen und bestätigen')) : t('Lesen')}</button>
      {!n.mustRead && <button onClick={onRead} className="h-11 px-4 rounded-[12px] bg-sage-50 text-[15.5px] flex items-center gap-1.5"><Check size={16} />{t('Gelesen')}</button>}
    </div>
  </div>
}
function FreshStrip({ items }: { items: Fresh[] }) {
  const { t } = useApp()
  const [idx, setIdx] = useState(0)
  const rail = useRef<HTMLDivElement>(null)
  if (!items.length) return <p className="px-1 text-[15.5px] text-mute">{t('Du bist auf dem neusten Stand. Neue Artikel und Schulungen erscheinen hier zuerst.')}</p>
  return <div>
    <div ref={rail} onScroll={e => { const el = e.currentTarget, w = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? el.clientWidth; setIdx(Math.round(el.scrollLeft / Math.max(1, w + 12))) }}
      className="-mx-4 px-4 flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-roledescription={t('Galerie')}>
      {items.map(x => <button key={x.key} onClick={x.go} className={`${items.length > 1 ? 'w-[86%]' : 'w-full'} shrink-0 snap-start text-left rounded-[22px] bg-white overflow-hidden shadow-[0_1px_2px_rgba(29,34,28,.05)] flex flex-col justify-start`}>
        <span className="relative block h-[176px] bg-sage-100">
          <img src={x.photo} alt="" className="w-full h-full object-cover" />
          <span className={`absolute left-3 top-3 px-3 py-1 rounded-full text-[14px] font-semibold text-white ${TONE[x.tone].solid}`}>{x.kind}</span>
          <span className="absolute right-3 bottom-3 px-2.5 py-1 rounded-full bg-ink/70 text-white text-[13.5px] flex items-center gap-1.5"><Clock size={13} />{newsWhen(x.at, t)}</span>
        </span>
        <span className="block p-4"><span className="block font-display text-[21px] leading-snug line-clamp-2">{x.title}</span>{x.teaser && <span className="block mt-1 text-[15.5px] text-ink/70 leading-snug line-clamp-2">{x.teaser}</span>}</span>
      </button>)}
    </div>
    {items.length > 1 && <div className="mt-2.5 flex justify-center gap-1.5">{items.map((x, i) => <span key={x.key} className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-5 bg-olive-800' : 'w-1.5 bg-sage-200'}`} />)}</div>}
  </div>
}
/** News als grosse Bildkarte (Vorlage der Inhaberin 20.10.): Etikett, Zeit, Titel, Kurztext, bei Pflicht der Bestätigungsstand */
function NewsCard({ n, onClick }: { n: News; onClick: () => void }) {
  const { read, t } = useApp()
  const prog = useNewsProgress().get(n.id)
  const cat = newsCat(n), tone = TONE[toneOf(cat, n.mustRead)]
  const mine = read.has(n.id)
  return (
    <button onClick={onClick} className="w-full text-left rounded-[22px] bg-white overflow-hidden shadow-[0_1px_2px_rgba(29,34,28,.05)]">
      <div className="relative h-[176px] bg-sage-100">
        <img src={newsPhoto(n)} alt="" className={`w-full h-full object-cover ${n.image ? '' : 'saturate-[.85]'}`} />
        <span className={`absolute left-3 top-3 px-3 py-1 rounded-full text-[14px] font-semibold text-white ${tone.solid}`}>{t(cat)}</span>
        <span className="absolute right-3 bottom-3 px-2.5 py-1 rounded-full bg-ink/70 text-white text-[13.5px] flex items-center gap-1.5"><Clock size={13} />{newsWhen(n.publishAt, t)}</span>
      </div>
      <div className="p-4">
        <p className="font-display text-[22px] leading-snug">{n.title}</p>
        {n.teaser && <p className="mt-1 text-[16px] text-ink/70 leading-snug line-clamp-2">{n.teaser}</p>}
        {n.mustRead && <div className="mt-3.5 pt-3 border-t border-line">
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex justify-between text-[14.5px]"><span className="text-ink/70">{t('Bestätigt')}</span>{prog && <span className="text-mute tabular-nums">{t('{a} von {b}', { a: prog.confirmed, b: prog.total })}</span>}</div>
              <div className="mt-1.5 h-2 rounded-full bg-sage-100 overflow-hidden"><div className="h-full rounded-full bg-done transition-all" style={{ width: (prog && prog.total ? Math.min(100, prog.confirmed / prog.total * 100) : 0) + '%' }} /></div>
            </div>
            {mine ? <span className={`shrink-0 h-8 px-3 rounded-full text-[14px] font-semibold flex items-center gap-1 ${TONE.done.bg} ${TONE.done.fg}`}><Check size={14} />{t('Bestätigt')}</span>
              : <span className={`shrink-0 h-8 px-3 rounded-full text-[14px] font-semibold flex items-center gap-1 ${TONE.duty.bg} ${TONE.duty.fg}`}>{t('Offen')}</span>}
          </div>
        </div>}
      </div>
    </button>
  )
}
function NewsList({ open }: { open: (s: Sub) => void }) {
  const { t, news: allNews } = useApp()
  const news = live(allNews)
  const [f, setF] = useState('Alle')
  const shown = news.filter(n => f === 'Alle' || newsCat(n) === f)
  return (
    <div className="pb-10"><Title>{t('News')}</Title>
      <div className="px-4">
        <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
          {['Alle', ...NEWS_CATS].map(x => { const tone = TONE[toneOf(x)]
            return <button key={x} onClick={() => setF(x)} className={`shrink-0 px-4 h-10 rounded-full text-[15.5px] font-medium transition ${f === x ? 'bg-olive-800 text-white' : x === 'Alle' ? 'bg-white text-ink' : `${tone.bg} ${tone.fg}`}`}>{t(x)}</button> })}
        </div>
        <div className="mt-4 space-y-4">{shown.map(n => <NewsCard key={n.id} n={n} onClick={() => open({ k: 'news', item: n })} />)}</div>
        {shown.length === 0 && <p className="mt-6 text-[15.5px] text-mute">{t('Gerade keine News in dieser Kategorie.')}</p>}
      </div>
    </div>
  )
}
function NewsDetail({ n, open }: { n: News; open: (s: Sub) => void }) {
  const { read, confirm, openNews, quizzes, polls, wiki, events, t } = useApp()
  const article = n.articleId ? wiki.find(w => w.id === n.articleId) : undefined, event = n.eventId ? events.find(e => e.id === n.eventId) : undefined
  const quiz = quizzes.find(q => q.newsId === n.id), poll = polls.find(p => p.newsId === n.id)
  const [orig, setOrig] = useState(false)
  const v = orig && n.orig ? n.orig : n
  const [busy, setBusy] = useState(false)
  // „Gelesen & verstanden“ geht erst, nachdem die News geöffnet wurde — das Öffnen wird hier gespeichert.
  useEffect(() => { openNews(n.id) }, [n.id]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <article className="px-5 pb-10">
      <div className="mt-2 flex flex-wrap items-center gap-2"><span className={`px-2.5 py-1 rounded-full text-[13px] font-semibold ${TONE[toneOf(newsCat(n), n.mustRead)].bg} ${TONE[toneOf(newsCat(n), n.mustRead)].fg}`}>{t(newsCat(n))}</span>{n.mustRead && <span className={`px-2.5 py-1 rounded-full text-[13px] font-semibold ${TONE.duty.bg} ${TONE.duty.fg}`}>{t('Pflicht')}</span>}<span className="text-[14px] text-mute">{n.audience} · {n.date}</span></div>
      <h1 className="mt-3 text-[28px] font-medium tracking-tight leading-tight">{v.title}</h1>
      <p className="mt-2 text-[14.5px] text-mute">{t('von {name}', { name: n.author })}{n.orig && <> · <button onClick={() => setOrig(!orig)} className="text-olive-700">{orig ? t('Übersetzung anzeigen') : t('Automatisch übersetzt · Original')}</button></>}</p>
      {n.image && <img src={n.image} alt="" className="mt-5 w-full aspect-[3/2] object-cover rounded-[16px] bg-sage-100" />}
      <div className="mt-5 space-y-4 text-[17.5px] leading-relaxed">{v.body.split('\n\n').map((p, i) => <p key={i}>{p}</p>)}</div>
      {n.wikiCategory && <p className="mt-4 text-[14.5px] text-sage-800 flex items-center gap-1"><BookOpen size={14} />{t('Auch im Wissen unter {cat} abgelegt', { cat: n.wikiCategory })}</p>}
      {(article || event) && <div className="mt-6 flex flex-wrap gap-2">
        {article && <button onClick={() => open({ k: 'wiki', item: article })} className="h-11 px-4 rounded-[12px] bg-white text-[15px] font-medium text-olive-800 inline-flex items-center gap-2"><BookOpen size={17} />{t('Zum Artikel')}</button>}
        {event && <button onClick={() => open({ k: 'events', focus: event.id })} className="h-11 px-4 rounded-[12px] bg-white text-[15px] font-medium text-olive-800 inline-flex items-center gap-2"><CalendarDays size={17} />{event.kind === 'Schulung' ? t('Zur Schulung') : t('Zum Termin')}</button>}
      </div>}
      {poll && <PollForm poll={poll} />}
      {n.mustRead && read.has(n.id) && <div className="mt-8 h-12 rounded-[10px] bg-sage-100 text-olive-800 flex items-center justify-center gap-2 font-medium"><Check size={18} />{t('Gelesen und bestätigt')}</div>}
      {n.mustRead && !read.has(n.id) && !quiz && <div className="mt-8"><Btn disabled={busy} onClick={async () => { setBusy(true); await confirm(n.id); setBusy(false) }}>{t('Gelesen und verstanden')}</Btn></div>}
      {quiz && <QuizRunner quiz={quiz} />}
      <ContentComments kind="news" id={n.id} title={n.birthdayOf ? t('Gratulieren') : t('Kommentare')} placeholder={n.birthdayOf ? t('Glückwunsch schreiben …') : undefined} />
    </article>
  )
}

/* ---------- Aufgaben ---------- */
// Push „neue Aufgabe für dich“ oder Tipp auf „Für dich“: Aufgaben direkt bei „Für mich“ öffnen
let tasksView: 'me' | 'studio' | 'lists' | null = null
function Tasks({ open }: { open: (s: Sub) => void }) {
  const { me, done, toggle, t, tasks, templates, wiki, covering, coverTasks } = useApp()
  const todos = useTodos()
  const openMine = todos.filter(x => isForMe(x, me, (covering ?? []).map(c => c.id)) && !x.done_at)
  const [view, setView] = useState<'me' | 'studio' | 'lists'>(() => tasksView ?? (openMine.length ? 'me' : 'studio'))
  useEffect(() => { tasksView = null }, [])
  const [photoFor, setPhotoFor] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const run = async (id: string, f?: File, el?: Element | null, br?: string) => { if (el) celebrate(el); setBusy(id); await toggle(id, f, br); setBusy(null) }
  // Listen = Vorlagen vom Büro, die heute für dieses Studio gelten; je Liste: wann sie gilt und Zeitfenster
  const groups = [...new Set(tasks.map(x => x.group))].map(g => {
    const items = tasks.filter(x => x.group === g)
    const tpl = templates.find(tp => tp.items.some(i => i.id === items[0]?.id))
    const times = items.map(i => i.time).filter(Boolean).sort()
    const when = !tpl ? '' : tpl.repeat === 'daily' ? t('Jeden Tag')
      : tpl.repeat === 'weekly' ? t('Jeden {day}', { day: new Intl.ListFormat(locale(), { type: 'conjunction' }).format(weekdaysOf(tpl).map(d => new Intl.DateTimeFormat(locale(), { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, d))))) })
      : tpl.repeat === 'interval' ? t('Alle {n} Tage', { n: tpl.everyDays ?? 2 })
      : t('Am {n}. jedes Monats', { n: tpl.monthday ?? 1 })
    // Frist der Liste = spätester Punkt
    const span = times.length ? t('bis {time}', { time: times[times.length - 1] }) : ''
    // Offenes oben, Erledigtes rutscht nach unten (Wunsch der Inhaberin 22.10.); fertige Listen ganz ans Ende
    const sorted = [...items].sort((a, b) => Number(done.has(a.id)) - Number(done.has(b.id)))
    return { g, items: sorted, sub: [when, span].filter(Boolean).join(' · '), finished: items.every(i => done.has(i.id)) }
  }).sort((a, b) => Number(a.finished) - Number(b.finished))
  const total = tasks.length, n = tasks.filter(x => done.has(x.id)).length
  const next = tasks.find(x => !done.has(x.id))
  const nowHM = new Intl.DateTimeFormat('de-CH', { timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit' }).format(new Date())
  // Wo nachlesen, was genau verlangt ist: Artikel im Wissen oder Link (Video, How-to)
  const guide = (x: typeof tasks[number]) => { const a = x.articleId ? wiki.find(w => w.id === x.articleId) : undefined
    if (a) return { go: () => open({ k: 'wiki', item: a }), video: a.mediaKind === 'video' || a.mediaKind === 'youtube' }
    if (x.linkUrl) return { go: () => window.open(x.linkUrl!, '_blank', 'noopener'), video: /youtu|vimeo|\.mp4|video/i.test(x.linkUrl) }
    return null }
  return (
    <div className="pb-10"><Title sub={t('Studio {name} · heute', { name: me.branch })}>{t('Aufgaben')}</Title>
      <div className="px-5">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-[14px] bg-white">
          {([['me', t('Für mich'), openMine.length ? String(openMine.length) : ''], ['studio', t('Checklisten'), total ? `${n}/${total}` : ''], ['lists', t('Team-Listen'), '']] as const).map(([k, l, c]) => (
            <button key={k} onClick={() => setView(k)} className={`h-10 rounded-[10px] text-[15.5px] flex items-center justify-center gap-1.5 transition ${view === k ? 'bg-olive-700 text-white' : 'text-ink/70'}`}>{l}{c && <span className={`text-[13px] tabular-nums ${view === k ? 'text-white/75' : 'text-mute'}`}>{c}</span>}</button>))}
        </div>
        <p className="mt-3 mb-5 px-1 text-[14.5px] text-mute leading-relaxed">{view === 'me' ? t('Einzelne Aufgaben mit Frist: von deiner Filialleitung oder dem Büro, und deine eigenen To-dos.') : view === 'lists' ? t('Gemeinsame Listen deines Studios, z. B. für Bestellungen. Jeder Eintrag zeigt, wer ihn wann geschrieben und erledigt hat.') : t('Feste Abläufe deines Studios, jeden Tag neu. Wer etwas erledigt, hakt es für alle ab, mit Name und Uhrzeit.')}</p>
        {view === 'me' ? <MyTodos /> : view === 'lists' ? <TeamLists /> : <>
        {total === 0 ? <Card className="p-4 text-[15.5px] text-mute">{t('Für dein Studio sind heute keine Aufgaben hinterlegt.')}</Card> : (
          <Card className="p-4">
            <div className="flex items-baseline justify-between"><p className="font-display text-[26px] leading-none">{n} <span className="text-mute text-[17.5px]">/ {total}</span></p><p className="text-[14.5px] text-mute">{n === total ? t('Alles erledigt') : t('{n} offen', { n: total - n })}</p></div>
            <div className="mt-3 h-[4px] rounded-full bg-sage-100 overflow-hidden"><div className="h-full bg-olive-700 rounded-full transition-all" style={{ width: (total ? n / total * 100 : 0) + '%' }} /></div>
            {next && <p className="mt-3 text-[14.5px] text-mute">{t('Als Nächstes:')} <span className="text-ink">{next.title}</span>{next.time && ` · ${next.time}`}</p>}
          </Card>
        )}
        {groups.map(({ g, items, sub }) => {
          const k = items.filter(x => done.has(x.id)).length
          return (
            <div key={g}>
              <div className="mt-8 mb-2.5 px-1 flex items-end justify-between gap-3">
                <div className="min-w-0"><h2 className="rubric text-ink/70">{g}</h2>{sub && <p className="text-[13px] text-mute mt-1">{sub}</p>}</div>
                <span className={`text-[13px] tabular-nums shrink-0 ${k === items.length ? 'text-ok' : 'text-mute'}`}>{k === items.length ? <span className="inline-flex items-center gap-1"><Check size={13} strokeWidth={2.6} />{t('fertig')}</span> : `${k} / ${items.length}`}</span>
              </div>
              <List>{items.map(x => {
                const d = done.get(x.id), late = !d && x.time && x.time < nowHM, locked = !!d && !!d.byId && d.byId !== me.id
                const doIt = (e?: { currentTarget: Element }) => { if (locked) return; if (x.proof && !d) setPhotoFor(x.id); else run(x.id, undefined, d ? null : e?.currentTarget) }
                return (
                  <div key={x.id} className="flex items-center gap-3 px-4 py-3.5">
                    <button aria-label={d ? t('Rückgängig') : t('Erledigt')} title={locked ? t('Nur {name} kann das rückgängig machen', { name: d!.by }) : undefined} disabled={busy === x.id || locked} onClick={doIt} className={`w-[26px] h-[26px] rounded-full flex items-center justify-center shrink-0 transition ${d ? 'bg-olive-700 text-white' : 'shadow-[inset_0_0_0_1.5px_#979E92] hover:shadow-[inset_0_0_0_1.5px_#495940]'} ${busy === x.id ? 'opacity-50' : ''}`}>{d && <Check size={15} strokeWidth={3} />}</button>
                    <div className="flex-1 min-w-0">
                      <p className={`text-[17px] leading-snug ${d ? 'text-mute line-through decoration-sage-400' : ''}`}>{x.title}</p>
                      <p className="text-[13px] text-mute mt-0.5 flex flex-wrap items-center gap-x-2">
                        {d ? <span>{t('Erledigt von {name} · {time}', { name: d.by, time: d.at })}</span> : x.time && <span className={late ? 'text-alert' : ''}>{late ? t('fällig seit {time}', { time: x.time }) : t('bis {time}', { time: x.time })}</span>}
                        {x.prio && !d && <span className="text-brass">{t('Wichtig')}</span>}
                        {x.proof && <span className="inline-flex items-center gap-1"><Camera size={12} />{t('mit Foto')}</span>}
                      </p>
                      {guide(x) && <button onClick={guide(x)!.go} className="mt-1.5 h-8 px-3 rounded-full bg-studio-50 text-studio text-[14px] font-medium inline-flex items-center gap-1.5">{guide(x)!.video ? <Play size={13} /> : <BookOpen size={13} />}{guide(x)!.video ? t('Video ansehen') : t('So geht es')}<ArrowUpRight size={13} /></button>}
                    </div>
                    {!d && <button disabled={busy === x.id} onClick={doIt} className="h-8 px-3 rounded-full bg-olive-700/10 text-olive-800 text-[14.5px] font-medium flex items-center gap-1.5 shrink-0 hover:bg-olive-700/15 disabled:opacity-50">{x.proof ? <Camera size={14} /> : <Check size={14} strokeWidth={2.6} />}{t('Erledigt')}</button>}
                  </div>
                )
              })}</List>
            </div>
          )
        })}
        {/* Vertretung in einem anderen Studio: dessen Checklisten von heute (28.10.) */}
        {(coverTasks ?? []).map(c => <div key={c.branchId}>
          <div className="mt-8 mb-2.5 px-1"><h2 className="rubric text-studio">{t('Vertretung · Studio {name}', { name: c.branch })}</h2><p className="text-[13px] text-mute mt-1">{t('Du vertrittst heute {names}.', { names: c.who })}</p></div>
          <List>{c.items.map(x => { const d = c.done.get(x.id)
            return <div key={x.id} className="flex items-center gap-3 px-4 py-3.5">
              <button aria-label={d ? t('Rückgängig') : t('Erledigt')} disabled={busy === x.id || (!!d && !!d.byId && d.byId !== me.id)} onClick={e => run(x.id, undefined, d ? null : e.currentTarget, c.branchId)} className={`w-[26px] h-[26px] rounded-full flex items-center justify-center shrink-0 transition ${d ? 'bg-olive-700 text-white' : 'shadow-[inset_0_0_0_1.5px_#979E92]'}`}>{d && <Check size={15} strokeWidth={3} />}</button>
              <div className="flex-1 min-w-0"><p className={`text-[17px] leading-snug ${d ? 'text-mute line-through decoration-sage-400' : ''}`}>{x.title}</p><p className="text-[13px] text-mute mt-0.5">{d ? t('Erledigt von {name} · {time}', { name: d.by, time: d.at }) : x.time ? t('bis {time}', { time: x.time }) : x.group}</p></div>
            </div> })}</List>
        </div>)}
        {total > 0 && <p className="mt-6 px-1 text-[13px] text-mute leading-relaxed">{t('Die Listen und wann sie gelten legt das Büro im Backoffice unter Aufgaben fest.')}</p>}
        </>}
      </div>
      <input ref={file} type="file" accept="image/*" capture="environment" className="hidden" onChange={async e => { const f = e.target.files?.[0]; const id = photoFor; e.target.value = ''; if (f && id) { setPhotoFor(null); await run(id, f, document.body) } }} />
      {photoFor && <Sheet onClose={() => setPhotoFor(null)}>
        <p className="font-medium text-[17px]">{t('Foto als Nachweis')}</p>
        <p className="mt-1 text-[15.5px] text-mute">{t('Das Foto wird mit deinem Namen und der Uhrzeit gespeichert.')}</p>
        <div className="mt-4"><Btn onClick={() => file.current?.click()}><Camera size={18} />{t('Foto aufnehmen und abhaken')}</Btn></div>
      </Sheet>}
    </div>
  )
}

function Sheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="absolute inset-0 z-30 flex items-end md:items-center md:justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-ink/30" />
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="relative w-full md:max-w-[480px] bg-paper rounded-t-[28px] md:rounded-[20px] p-6 pb-10 md:pb-6" onClick={e => e.stopPropagation()}>{children}</motion.div>
    </div>
  )
}

/* ---------- KI ---------- */
function AI({ open, onBack }: { open: (s: Sub) => void; onBack?: () => void }) {
  const { wiki } = useApp()
  return <BenniChat variant="app" onBack={onBack} onOpenArticle={id => { const a = wiki.find(x => x.id === id); if (a) open({ k: 'wiki', item: a }) }} onOpenClient={cid => open({ k: 'clients', cid })} />
}
/* ---------- Wissen ---------- */
// Jede Kategorie bekommt ein Emoji statt eines Fotos: einheitlich, ruhig, auch ohne Bilder im Artikel (Standard in lib/wiki, Büro kann es ändern)
const catName = (name: string) => name.slice(0, 1).toUpperCase() + name.slice(1)
// Statt des Buchs das Zeichen des Hauptbereichs, zu dem der Artikel gehört (Wunsch der Inhaberin 22.10.)
const articleIcon = (a: WikiArticle) => { if (a.fromNews) return <Newspaper size={17} />
  const look = areaLook(areaOf(a.catKey, a.title)), Icon = look.icon
  return <span className={`w-9 h-9 rounded-[11px] flex items-center justify-center ${TONE[look.tone].bg} ${TONE[look.tone].fg}`}><Icon size={17} /></span> }
// Suche im Wissen mit Marc daneben: wer nichts findet, fragt ihn direkt
function WikiSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const { t } = useApp()
  return <div className="flex gap-2"><div className="flex-1 min-w-0"><SearchBox value={value} onChange={onChange} placeholder={placeholder} /></div>
    <button onClick={() => openNewBenniChat(value.trim() ? t('Ich suche im Wissen nach „{q}“. Welche Anleitung passt und was steht drin?', { q: value.trim() }) : t('Ich suche eine Anleitung im Wissen.'))} className={`h-11 px-3.5 rounded-2xl font-semibold flex items-center gap-1.5 shrink-0 ${TONE.note.bg} ${TONE.note.fg}`}><MessageCircle size={17} />Marc</button></div>
}
// Treffer: Titel zuerst, dann alles aus dem passenden Thema oder Bereich, dann Treffer im Text.
// Auch andere Schreibweisen und kleine Tippfehler (28.10., „Pediküre“ findet „Pedicure“)
const wikiHits = (list: WikiArticle[], q: string) => { const x = q.trim(); if (!x) return list
  const areaName = (a: WikiArticle) => AREAS.find(r => r.key === areaOf(a.catKey, a.title))?.name ?? ''
  const rank = (a: WikiArticle) => fuzzyIncludes(a.title, x) ? 0 : fuzzyIncludes(`${a.cat} ${areaName(a)}`, x) ? 1 : fuzzyIncludes([a.intro, ...a.tags, ...a.body].join(' '), x) ? 2 : 3
  return list.map(a => [a, rank(a)] as const).filter(([, r]) => r < 3).sort((a, b) => a[1] - b[1] || a[0].title.localeCompare(b[0].title)).map(([a]) => a) }

// Beliebteste Artikel (Öffnungen der letzten 30 Tage, Tabelle wiki_views)
function usePopular() {
  const [pop, setPop] = useState<Map<string, number>>(new Map())
  useEffect(() => { supabase?.rpc('popular_articles', { p_days: 30 }).then(({ data }) => setPop(new Map(((data ?? []) as { article_id: string; views: number }[]).map(r => [r.article_id, Number(r.views)])))) }, [])
  return pop
}
// Eigener Fortschritt im Wissen: „gelesen & bestätigt“ oder ein Durchgang gemacht (Tabelle wiki_runs).
// Artikel mit Test gelten erst nach bestandenem Test als gelesen (Wunsch der Inhaberin 22.10.), das trägt der Test ein.
const reloadRuns = () => window.dispatchEvent(new Event('th-wiki-runs'))
function useWikiRuns() {
  const { me, quizzes, attempts, progressVersion } = useApp()
  const [v, setV] = useState<{ employeeId: string; rows: { article_id: string; kind: string }[] }>({ employeeId: '', rows: [] })
  useEffect(() => {
    let active = true
    const scope = captureAccountScope(me.id); if (!scope) return
    const load = () => { supabase?.from('wiki_runs').select('article_id, kind').eq('employee_id', me.id).abortSignal(scope.signal).then(({ data, error }) => {
      if (active && isCurrentAccountScope(scope) && !error) setV({ employeeId: me.id, rows: data ?? [] })
    }) }
    load(); window.addEventListener('th-wiki-runs', load); return () => { active = false; window.removeEventListener('th-wiki-runs', load) }
  }, [me.id, progressVersion])
  return useMemo(() => wikiProgress(v.employeeId === me.id ? v.rows : [], quizzes, attempts, me.id), [v, quizzes, attempts, me.id])
}
export { areaLook } from './lib/area-look'
const Bar = ({ value, total, tone = 'done' }: { value: number; total: number; tone?: Tone }) => (
  <div className="h-2 rounded-full bg-sage-100 overflow-hidden"><div className={`h-full rounded-full transition-all ${TONE[tone].solid}`} style={{ width: (total ? Math.min(100, value / total * 100) : 0) + '%' }} /></div>
)
const pct = (a: number, b: number) => b ? Math.round(a / b * 100) : 0
// Wissen nach Erscheinungs-/Änderungsdatum, neueste zuerst (Renée 26.10.: „damit jeder sieht, wenn wir etwas Neues erstellt haben“)
const newestFirst = (x: WikiArticle, y: WikiArticle) => (y.at ?? '').localeCompare(x.at ?? '') || x.title.localeCompare(y.title)
const isNew = (a: WikiArticle) => !!a.at && Date.now() - new Date(a.at).getTime() < 14 * 864e5

// Aufgeklappte Kacheln bleiben beim Zurückkommen offen
const wikiOpen = new Set<string>()
/** Onboarding ist fertig, wenn alle Schritte abgehakt und die Tests der verknüpften Artikel bestanden sind (Renée 27.10.) */
function useOnboardingComplete() {
  const { steps, obDone, quizzes, attempts, me } = useApp()
  if (!steps.length) return true
  return steps.every(s => obDone.has(s.id) && (!s.articleId || quizzes.filter(q => q.articleId === s.articleId).every(q => attempts.some(a => a.quizId === q.id && a.employeeId === me.id && a.passed))))
}
/** Aufklappbare Kachel im Wissen (Entwurf Matteo 28.10.) */
function Fold({ id, tone, icon: Icon, title, sub, children }: { id: string; tone: Tone; icon: typeof Home; title: string; sub: string; children: ReactNode }) {
  const [on, setOn] = useState(wikiOpen.has(id))
  const toggle = () => { if (on) wikiOpen.delete(id); else wikiOpen.add(id); setOn(!on) }
  return <div className={`relative rounded-[22px] overflow-hidden ${TONE[tone].bg}`}>
    <Icon aria-hidden="true" size={120} strokeWidth={1} className={`absolute -right-6 -top-4 opacity-[.09] ${TONE[tone].fg}`} />
    <button onClick={toggle} aria-expanded={on} className="relative w-full p-4 flex items-center gap-3.5 text-left">
      <span className={`w-12 h-12 rounded-[14px] bg-white/75 flex items-center justify-center shrink-0 ${TONE[tone].fg}`}><Icon size={22} /></span>
      <span className="flex-1 min-w-0"><span className="block font-display text-[21px] leading-tight">{title}</span><span className={`block text-[15px] mt-0.5 ${TONE[tone].fg}`}>{sub}</span></span>
      <span className="w-10 h-10 rounded-full bg-white/80 flex items-center justify-center shrink-0"><ChevronDown size={19} className={`transition-transform ${on ? 'rotate-180' : ''}`} /></span>
    </button>
    {on && <div className="relative px-2.5 pb-2.5">{children}</div>}
  </div>
}
function Wiki({ open }: { open: (s: Sub) => void }) {
  const { t, wiki: allWiki, steps, obDone } = useApp()
  const wiki = allWiki.filter(a => a.published && !a.fromNews)
  const pop = usePopular()
  const { read } = useWikiRuns()
  const [q, setQ] = useState('')
  const [area, setArea] = useState<string | null>(() => [...wikiOpen].find(x => x.startsWith('a:'))?.slice(2) ?? null)
  const obComplete = useOnboardingComplete()
  const areas = AREAS.map(ar => {
    const items = wiki.filter(a => areaOf(a.catKey, a.title) === ar.key).sort(newestFirst)
    const cats = [...items.reduce((m, a) => m.set(a.cat, (m.get(a.cat) ?? 0) + 1), new Map<string, number>()).entries()].sort((x, y) => y[1] - x[1]).map(([c]) => c)
    return { ...ar, items, cats, done: items.filter(a => read.has(a.id)).length }
  }).filter(ar => ar.items.length)
  const doneAll = wiki.filter(a => read.has(a.id)).length
  const popular = [...wiki].filter(a => (pop.get(a.id) ?? 0) > 0).sort((x, y) => (pop.get(y.id) ?? 0) - (pop.get(x.id) ?? 0)).slice(0, 5)
  const newest = [...wiki].filter(isNew).sort(newestFirst)
  const recent = newest.length ? newest.slice(0, 6) : [...wiki].sort(newestFirst).slice(0, 4)
  const hits = wikiHits(allWiki.filter(a => a.published), q)
  const short = (d?: string) => d ? new Intl.DateTimeFormat(locale(), { timeZone: 'Europe/Zurich', day: 'numeric', month: 'numeric' }).format(new Date(d)) : ''
  const rows = (list: WikiArticle[], sub: (a: WikiArticle) => string) => <div className="rounded-[18px] bg-white divide-y divide-sage-50 overflow-hidden">{list.map(a => <Row key={a.id} icon={articleIcon(a)} title={a.title} sub={sub(a)} onClick={() => open({ k: 'wiki', item: a })} right={read.has(a.id) ? <Check size={18} className="text-done shrink-0" /> : undefined} />)}</div>
  const pickArea = (k: string) => { for (const x of [...wikiOpen]) if (x.startsWith('a:')) wikiOpen.delete(x); if (area === k) setArea(null); else { wikiOpen.add('a:' + k); setArea(k) } }
  return (
    <div className="pb-10"><Title right={<button onClick={() => open({ k: 'tickets', learning: true })} className={`mb-1 h-10 px-3.5 rounded-full text-[15px] font-semibold flex items-center gap-1.5 ${TONE.note.bg} ${TONE.note.fg}`}><Share2 size={16} />{t('Wissen teilen')}</button>}>{t('Wissen')}</Title>
      <div className="px-4">
        <WikiSearch value={q} onChange={setQ} placeholder={t('In allen Anleitungen suchen …')} />
        {!q && <div className="mt-4 space-y-3">
          <div className="rounded-[22px] bg-white p-4">
            <div className="flex items-baseline justify-between"><p className="text-[17px] font-semibold">{t('Dein Fortschritt')}</p><p className="font-display text-[24px] tabular-nums">{pct(doneAll, wiki.length)} %</p></div>
            <div className="mt-2"><Bar value={doneAll} total={wiki.length} /></div>
            <p className="mt-2 text-[14.5px] text-mute">{t('{a} von {b} Artikeln gelesen und bestätigt', { a: doneAll, b: wiki.length })}</p>
          </div>
          <Fold id="neu" tone="note" icon={Sparkles} title={t('Neu im Wissen')} sub={newest.length ? (newest.length === 1 ? t('1 neuer Artikel, zuletzt {date}', { date: short(newest[0].at) }) : t('{n} neue Artikel, zuletzt {date}', { n: newest.length, date: short(newest[0].at) })) : t('Zuletzt geändert')}>
            {rows(recent, a => `${isNew(a) ? `${t('Neu')} · ` : ''}${catName(a.cat)} · ${a.updated}`)}
          </Fold>
          <Fold id="bereiche" tone="done" icon={Layers} title={t('Hauptbereiche')} sub={t('{a} Bereiche, {b} Artikel', { a: areas.length, b: wiki.length })}>
            <div className="space-y-2">{areas.map(ar => { const look = areaLook(ar.key), Icon = look.icon, on = area === ar.key
              return <div key={ar.key} className={`rounded-[18px] bg-white overflow-hidden ${on ? 'shadow-[inset_0_0_0_1.5px_rgba(167,139,90,.35)]' : ''}`}>
                <button onClick={() => pickArea(ar.key)} aria-expanded={on} className="w-full p-3.5 flex items-center gap-3 text-left">
                  <span className={`w-11 h-11 rounded-[13px] flex items-center justify-center shrink-0 ${TONE[look.tone].bg} ${TONE[look.tone].fg}`}><Icon size={20} /></span>
                  <span className="flex-1 min-w-0"><span className="block text-[17px] font-semibold leading-tight">{t(ar.name)}</span><span className="block text-[14px] text-mute mt-0.5">{t('{n} Artikel', { n: ar.items.length })} · {t('{p} % gelesen', { p: pct(ar.done, ar.items.length) })}</span></span>
                  <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${on ? `${TONE.note.bg} ${TONE.note.fg}` : 'bg-sage-50'}`}><ChevronDown size={17} className={`transition-transform ${on ? 'rotate-180' : ''}`} /></span>
                </button>
                {on && <div className="border-t border-sage-50">
                  <div className="px-3.5 pt-3">
                    {ar.desc && <p className="text-[14.5px] text-ink/70">{t(ar.desc)}</p>}
                    <div className="mt-2.5 flex flex-wrap gap-1.5">{ar.cats.slice(0, 6).map(c => <span key={c} className="px-2.5 py-1 rounded-full bg-sage-50 text-[13.5px] text-ink/75">{catName(c)}</span>)}</div>
                    <div className="mt-3 flex items-center gap-3"><span className="flex-1"><Bar value={ar.done} total={ar.items.length} /></span><span className="text-[14px] font-semibold tabular-nums">{pct(ar.done, ar.items.length)} %</span><span className="text-[13.5px] text-mute tabular-nums">{t('{a} von {b} gelesen', { a: ar.done, b: ar.items.length })}</span></div>
                  </div>
                  <div className="mt-2 divide-y divide-sage-50 border-t border-sage-50">{ar.items.slice(0, 3).map(a => <Row key={a.id} icon={articleIcon(a)} title={a.title} sub={`${catName(a.cat)} · ${t('{n} Min.', { n: a.minutes })}`} onClick={() => open({ k: 'wiki', item: a })} right={read.has(a.id) ? <Check size={18} className="text-done shrink-0" /> : undefined} />)}</div>
                  <div className="p-3"><button onClick={() => open({ k: 'area', key: ar.key })} className={`w-full h-11 rounded-[14px] text-[15.5px] font-semibold ${TONE.note.bg} ${TONE.note.fg}`}>{ar.items.length === 1 ? t('Artikel öffnen') : t('Alle {n} Artikel öffnen', { n: ar.items.length })}</button></div>
                </div>}
              </div> })}</div>
          </Fold>
          <Fold id="meist" tone="learn" icon={Flame} title={t('Meistgelesen')} sub={t('Was das Team am meisten liest')}>
            {popular.length ? rows(popular, a => `${catName(a.cat)} · ${t('{n} Min.', { n: a.minutes })}`) : <p className="px-2 pb-2 text-[15px] text-ink/70">{t('Noch keine Zahlen. Sobald das Team liest, erscheint es hier.')}</p>}
          </Fold>
          {/* Onboarding nur, solange es nicht fertig ist; danach im Menü (Renée 27.10.) */}
          {steps.length > 0 && !obComplete && <button onClick={() => open({ k: 'onboarding' })} className="w-full rounded-[22px] bg-white p-4 text-left">
            <span className="flex items-center gap-3"><span className={`w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0 ${TONE.learn.bg} ${TONE.learn.fg}`}><GraduationCap size={22} /></span>
              <span className="flex-1 min-w-0"><span className="block text-[17px] font-semibold">{t('Onboarding für Neue')}</span><span className="block text-[14.5px] text-mute mt-0.5">{t('{d} von {n} Schritten erledigt', { n: steps.length, d: steps.filter(x => obDone.has(x.id)).length })}</span></span>
              <ChevronRight size={18} className="text-sage-400 shrink-0" /></span>
            <span className="block mt-3"><Bar value={steps.filter(x => obDone.has(x.id)).length} total={steps.length} tone="learn" /></span>
          </button>}
        </div>}
        {q && <><Label>{t('{n} Treffer', { n: hits.length })}</Label>
          {hits.length > 0 && <List>{hits.slice(0, 60).map(a => <Row key={a.id} icon={articleIcon(a)} title={a.title} sub={`${catName(a.cat)} · ${t('{n} Min.', { n: a.minutes })}`} onClick={() => open({ k: 'wiki', item: a })} right={read.has(a.id) ? <Check size={18} className="text-done shrink-0" /> : undefined} />)}</List>}
          {hits.length === 0 && <p className="text-[15.5px] text-mute">{t('Nichts gefunden. Frag {name} oder schick eine Idee ans Büro.', { name: ASSISTANT })}</p>}
        </>}
      </div>
    </div>
  )
}

function WikiArea({ k, open }: { k: string; open: (s: Sub) => void }) {
  const { t, wiki } = useApp()
  const { read, runs } = useWikiRuns()
  const ar = AREAS.find(x => x.key === k) ?? AREAS[0], look = areaLook(k), Icon = look.icon
  const items = wiki.filter(a => a.published && !a.fromNews && areaOf(a.catKey, a.title) === k)
  const cats = [...new Set(items.map(a => a.cat))].sort((x, y) => items.filter(a => a.cat === y).length - items.filter(a => a.cat === x).length)
  const [c, setC] = useState('Alle'), [q, setQ] = useState('')
  // Offenes oben, Gelesenes rutscht nach unten (Wunsch der Inhaberin 22.10.); innerhalb neueste zuerst (26.10.)
  const shown = wikiHits(items.filter(a => c === 'Alle' || a.cat === c), q).sort((x, y) => q.trim() ? 0 : newestFirst(x, y))
  const todo = shown.filter(a => !read.has(a.id)), have = shown.filter(a => read.has(a.id))
  const done = items.filter(a => read.has(a.id)).length
  const row = (a: WikiArticle) => { const n = runs.get(a.id) ?? 0
    return <Row key={a.id} icon={articleIcon(a)} title={a.title} sub={[isNew(a) ? t('Neu') : '', catName(a.cat), a.updated, n ? t('{n}× durchgemacht', { n }) : ''].filter(Boolean).join(' · ')} onClick={() => open({ k: 'wiki', item: a })}
      right={read.has(a.id) ? <span className="w-6 h-6 rounded-full bg-done text-white flex items-center justify-center shrink-0"><Check size={14} strokeWidth={3} /></span> : <Circle size={22} className="text-sage-200 shrink-0" />} /> }
  return (
    <div className="pb-10 px-4">
      <div className={`mt-2 rounded-[22px] p-4 ${TONE[look.tone].bg}`}>
        <div className="flex items-center gap-3.5"><span className={`w-14 h-14 rounded-[16px] bg-white/70 flex items-center justify-center shrink-0 ${TONE[look.tone].fg}`}><Icon size={26} /></span>
          <div className="min-w-0"><h1 className={`font-display text-[25px] leading-tight ${TONE[look.tone].fg}`}>{t(ar.name)}</h1><p className="text-[15px] text-ink/70">{t(ar.desc)}</p></div></div>
        <div className="mt-4 flex items-center gap-3"><span className="flex-1"><Bar value={done} total={items.length} /></span><span className="text-[14.5px] font-semibold tabular-nums">{t('{a} von {b} gelesen', { a: done, b: items.length })}</span></div>
      </div>
      <div className="mt-4"><WikiSearch value={q} onChange={setQ} placeholder={t('Hier suchen …')} /></div>
      {cats.length > 1 && <div className="mt-3"><Chips items={['Alle', ...cats]} value={c} onChange={setC} label={x => x === 'Alle' ? t('Alle') : catName(x)} /></div>}
      {todo.length > 0 && <><Label action={<span className="text-[13px] text-mute tabular-nums">{todo.length}</span>}>{t('Noch offen')}</Label><List>{todo.map(row)}</List></>}
      {have.length > 0 && <><Label action={<span className="text-[13px] text-mute tabular-nums">{have.length}</span>}>{t('Gelesen und bestätigt')}</Label><List>{have.map(row)}</List></>}
      {shown.length === 0 && <p className="mt-4 text-[15.5px] text-mute">{t('Nichts gefunden. Frag {name} oder schick eine Idee ans Büro.', { name: ASSISTANT })}</p>}
    </div>
  )
}

function WikiCategory({ k, name, open }: { k: string; name: string; open: (s: Sub) => void }) {
  const { t, wiki, catEmojis } = useApp()
  const tone = TONE[toneOf(name)]
  const items = wiki.filter(a => a.published && a.catKey === k).sort(newestFirst)
  return (
    <div className="pb-10">
      <div className="px-4">
        <div className={`mt-2 rounded-[22px] p-4 flex items-center gap-4 ${tone.bg}`}>
          <span className="w-14 h-14 rounded-[16px] bg-white/70 flex items-center justify-center text-[30px] shrink-0" aria-hidden="true">{emojiOf(k, catEmojis)}</span>
          <div className="min-w-0"><h1 className={`font-display text-[28px] leading-tight truncate ${tone.fg}`}>{catName(name)}</h1><p className="text-[15px] text-ink/70">{items.length === 1 ? t('1 Artikel') : t('{n} Artikel', { n: items.length })} · {t('neueste zuerst')}</p></div>
        </div>
        <div className="mt-3"><List>{items.map(a => <Row key={a.id} icon={articleIcon(a)} title={a.title} sub={t('{n} Min. · aktualisiert {date}', { n: a.minutes, date: a.updated })} onClick={() => open({ k: 'wiki', item: a })} />)}</List></div>
      </div>
    </div>
  )
}
function wichtig(bs: WikiBlock[] | null): { show: WikiBlock[]; used: Set<WikiBlock> } | null {
  if (!bs) return null
  // Hinweise aus dem Editor bleiben auf ihrer Folie (26.10.); hier nur die importierten „Wichtig“-Abschnitte
  const h = bs.findIndex(x => x.t === 'h' && /^wichtig/i.test(x.text ?? ''))
  if (h >= 0) { const show: WikiBlock[] = []
    const used: WikiBlock[] = [bs[h]]
    for (let i = h + 1; i < bs.length && show.length < 6 && ['p', 'ul', 'ol'].includes(bs[i].t); i++) {
      used.push(bs[i]); if (!/^\W*\w{1,12}\s*(\.\.\.|…)\W*$/.test(bs[i].text ?? '')) show.push(bs[i]) } // „immer...“ als Einleitung fällt weg
    if (show.length) return { show, used: new Set(used) } }
  const p = bs.find(x => x.t === 'p' && /^(\*\*wichtig:?\*\*|wichtig:)\s*/i.test(x.text ?? ''))
  return p ? { show: [{ ...p, text: p.text!.replace(/^(\*\*wichtig:?\*\*|wichtig:)\s*/i, '') }], used: new Set([p]) } : null
}
const ytId = (u: string) => u.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/)?.[1]
// **fett**, *kursiv*, [Text](Link) aus dem Import als echte Auszeichnung
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\)|\n)/g).filter(Boolean)
  return <>{parts.map((p, i) => {
    if (p === '\n') return <br key={i} />
    if (p.startsWith('**') && p.endsWith('**')) return <strong key={i}>{p.slice(2, -2)}</strong>
    const l = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/); if (l) return <a key={i} href={l[2]} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} className="underline underline-offset-2">{l[1]}</a>
    if (p.startsWith('*') && p.endsWith('*') && p.length > 2) return <em key={i}>{p.slice(1, -1)}</em>
    return <span key={i}>{p}</span>
  })}</>
}
// Vorschau aus dem Backoffice läuft als eigene Seite /?vorschau=1 in einem Rahmen mit Handybreite; die Daten legt der Editor hier ab
export const PREVIEW_KEY = 'th-wiki-preview'
export function WikiPreviewFrame() {
  const read = () => { try { return JSON.parse(localStorage.getItem(PREVIEW_KEY) ?? 'null') } catch { return null } }
  const [d, setD] = useState<(WikiPreviewData & { id: string | null; category: string; accessLevel: WikiArticle['accessLevel'] }) | null>(read)
  // Live-Vorschau im Editor (29.10., Matteo): der Editor schreibt beim Tippen neu, der Rahmen zeichnet sofort mit
  useEffect(() => { const f = (e: StorageEvent) => { if (e.key === PREVIEW_KEY) setD(read()) }; window.addEventListener('storage', f); return () => window.removeEventListener('storage', f) }, [])
  return <div className="teamhub-app-shell relative w-full h-[100dvh] bg-paper flex flex-col overflow-hidden">
    <div className="app-content-scroll min-h-0 flex-1 overflow-y-auto no-scrollbar bg-sage-50 pt-3">{d ? <WikiPreview {...d} /> : <p className="p-6 text-mute">Keine Vorschau.</p>}</div>
  </div>
}
// Vorschau aus dem Backoffice (27.10.): derselbe Artikel wie in der App, aber mit dem ungespeicherten Stand aus dem Editor
type WikiPreviewData = { title: string; intro: string; blocks: WikiBlock[]; urls: Record<string, string>; coverPath?: string | null; slide?: number; seq?: number }
export function WikiPreview({ id, title, intro, blocks, urls, category, accessLevel, coverPath, slide, seq }: WikiPreviewData & { id: string | null; category: string; accessLevel: WikiArticle['accessLevel'] }) {
  const words = [intro, ...blocks.map(b => b.t === 'ul' || b.t === 'ol' ? (b.items ?? []).join(' ') : b.text ?? '')].join(' ').split(/\s+/).filter(Boolean).length
  const a: WikiArticle = { id: id ?? 'vorschau', cat: category, catKey: category, title: title.trim() || 'Ohne Titel', minutes: Math.max(1, Math.round(words / 180)), updated: 'gerade eben', at: '', body: [], mediaKind: 'none', mediaUrl: null, published: true, intro, tags: [], accessLevel, imported: false, coverPath: coverPath ?? null, cover: coverPath ? urls[coverPath] ?? null : null }
  const data = useMemo(() => ({ title: a.title, intro, blocks, urls, coverPath, slide, seq }), [seq, title, intro, blocks, urls, coverPath, slide]) // eslint-disable-line react-hooks/exhaustive-deps
  return <WikiDetail a={a} preview={data} />
}
function WikiDetail({ a, preview }: { a: WikiArticle; preview?: WikiPreviewData }) {
  const { quizzes, attempts, lang, t, me } = useApp()
  const [tr8, setTr8] = useState<{ body: string; blocks: WikiBlock[] | null } | null | 'loading' | 'failed'>(null)
  const [orig, setOrig] = useState(false)
  useEffect(() => {
    if (preview || lang === 'DE' || a.fromNews || !supabase) { setTr8(null); return }
    setTr8('loading')
    supabase.functions.invoke('translate', { body: { action: 'article', id: a.id, lang } }).then(({ data, error }) => setTr8(error || !data?.ok ? 'failed' : { body: data.body, blocks: data.blocks }))
  }, [a.id, lang]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!preview && !a.fromNews && supabase && me.id) supabase.from('wiki_views').upsert({ article_id: a.id, employee_id: me.id }, { onConflict: 'article_id,employee_id,day', ignoreDuplicates: true }).then(() => {}) }, [a.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const quiz = quizzes.find(q => a.fromNews ? q.newsId === a.id.slice(5) : q.articleId === a.id)
  // Artikel mit Test gelten erst nach bestandenem Test als gelesen (Wunsch der Inhaberin 22.10.)
  const quizPassed = !!quiz && attempts.some(x => x.quizId === quiz.id && x.employeeId === me.id && x.passed)
  const [full, setFull] = useState<{ body: string; blocks: WikiBlock[] | null; title?: string; intro?: string } | null>(preview ? { body: '', blocks: preview.blocks, title: preview.title, intro: preview.intro } : a.fromNews ? { body: a.body.join('\n\n'), blocks: null } : null)
  const [urls, setUrls] = useState<Record<string, string>>(preview?.urls ?? {})
  useEffect(() => { if (preview) { setFull({ body: '', blocks: preview.blocks, title: preview.title, intro: preview.intro }); setUrls(preview.urls) } }, [preview])
  useEffect(() => {
    if (preview || a.fromNews || !supabase) return
    supabase.from('wiki_articles').select('title, intro, body, blocks').eq('id', a.id).maybeSingle().then(async ({ data }) => {
      setFull({ body: data?.body ?? '', blocks: (data?.blocks as WikiBlock[] | null) ?? null, title: data?.title, intro: data?.intro ?? '' })
      const paths = [...new Set(((data?.blocks ?? []) as WikiBlock[]).flatMap(b => [(b.t === 'img' || b.t === 'file' || b.t === 'video') ? b.src : null, ...(b.media ?? []).map(m => m?.src)]).filter((x): x is string => !!x))]
      if (a.mediaUrl && !/^https?:/.test(a.mediaUrl)) paths.push(a.mediaUrl)
      if (a.coverPath && !/^https?:/.test(a.coverPath)) paths.push(a.coverPath)
      if (paths.length) {
        const { data: signed } = await supabase!.storage.from('media').createSignedUrls(paths, 3600)
        setUrls(Object.fromEntries((signed ?? []).filter(x => x.signedUrl && x.path).map(x => [x.path!, x.signedUrl as string])))
      }
    })
  }, [a])
  const shown = full && !orig && tr8 && typeof tr8 === 'object' ? { body: tr8.body, blocks: tr8.blocks } : full
  // Im Original auch Titel und Kurzfassung auf Deutsch
  const title = orig && full?.title ? full.title : a.title, intro = orig && full?.title ? full.intro : a.intro
  const own = a.mediaUrl ? (urls[a.mediaUrl] ?? (/^https?:/.test(a.mediaUrl) ? a.mediaUrl : null)) : null
  const { read, runs } = useWikiRuns()
  const [ticked, setTickedState] = useState<Set<string>>(new Set())
  // Stand sofort mitführen, damit schnelle Klicks hintereinander nicht auf einem alten Stand aufsetzen
  const tickedRef = useRef(ticked)
  const setTicked = (v: Set<string> | ((x: Set<string>) => Set<string>)) => { const n = typeof v === 'function' ? v(tickedRef.current) : v; tickedRef.current = n; setTickedState(n) }
  const [busy, setBusy] = useState(false)
  // „Wichtig“-Banner oben (Vorlage der Inhaberin 22.10.): der erste Hinweis-Baustein, sonst der Abschnitt
  // „Wichtige Facts …“ der importierten Protokolle oder ein Absatz, der mit „Wichtig“ beginnt. Er fehlt dann unten.
  const allBlocks = shown?.blocks ?? null
  const banner = useMemo(() => wichtig(allBlocks), [allBlocks])
  // Die Überschrift bleibt als Grenze stehen, damit Bilder danach nicht an der Folie davor hängen
  const blocks = allBlocks && banner ? allBlocks.filter(x => !banner.used.has(x) || x.t === 'h') : allBlocks
  // Schritt-Modus (Wunsch der Inhaberin 21.10.): nummerierte Listen werden zu Schritten, sonst ab zwei Zwischentiteln
  // jeder Abschnitt ein Schritt. Aufzählungen werden dann zur Checkliste, Hinweise zur roten Regel.
  // Folien: dieselbe Rechnung wie die Folienliste im Editor (lib/wiki-slides slidesOf)
  const built = slidesOf(blocks ?? (shown ? shown.body.split(/\n\n+/).filter(Boolean).map(text => ({ t: 'p' as const, text })) : []), { title, intro, photo: a.coverPath ?? undefined })
  // Kein Abhaken je Folie mehr (28.10., Matteo: einmal am Schluss reicht); die Schritte zählen nur noch für die Folien
  const timesDone = runs.get(a.id) ?? 0
  const confirmRead = async () => {
    if (preview) { toast(t('Vorschau: hier wird nichts bestätigt')); return }
    if (!supabase || !me.id || a.fromNews) return
    setBusy(true)
    const { error } = await supabase.from('wiki_runs').insert({ article_id: a.id, employee_id: me.id, kind: 'gelesen' })
    setBusy(false)
    if (error && !/duplicate/i.test(error.message)) toast(t('Das hat nicht geklappt'), 'error'); else { toast(t('Gelesen und bestätigt')); reloadRuns() }
  }
  const checklist = (items: string[], i: number, title?: string) => {
    const keys = items.map((_, j) => `u${i}-${j}`), have = keys.filter(k => ticked.has(k)).length
    return <div key={i} className="rounded-[20px] bg-white p-4">
      <div className="flex items-baseline justify-between"><p className="rubric text-ink/80">{title ?? t('Checkliste')}</p><p className="text-[13.5px] text-mute tabular-nums">{t('{a} / {b} bereit', { a: have, b: keys.length })}</p></div>
      <div className="mt-3 space-y-2">{items.map((x, j) => { const on = ticked.has(keys[j])
        return <button key={j} onClick={() => setTicked(s0 => { const n = new Set(s0); if (n.has(keys[j])) n.delete(keys[j]); else n.add(keys[j]); return n })} className={`w-full min-h-[48px] rounded-[14px] px-3.5 py-2.5 flex items-center gap-3 text-left text-[16.5px] ${on ? 'bg-done-50' : 'bg-sage-50'}`}>
          <span className={`flex-1 ${on ? 'line-through text-mute' : ''}`}><Rich text={x} /></span>
          <span className={`w-6 h-6 rounded-[7px] flex items-center justify-center shrink-0 ${on ? 'bg-done text-white' : 'bg-white shadow-[inset_0_0_0_1.5px_#B9C4AF]'}`}>{on && <Check size={14} strokeWidth={3} />}</span>
        </button> })}</div>
    </div>
  }
  const block = (b: WikiBlock, i: number, inStep = false): ReactNode => {
    switch (b.t) {
      case 'h': return <h2 key={i} className={`${b.level && b.level >= 3 ? 'text-[17px]' : 'text-[20px]'} font-medium tracking-tight pt-3`}>{b.text}</h2>
      case 'p': return <p key={i}><Rich text={b.text ?? ''} /></p>
      case 'quote': return inStep ? <div key={i} className="rounded-[14px] bg-note-50 px-3.5 py-2.5 text-[15.5px] text-[#6B4A16] flex gap-2"><AlertTriangle size={16} className="text-note shrink-0 mt-0.5" /><span><Rich text={b.text ?? ''} /></span></div>
        : <div key={i} className="rounded-[18px] bg-duty-50 px-4 py-3.5 flex gap-3 text-[#6E2A1F] shadow-[inset_0_0_0_1px_rgba(147,57,43,.18)]"><AlertTriangle size={20} className="text-duty shrink-0 mt-0.5" /><div><p className="rubric text-duty">{t('Wichtige Regel')}</p><p className="mt-1 text-[16.5px] leading-snug"><Rich text={b.text ?? ''} /></p></div></div>
      case 'ol': return <ol key={i} className="list-decimal pl-5 space-y-1.5">{b.items?.map((x, j) => <li key={j}><Rich text={x} /></li>)}</ol>
      // Häkchen nur bei bewusst markierten Checklisten (29.10., Matteo); normale Aufzählungen bleiben Listen
      case 'ul': return b.check && !inStep ? checklist(b.items ?? [], i, (() => { const prev = blocks?.[i - 1]; return prev?.t === 'h' ? prev.text : undefined })()) : <ul key={i} className="list-disc pl-5 space-y-1.5">{b.items?.map((x, j) => <li key={j}><Rich text={x} /></li>)}</ul>
      case 'img': return urls[b.src!] ? <img key={i} src={urls[b.src!]} alt="" loading="lazy" className="w-full rounded-[16px] bg-sage-100" /> : <div key={i} className="w-full aspect-[4/3] rounded-[16px] bg-sage-100" />
      case 'video': { if (b.src) return urls[b.src] ? <video key={i} src={urls[b.src]} controls playsInline className="w-full rounded-[16px] bg-olive-700" /> : <div key={i} className="w-full aspect-video rounded-[16px] bg-sage-100" />
        const id = b.url ? ytId(b.url) : null
        return id ? <iframe key={i} className="w-full aspect-video rounded-[16px]" src={`https://www.youtube-nocookie.com/embed/${id}`} title={t('Video')} allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
          : <a key={i} href={b.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sage-800 underline"><Play size={16} />{t('Video öffnen')}</a> }
      case 'file': return <a key={i} href={urls[b.src!] ?? '#'} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 text-[17px]"><span className="w-9 h-9 rounded-xl bg-sage-50 flex items-center justify-center text-sage-800 shrink-0"><FileText size={17} /></span><span className="flex-1 min-w-0 truncate">{b.name ?? t('Datei')}</span><ArrowUpRight size={16} className="text-sage-400" /></a>
      default: return null
    }
  }
  const isRead = read.has(a.id)
  const area = areaOf(a.catKey, a.title)
  const look = areaLook(area), LookIcon = look.icon
  // Folien (Vorlage der Inhaberin 26.10.): Galerie oben, wichtigste Info im Balken, Text und Video darunter
  const slides = built.slides
  // Altes Artikelvideo oben: in den Banner der Titelfolie
  if (!slides[0].photo && !slides[0].video && a.mediaUrl && (a.mediaKind === 'youtube' || a.mediaKind === 'video'))
    slides[0].video = a.mediaKind === 'youtube' ? { t: 'video', url: a.mediaUrl } : { t: 'video', src: a.mediaUrl }
  if (quiz && full) slides.push({ key: 'quiz', kind: 'quiz', title: t('Wissenstest'), sub: t('Gilt erst als gelesen, wenn du den Test bestanden hast.'), body: [] })
  const [idx, setIdx] = useState(0)
  const [zoom, setZoom] = useState<string | null>(null)
  const [play, setPlay] = useState<ItemMedia | null>(null)
  const rail = useRef<HTMLDivElement>(null), topRef = useRef<HTMLDivElement>(null)
  useEffect(() => { setIdx(0); rail.current?.scrollTo({ left: 0 }) }, [a.id])
  const cur = slides[Math.min(idx, slides.length - 1)]
  // Grosses Format, sobald ein Drittel der Folien Bild oder Video hat (26.10., Renée: „Fotos sollten grösser sein“)
  const tall = slides.filter(x => x.photo || x.video).length * 3 >= slides.length
  // Ziel einer Pfeil-Bewegung: solange die Galerie dorthin gleitet, zählt die Zwischenposition nicht als Folie.
  // Sonst setzte onScroll die Folie zurück, und wer schnell tippte, verlor Tipps (28.10.)
  const aim = useRef<{ n: number; until: number } | null>(null)
  // Bleibt die Galerie zwischen zwei Folien stehen (iPhone bricht Schwung oder Gleiten manchmal ab, 29.10. Matteo),
  // zieht sie nach einer kurzen Ruhe auf die nächste ganze Folie. Solange ein Finger liegt, nie.
  const settle = useRef(0), touching = useRef(false)
  const snap = () => {
    const el = rail.current; if (!el || touching.current) return
    const w = el.clientWidth || 1, a = aim.current
    const n = Math.max(0, Math.min(slides.length - 1, a && Date.now() < a.until + 600 ? a.n : Math.round(el.scrollLeft / w)))
    if (Math.abs(el.scrollLeft - n * w) > 2) el.scrollTo({ left: n * w, behavior: 'smooth' })
    else setIdx(n)
  }
  const arm = (ms: number) => { clearTimeout(settle.current); settle.current = window.setTimeout(snap, ms) }
  useEffect(() => () => clearTimeout(settle.current), [])
  // Editor-Vorschau: zur Folie springen, an der gerade geschrieben wird
  useEffect(() => { if (preview?.slide != null && preview.slide !== idx) go(preview.slide) }, [preview?.slide, preview?.seq]) // eslint-disable-line react-hooks/exhaustive-deps
  const go = (i: number, up = false) => {
    const el = rail.current, n = Math.max(0, Math.min(slides.length - 1, i))
    // Erst senkrecht ohne Gleiten, dann waagrecht: zwei gleichzeitige Gleitbewegungen bricht Safari gern mittendrin ab
    if (up) scrollInPane(topRef.current?.closest<HTMLElement>('.app-content-scroll') ?? null, topRef.current, 'start')
    if (el) el.scrollTo({ left: n * el.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    aim.current = { n, until: Date.now() + 900 }
    setIdx(n)
    arm(1100)
  }
  const photoOf = (s: Slide) => s.photo ? urls[s.photo] ?? (s.kind === 'cover' && s.photo === a.coverPath && a.cover ? a.cover : /^https?:/.test(s.photo) ? s.photo : null) : s.kind === 'cover' ? (own && a.mediaKind === 'photo' ? own : COVER_PHOTO[area] ?? '/hero-studio.jpg') : null
  const kicker = (s: Slide) => !s.kicker ? (s.kind === 'cover' ? catName(a.cat) : null)
    : s.kicker.k === 'step' ? t('Schritt {a} von {b}', { a: s.kicker.no, b: s.kicker.total })
    : s.kicker.k === 'photo' ? t('Bild {a} von {b}', { a: s.kicker.no, b: s.kicker.total })
    : s.kicker.k === 'point' ? t('Punkt {a} von {b}', { a: s.kicker.no, b: s.kicker.total })
    : s.kicker.k === 'wichtig' ? t('Wichtig') : s.kicker.k === 'video' ? t('Video') : s.kicker.text
  const bodyItem = (x: SlideBody, i: number) => x.k === 'text' ? <p key={i}><Rich text={x.text} /></p>
    : x.k === 'parts' ? <ul key={i} className="space-y-1.5">{x.parts.map((y, j) => <li key={j} className="flex gap-2"><span className="mt-[11px] w-1.5 h-1.5 rounded-full bg-sage-400 shrink-0" /><span><Rich text={y} /></span></li>)}</ul>
    : x.k === 'check' ? checklist(x.items, 5000 + x.key, x.title)
    : x.b.t === 'ul' && x.b.check ? checklist(x.b.items ?? [], blocks ? blocks.indexOf(x.b) : i)
    : block(x.b, blocks ? blocks.indexOf(x.b) : i, x.b.t !== 'quote')
  const next = slides[idx + 1]
  // Bestätigen wird erst 1,2 s nach dem Ankommen auf der letzten Folie aktiv
  const [armed, setArmed] = useState(false)
  useEffect(() => { if (next) { setArmed(false); return } const tm = setTimeout(() => setArmed(true), 1200); return () => clearTimeout(tm) }, [idx, !!next]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <article className="pb-4">
      <div ref={topRef} className="scroll-mt-2 md:px-5 md:pt-2">
        <div className="relative md:rounded-[22px] overflow-hidden">
          <div ref={rail} onScroll={e => { arm(180); const el = e.currentTarget, n = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
            const a = aim.current; if (a) { if (n !== a.n && Date.now() < a.until) return; aim.current = null }
            if (n !== idx) setIdx(n) }}
            onTouchStart={() => { touching.current = true; aim.current = null; clearTimeout(settle.current) }}
            onTouchEnd={() => { touching.current = false; arm(350) }} onTouchCancel={() => { touching.current = false; arm(350) }}
            onPointerDown={() => { aim.current = null }} onWheel={() => { aim.current = null }}
            className="flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-roledescription={t('Galerie')}>
            {slides.map((s, i) => { const src = photoOf(s), k = kicker(s), Head = s.kind === 'cover' ? 'h1' : 'p'
              return <div key={s.key} className={`relative w-full shrink-0 snap-center ${tall ? 'aspect-[4/5] max-h-[74vh] md:aspect-[4/3] md:max-h-[640px]' : 'aspect-[5/4] max-h-[50vh] md:aspect-[16/10] md:max-h-[460px]'} bg-olive-900 overflow-hidden`} aria-label={t('Folie {a} von {b}', { a: i + 1, b: slides.length })}>
                {s.video ? <SlideVideo v={s.video} urls={urls} onPlay={() => setPlay(s.video!)} label={t('Video abspielen')} />
                  : src ? <SlidePhoto src={src} onOpen={() => setZoom(src)} label={t('Bild gross anzeigen')} />
                  : <div className={`absolute inset-0 flex items-start justify-center pt-[16%] ${TONE[s.kind === 'quiz' ? 'learn' : look.tone].bg}`}>
                    {s.kind === 'step' && s.kicker?.k === 'step' ? <span className={`font-display text-[120px] leading-none ${TONE[look.tone].fg} opacity-80`}>{s.kicker.no}</span>
                      : s.no ? <span className={`font-display text-[120px] leading-none ${TONE[look.tone].fg} opacity-80`}>{s.no}</span>
                      : s.kind === 'quiz' ? <GraduationCap size={96} strokeWidth={1.3} className={TONE.learn.fg} /> : <LookIcon size={96} strokeWidth={1.3} className={`${TONE[look.tone].fg} opacity-80`} />}
                  </div>}
                {/* Der graue Balken: die wichtigste Info dieser Folie */}
                <div className="absolute inset-x-0 bottom-0 bg-[#2E322C]/90 backdrop-blur-[2px] px-4 pt-3 pb-3.5 text-white">
                  {k && <span className={`inline-flex px-2 py-0.5 rounded-[6px] text-[11.5px] font-bold uppercase tracking-[.06em] ${s.kicker?.k === 'wichtig' ? 'bg-[#F2A99C] text-[#4A1A12]' : 'bg-brass text-white'}`}>{k}</span>}
                  <Head className={`${k ? 'mt-1.5' : ''} ${s.kind === 'cover' ? 'text-[23px]' : 'text-[19px]'} font-semibold leading-snug tracking-tight line-clamp-2`}>{s.title}</Head>
                  {s.sub && <p className="mt-1 text-[15px] leading-snug text-white/80 line-clamp-2">{s.sub}</p>}
                </div>
              </div> })}
          </div>
          {slides.length > 1 && <>
            {idx > 0 && <button onClick={() => go(idx - 1)} aria-label={t('Vorherige Folie')} className="absolute left-2.5 top-[38%] w-11 h-11 rounded-full bg-black/45 text-white flex items-center justify-center"><ChevronLeft size={22} /></button>}
            {idx < slides.length - 1 && <button onClick={() => go(idx + 1)} aria-label={t('Nächste Folie')} className="absolute right-2.5 top-[38%] w-11 h-11 rounded-full bg-black/45 text-white flex items-center justify-center"><ChevronRight size={22} /></button>}
          </>}
        </div>
      </div>
      {slides.length > 1 && <div className="px-5 mt-3 flex items-center justify-between gap-3">
        {slides.length <= 12 ? <div className="flex items-center gap-1.5">{slides.map((s, i) => <button key={s.key} onClick={() => go(i)} aria-label={t('Folie {a} von {b}', { a: i + 1, b: slides.length })} className="h-6 flex items-center"><span className={`block h-1.5 rounded-full transition-all ${i === idx ? 'w-6 bg-olive-800' : 'w-1.5 bg-sage-200'}`} /></button>)}</div>
          : <div className="flex-1 h-1.5 rounded-full bg-sage-100 overflow-hidden"><div className="h-full bg-olive-800 transition-all" style={{ width: `${((idx + 1) / slides.length) * 100}%` }} /></div>}
        {/* „Zum Anfang“ steht immer da und wird nur unsichtbar, damit nichts verrutscht (29.10. Matteo: 22 Folien zurückwischen) */}
        <span className="flex items-center gap-3 shrink-0">
          <button onClick={() => go(0, true)} aria-hidden={idx === 0} tabIndex={idx === 0 ? -1 : 0} className={`h-8 px-2.5 -my-1 rounded-full bg-white text-[13.5px] font-medium text-ink/80 inline-flex items-center gap-1 ${idx === 0 ? 'invisible' : ''}`}><ChevronsLeft size={15} />{t('Zum Anfang')}</button>
          <span className="text-[13.5px] text-mute tabular-nums">{idx + 1} / {slides.length}</span>
        </span>
      </div>}
      <div className="px-5">
        {cur.kind === 'cover' && <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-full text-[13px] font-semibold bg-white text-ink/80 inline-flex items-center gap-1"><Clock size={12} />{t('{n} Min. Lesedauer', { n: a.minutes })}</span>
            {slides.length > 1 && <span className="px-2.5 py-1 rounded-full text-[13px] font-semibold bg-white text-ink/80">{t('{n} Folien', { n: slides.length })}</span>}
            {quiz && <span className={`px-2.5 py-1 rounded-full text-[13px] font-semibold inline-flex items-center gap-1 ${quizPassed ? `${TONE.done.bg} ${TONE.done.fg}` : `${TONE.duty.bg} ${TONE.duty.fg}`}`}>{quizPassed ? <Check size={12} /> : <GraduationCap size={12} />}{quizPassed ? t('Test bestanden') : t('mit Test')}</span>}
            {(a.mediaKind === 'video' || a.mediaKind === 'youtube' || blocks?.some(x => x.t === 'video')) && <span className={`px-2.5 py-1 rounded-full text-[13px] font-semibold ${TONE.learn.bg} ${TONE.learn.fg}`}>{t('mit Video')}</span>}
            {a.accessLevel !== 'alle' && <span className="px-2.5 py-1 rounded-full text-[13px] bg-white text-ink/70 inline-flex items-center gap-1"><Lock size={12} />{a.accessLevel === 'buero' ? t('Büro') : t('Filialleitung')}</span>}
            {timesDone > 0 && <span className={`px-2.5 py-1 rounded-full text-[13px] font-semibold ${TONE.done.bg} ${TONE.done.fg}`}>{t('{n}× durchgemacht', { n: timesDone })}</span>}
            <span className="text-[13px] text-mute">{t('aktualisiert {date}', { date: a.updated })}</span>
          </div>
          {banner && <div className="mt-4 rounded-[20px] bg-[#232821] px-4 py-3.5">
            <p className="flex items-center gap-2 text-[14px] font-semibold uppercase tracking-[.05em] text-[#F2A99C]"><AlertTriangle size={17} />{t('Wichtig')}</p>
            <div className="mt-1.5 space-y-1.5 text-[16.5px] leading-snug text-white/90">{banner.show.map((x, i) => x.t === 'ul' || x.t === 'ol'
              ? <ul key={i} className="space-y-1">{x.items?.map((y, j) => <li key={j} className="flex gap-2"><span className="mt-[9px] w-1.5 h-1.5 rounded-full bg-white/60 shrink-0" /><span><Rich text={y} /></span></li>)}</ul>
              : <p key={i}><Rich text={x.text ?? ''} /></p>)}</div>
          </div>}
          {lang !== 'DE' && !a.fromNews && <p className="mt-2 text-[14.5px] text-mute">{tr8 === 'loading' ? t('Wird übersetzt …') : tr8 === 'failed' ? t('Übersetzung gerade nicht möglich, Original wird angezeigt.') : <button onClick={() => setOrig(!orig)} className="text-olive-700">{orig ? t('Übersetzung anzeigen') : t('Automatisch übersetzt · Original')}</button>}</p>}
          {!full && <p className="mt-6 text-mute">{t('Lädt …')}</p>}
        </>}
        {cur.body.length > 0 && <div className="mt-4 space-y-3 text-[17.5px] leading-relaxed">{cur.body.map(bodyItem)}</div>}
        {cur.kind === 'quiz' && quiz && <QuizRunner quiz={quiz} onPassed={reloadRuns} />}
        {/* Zurück und Weiter; auf der letzten Folie bleibt rechts eine Lücke (28.10., Matteo: „Gelesen & bestätigen“ stand genau
            dort, wo vorher „Weiter“ war, und wer schnell durchtippte, bestätigte aus Versehen) */}
        {(idx > 0 || next) && <div className="mt-6 grid grid-cols-2 gap-2">
          {idx > 0 ? <button onClick={() => go(idx - 1, true)} className="h-12 px-3 rounded-[16px] bg-white text-[15.5px] font-medium flex items-center justify-center gap-1.5"><ChevronLeft size={17} />{idx === 1 ? t('Zum Anfang') : t('Zurück')}</button> : <span />}
          {next ? <button onClick={() => go(idx + 1, true)} className="h-12 px-3 rounded-[16px] bg-olive-800 text-white text-[15.5px] font-semibold flex items-center justify-center gap-1.5 min-w-0"><span className="truncate">{next.kind === 'quiz' ? t('Zum Test') : next.kicker?.k === 'step' ? t('Zu Schritt {n}', { n: next.kicker.no }) : t('Weiter')}</span><ChevronRight size={17} className="shrink-0" /></button>
            : <span className="h-12 rounded-[16px] border border-dashed border-sage-200 flex items-center justify-center text-[14px] text-mute">{t('Ende')}</span>}
        </div>}
        {/* Einmal bestätigen am Schluss, abgesetzt und erst kurz nach dem Ankommen auf der letzten Folie aktiv */}
        {!next && !a.fromNews && (isRead ? <div className={`mt-5 h-12 rounded-[16px] flex items-center justify-center gap-2 font-semibold ${TONE.done.bg} ${TONE.done.fg}`}><Check size={18} />{t('Gelesen und bestätigt')}</div>
          : quiz && !quizPassed ? null
          : full && <div className="mt-5 rounded-[20px] bg-white p-4">
            <p className="text-[16px] font-semibold">{t('Alles gelesen?')}</p>
            <p className="mt-0.5 text-[14.5px] text-mute">{t('Bestätige, dass du den Artikel gelesen hast. Das zählt für deinen Fortschritt.')}</p>
            <button disabled={busy || !armed} onClick={confirmRead} className="mt-3 w-full h-12 px-3 rounded-[14px] bg-done text-white text-[15.5px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition-opacity"><Check size={17} />{t('Gelesen & bestätigen')}</button>
          </div>)}
        {/* Fragen und Kommentare zum Artikel (Renée 02.12.), nur am Ende und nicht in der Vorschau */}
        {!next && !preview && !a.fromNews && <ContentComments kind="wiki" id={a.id} title={t('Fragen und Kommentare')} placeholder={t('Frage oder Kommentar zum Artikel …')} />}
      </div>
      {play && <ViewportOverlay label={t('Video')} onClose={() => setPlay(null)} className="bg-black flex items-center justify-center">
        {play.src ? <video src={urls[play.src] ?? (/^https?:/.test(play.src) ? play.src : undefined)} controls autoPlay playsInline className="max-w-full max-h-full" />
          : ytId(play.url ?? '') ? <iframe className="w-full aspect-video max-h-full" src={`https://www.youtube-nocookie.com/embed/${ytId(play.url ?? '')}?autoplay=1&playsinline=1`} title={t('Video')} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
          : <a href={play.url} target="_blank" rel="noreferrer" className="text-white underline">{t('Video öffnen')}</a>}
        <button onClick={() => setPlay(null)} aria-label={t('Schliessen')} className="absolute top-[max(12px,env(safe-area-inset-top))] right-3 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center"><X size={22} /></button>
      </ViewportOverlay>}
      {zoom && <ViewportOverlay label={t('Bild')} onClose={() => setZoom(null)} className="bg-black/92 flex items-center justify-center">
        <img src={zoom} alt="" className="max-w-full max-h-full object-contain" />
        <button onClick={() => setZoom(null)} aria-label={t('Schliessen')} className="absolute top-[max(12px,env(safe-area-inset-top))] right-3 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center"><X size={22} /></button>
      </ViewportOverlay>}
    </article>
  )
}
// Querformat und Bildschirmfotos ganz zeigen (auf unscharfem Grund), Hochformat füllt die Folie
const COVER_PHOTO: Record<string, string> = { behandlung: '/hero-studio.jpg', hygiene: '/hero-studio.jpg', studio: '/hero-empfang.jpg', team: '/login-studio.webp', lernen: '/login-studio.webp' }
// Video im Banner: Standbild mit grossem Abspielknopf, Antippen spielt es im Vollbild ab
function SlideVideo({ v, urls, onPlay, label }: { v: ItemMedia; urls: Record<string, string>; onPlay: () => void; label: string }) {
  const src = v.src ? urls[v.src] ?? (/^https?:/.test(v.src) ? v.src : null) : null, id = v.url ? ytId(v.url) : null
  return <button type="button" onClick={onPlay} aria-label={label} className="absolute inset-0 block bg-olive-900">
    {src ? <video src={`${src}#t=0.1`} preload="metadata" muted playsInline className="absolute inset-0 w-full h-full object-cover pointer-events-none" />
      : id ? <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" className="absolute inset-0 w-full h-full object-cover scale-[1.34]" /> : null}
    <span className="absolute left-1/2 top-[40%] -translate-x-1/2 -translate-y-1/2 w-[72px] h-[72px] rounded-full bg-white/90 text-olive-900 flex items-center justify-center shadow-lg"><Play size={32} className="ml-1" fill="currentColor" /></span>
  </button>
}
function SlidePhoto({ src, onOpen, label }: { src: string; onOpen: () => void; label: string }) {
  const [fit, setFit] = useState<'cover' | 'contain'>(/bildschirmfoto|screenshot/i.test(src) ? 'contain' : 'cover')
  return <button type="button" onClick={onOpen} aria-label={label} className="absolute inset-0 block">
    {fit === 'contain' && <img src={src} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-60" />}
    <img src={src} alt="" loading="lazy" draggable={false} onLoad={e => { const r = e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight); if (r > 1.05 || r < 0.55) setFit('contain') }}
      className={`absolute inset-0 w-full h-full ${fit === 'contain' ? 'object-contain pb-[86px]' : 'object-cover'}`} />
  </button>
}
function Onboarding({ open }: { open: (s: Sub) => void }) {
  const { steps, obDone, toggleStep, wiki, t } = useApp()
  return (
    <div className="px-5 pb-10"><h1 className="mt-3 text-[26px] font-medium tracking-tight">{t('Onboarding')}</h1>
      <p className="mt-1 text-[15.5px] text-mute">{t('Alles für deine ersten Tage. Deine Respo sieht, wie weit du bist.')}</p>
      <Card onClick={() => open({ k: 'install' })} className="mt-4 p-4 flex items-center gap-3"><span className="w-10 h-10 rounded-xl bg-olive-700 text-white flex items-center justify-center"><Smartphone size={19} /></span><span className="flex-1"><span className="block text-[17px] font-medium">{t('Zuerst: TeamHub aufs Handy')}</span><span className="block text-[13px] text-mute">{t('Auf den Home-Bildschirm legen und Mitteilungen einschalten')}</span></span><ChevronRight size={18} className="text-sage-400" /></Card>
      <button onClick={() => openNewBenniChat(t('Lass uns mit dem Onboarding weiterlernen.'))} className="mt-3 w-full rounded-[16px] bg-white p-4 flex items-center gap-3 text-left"><BMark className="w-10 h-10 text-[17px]" /><span className="flex-1"><span className="block text-[17px] font-medium">{t('Mit Marc lernen')}</span><span className="block text-[13px] text-mute">{t('Schritt für Schritt, mit kurzer Kontrollfrage')}</span></span><ChevronRight size={18} className="text-sage-400" /></button>
      <div className="mt-4 h-[3px] rounded-full bg-sage-100 overflow-hidden"><div className="h-full bg-olive-700 transition-all" style={{ width: (steps.length ? steps.filter(s => obDone.has(s.id)).length / steps.length * 100 : 0) + '%' }} /></div>
      <div className="mt-5 space-y-2">
        {steps.map((s, i) => { const art = wiki.find(w => w.id === s.articleId)
          return <div key={s.id} className="rounded-[16px] bg-white p-4 flex items-center gap-3">
            <button onClick={() => toggleStep(s.id)} className={`w-8 h-8 rounded-full flex items-center justify-center text-[14.5px] font-medium shrink-0 ${obDone.has(s.id) ? 'bg-sage-600 text-white' : 'bg-sage-50 text-sage-800'}`}>{obDone.has(s.id) ? <Check size={15} /> : i + 1}</button>
            <button onClick={() => art ? open({ k: 'wiki', item: art }) : toggleStep(s.id)} className="flex-1 text-left"><span className="block text-[17px]">{s.title}</span><span className="block text-[13px] text-mute">{t('{n} Min.', { n: s.minutes })}{art ? ' · ' + t('Artikel öffnen') : ''}</span></button>
          </div> })}
      </div>
    </div>
  )
}

/* ---------- Menü ---------- */
function MenuView({ open, onLogout, onSwitch }: { open: (s: Sub) => void; onLogout: () => void; onSwitch?: () => void }) {
  const { me, t, tickets, news, read, staff, steps, obDone } = useApp()
  const mailUnread = useMailUnread()
  const obComplete = useOnboardingComplete()
  const unread = live(news).filter(n => n.mustRead && !read.has(n.id)).length
  const tiles: [string, string, typeof Users, Sub][] = [
    ['News', unread ? t('{n} ungelesen', { n: unread }) : t('alles gelesen'), Newspaper, { k: 'news-list' }], ['Kalender', t('Termine, Schulungen und Events'), CalendarDays, { k: 'events' }],
    ['Team', t('{n} Personen', { n: staff.filter(s => s.active).length }), Users, { k: 'team' }], ['Melden & Ideen', t('{n} offen', { n: tickets.filter(x => x.kind !== 'Learning' && x.status !== 'Erledigt').length }), Lightbulb, { k: 'tickets' }],
    ['Learning', t('Videos und Tipps aus den Studios'), GraduationCap, { k: 'tickets', learning: true }],
    ['Posteingang', mailUnread ? t('{n} ungelesen', { n: mailUnread }) : t('Deine Firmen-Mails'), Mail, { k: 'inbox' }],
    ['Zeit & Ferien', t('Stempeluhr, Ferien, Arbeitszeit'), Plane, { k: 'time' }],
    ['App & Mitteilungen', t('Auf deinem Handy einrichten'), Smartphone, { k: 'install' }],
    // Onboarding bleibt nachlesbar, auch wenn es im Wissen nicht mehr erscheint (Renée 27.10.)
    ...(steps.length ? [['Onboarding', obComplete ? t('Abgeschlossen') : t('{d} von {n} Schritten erledigt', { n: steps.length, d: steps.filter(x => obDone.has(x.id)).length }), GraduationCap, { k: 'onboarding' }] as [string, string, typeof Users, Sub]] : []),
  ]
  return (
    <div className="pb-10"><Title>{t('Menü')}</Title>
      <div className="px-5">
        <List>
          <Row title={`${me.first} ${me.last}`} sub={`${me.role} · ${me.branch}`} onClick={() => open({ k: 'me' })} />
        </List>
        {/* Büro und Filialleitung: dasselbe Backoffice wie am Computer (28.10.) */}
        {onSwitch && <div className="mt-3"><List><Row icon={<Monitor size={19} strokeWidth={1.6} />} title={t('Verwaltung')} sub={t('Backoffice wie am Computer')} onClick={onSwitch} /></List></div>}
        <div className="mt-3"><List>
          {tiles.map(([title, sub, Icon, target]) => <Row key={title} icon={<Icon size={19} strokeWidth={1.6} />} title={t(title)} sub={sub} onClick={() => open(target)} />)}
        </List></div>
        {/* Aus Phorest: bleibt erreichbar, steht aber nicht mehr im Vordergrund (Inhaberin 21.10.) */}
        <Label>{t('Aus Phorest')}</Label>
        <List>
          <Row icon={<CalendarDays size={19} strokeWidth={1.6} />} title={t('Kundentermine')} sub={`${t('Alle Studios')} · ${t('live aus Phorest')}`} onClick={() => open({ k: 'book' })} />
          <Row icon={<Search size={19} strokeWidth={1.6} />} title={t('Kundenhistorie')} sub={t('Besuche und Notizen von Kunden')} onClick={() => open({ k: 'clients' })} />
          {me.app_role !== 'buero' && <Row icon={<TrendingUp size={19} strokeWidth={1.6} />} title={t('Meine Performance')} sub={t('Kennzahlen, Ziele und Bewertungen')} onClick={() => open({ k: 'perf' })} />}
        </List>
        <div className="mt-3"><List>
          <Row icon={<Link2 size={19} strokeWidth={1.6} />} title={t('Verbindungen')} sub={t('Phorest, Timebutler, Postfach')} onClick={() => open({ k: 'conn' })} />
        </List></div>
        <button onClick={onLogout} className="mt-6 flex items-center gap-2 text-[17px] text-mute"><LogOut size={18} />{t('Abmelden')}</button>
      </div>
    </div>
  )
}

function Team({ open }: { open: (s: Sub) => void }) {
  const { staff, branches, me, t } = useApp()
  const [q, setQ] = useState(''), [b, setB] = useState('Alle')
  // Mitarbeiterinnen sehen nur das eigene Studio und das Büro (Renée 02.12., wie die Rechte in Phorest)
  const mine = [me.branch_id, ...(me.extra ?? [])], staffOnly = me.app_role === 'mitarbeiterin'
  const visible = (x: Staff) => !staffOnly || x.id === me.id || x.branch_id === 'buero' || mine.includes(x.branch_id) || (x.extra ?? []).some(e => mine.includes(e))
  const shownBranches = branches.filter(x => !staffOnly || mine.includes(x.id) || x.id === 'buero')
  const list = useMemo(() => staff.filter(s => s.active && visible(s) && (b === 'Alle' || s.branch === b) && `${s.first} ${s.last} ${s.role} ${s.skills.join(' ')}`.toLowerCase().includes(q.toLowerCase())), [q, b, staff]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pb-10"><Title>{t('Team')}</Title>
      <div className="px-5 space-y-3"><SearchBox value={q} onChange={setQ} placeholder={t('Name oder Skill, z. B. Pediküre')} /><Chips items={['Alle', ...shownBranches.map(x => x.name)]} value={b} onChange={setB} label={x => x === 'Alle' ? t('Alle') : x} />
        <p className="text-[13px] text-mute pt-1">{t('{n} Personen', { n: list.length })}</p>
        <List>{list.map(s => <Row key={s.id} icon={<Avatar s={s} photo={s.photo} size="w-9 h-9" />} title={`${s.first} ${s.last}`} sub={`${s.role} · ${s.branch}${s.skills.length ? ' · ' + s.skills.slice(0, 3).join(', ') : ''}`} onClick={() => open({ k: 'profile', item: s })} />)}</List>
      </div>
    </div>
  )
}

/* ---------- Kundenhistorie aus Phorest (Zusammenfassung durch Marc) ---------- */
function ClientHistoryView({ cid }: { cid?: string }) {
  const { t, me } = useApp()
  const [q, setQ] = useState(''), [hits, setHits] = useState<ClientHit[] | null>(null), [h, setH] = useState<(ClientHistory & { id: string }) | null>(null)
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const day = useMyDay()
  const search = async () => {
    if (q.trim().length < 3 || busy) return
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    setBusy(true); setErr(''); setH(null)
    const r = await phorest<{ ok: boolean; clients: ClientHit[]; error?: string }>({ action: 'client_search', q })
    setBusy(false)
    if (!r.ok) { setErr(t(r.error === 'contact_search_forbidden' ? 'Suche bitte über den Namen. Telefon und E-Mail sieht nur die Respo.' : 'Phorest ist gerade nicht erreichbar. Bitte später noch einmal öffnen.')); return }
    setHits(r.clients)
  }
  const pick = async (id: string) => {
    setBusy(true); setErr('')
    const r = await phorest<ClientHistory>({ action: 'client_history', client_id: id, months: 12, summary: true })
    setBusy(false)
    if (!r.ok) { setErr(t('Phorest ist gerade nicht erreichbar. Bitte später noch einmal öffnen.')); return }
    setH({ ...r, id })
  }
  // Aus Bennis Kundenkarte: direkt die Historie dieser Kundin
  useEffect(() => { if (cid) pick(cid) }, [cid]) // eslint-disable-line react-hooks/exhaustive-deps
  const fmt = (d: string) => d ? new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: '2-digit' }).format(new Date(d + 'T12:00:00Z')) : ''
  // Eigene Kundinnen von heute als Schnellwahl
  const todays = (day?.appointments ?? []).filter((a, i, l) => a.client_id && l.findIndex(b => b.client_id === a.client_id) === i)
  if (h) return <ClientDetail h={h} fmt={fmt} onBack={() => setH(null)} />
  return (
    <div className="pb-10"><Title>{t('Kundenhistorie')}</Title>
      <div className="px-5">
        <div className="flex gap-2"><div className="min-w-0 flex-1"><SearchBox value={q} onChange={setQ} onSubmit={search} placeholder={t(me.app_role === 'mitarbeiterin' ? 'Kunden suchen' : 'Name, E-Mail oder Telefon')} /></div>
          <button disabled={busy || q.trim().length < 3} onClick={search} className="shrink-0 whitespace-nowrap h-11 px-4 rounded-[10px] bg-olive-700 text-white text-[15.5px] disabled:opacity-40">{t('Suchen')}</button></div>
        {err && <p className="mt-3 text-[14.5px] text-alert">{err}</p>}
        {busy && <p className="mt-4 text-[15.5px] text-mute">{t('Lädt aus Phorest …')}</p>}
        {hits && !busy && <div className="mt-4"><List>{hits.length === 0 && <Empty>{t('Keine Kunden gefunden.')}</Empty>}
          {hits.map(c => <Row key={c.client_id} title={c.name} sub={[c.since && t('seit {d}', { d: fmt(c.since) }), c.phone_tail && `…${c.phone_tail}`].filter(Boolean).join(' · ')} onClick={() => pick(c.client_id)} />)}</List></div>}
        {!hits && !busy && <>
          <Label>{t('Deine Kunden heute')}</Label>
          <List>
            {!day && <Empty>{t('Lädt aus Phorest …')}</Empty>}
            {day && todays.length === 0 && <Empty>{t(me.app_role === 'mitarbeiterin' ? 'Heute keine Termine. Such Kunden über den Namen.' : 'Heute keine Termine. Such Kunden über Name, E-Mail oder Telefon.')}</Empty>}
            {todays.map(a => <Row key={a.client_id} title={a.client} sub={`${a.start} · ${a.service}`} onClick={() => pick(a.client_id!)} />)}
          </List>
        </>}
      </div>
    </div>
  )
}

/** Kundin im Detail: Kontakt, Angaben aus Phorest, Kundennotiz, Marc-Zusammenfassung mit Rückfragen, Termine. */
function ClientDetail({ h, fmt, onBack }: { h: ClientHistory & { id: string }; fmt: (d: string) => string; onBack: () => void }) {
  const { t } = useApp()
  const c = h.client
  const visits = h.visits.filter(v => !v.cancelled).length
  const ini = c.name.split(/\s+/).map(x => x[0] ?? '').slice(0, 2).join('').toUpperCase()
  const tel = (p: string) => { const d = p.replace(/[^\d+]/g, ''); return d.startsWith('+') ? d : /^(41|49|33|39|43)\d{8,}$/.test(d) ? '+' + d : d.startsWith('00') ? '+' + d.slice(2) : d }
  // Lesbar gliedern: +41 79 123 45 67, sonst +49 151 40055346
  const showTel = (p: string) => { const d = tel(p), ch = d.match(/^\+41(\d{2})(\d{3})(\d{2})(\d{2})$/); return ch ? `+41 ${ch[1]} ${ch[2]} ${ch[3]} ${ch[4]}` : d.replace(/^(\+\d{2})(\d{3})(\d+)$/, '$1 $2 $3') }
  const gender = c.gender === 'FEMALE' ? t('weiblich') : c.gender === 'MALE' ? t('männlich') : c.gender ? t('divers') : ''
  const yes = (b?: boolean) => b ? t('ja') : t('nein')
  const facts: [string, string][] = ([
    [t('Geschlecht'), gender],
    [t('Geburtstag'), c.birth_date ? fmt(c.birth_date) : ''],
    [t('Adresse'), c.address ?? ''],
    [t('Bevorzugt'), c.preferred],
    [t('Zuletzt da'), [c.last_visit && fmt(c.last_visit), c.last_branch].filter(Boolean).join(' · ')],
    [t('Erster Besuch'), c.first_visit ? fmt(c.first_visit) : ''],
    [t('Treuepunkte'), c.loyalty_points ? String(c.loyalty_points) : ''],
    [t('Offener Betrag'), c.balance ? `CHF ${c.balance.toFixed(2)}` : ''],
    [t('Erinnerungen'), c.consent ? [c.consent.sms_reminder && 'SMS', c.consent.email_reminder && t('E-Mail')].filter(Boolean).join(', ') || t('keine') : ''],
    [t('Werbung erlaubt'), c.consent ? `SMS ${yes(c.consent.sms_marketing)} · ${t('E-Mail')} ${yes(c.consent.email_marketing)}` : ''],
  ] as [string, string][]).filter(([, v]) => v)
  return (
    <div className="pb-10 px-5">
      <div className="mt-2 flex items-center gap-4">
        <span className="w-14 h-14 rounded-full bg-white text-sage-800 flex items-center justify-center text-[18px] font-medium shrink-0">{ini}</span>
        <div className="min-w-0 flex-1"><h1 className="text-[24px] leading-tight truncate">{c.name}</h1>
          <p className="text-[14.5px] text-mute mt-0.5">{[c.since && t('Kunde seit {d}', { d: fmt(c.since) }), t('{n} Besuche', { n: visits })].filter(Boolean).join(' · ')}</p></div>
        <button onClick={onBack} title={t('Andere Kunden suchen')} aria-label={t('Andere Kunden suchen')} className="w-10 h-10 rounded-full bg-white text-ink/70 hover:text-ink flex items-center justify-center shrink-0"><Search size={17} /></button>
      </div>
      {((c.categories?.length ?? 0) > 0 || c.membership || c.banned) && <div className="mt-3 flex flex-wrap gap-1.5">
        {c.banned && <span className="h-7 px-2.5 rounded-full bg-alert/10 text-alert text-[14px] flex items-center">{t('Gesperrt')}</span>}
        {c.membership && <span className="h-7 px-2.5 rounded-full bg-olive-700 text-white text-[14px] flex items-center">{t('Mitgliedschaft aktiv')}</span>}
        {c.categories?.map(k => <span key={k} className="h-7 px-2.5 rounded-full bg-white text-[14px] flex items-center">{k}</span>)}
      </div>}
      {c.contact_hidden && <><Label>{t('Kontakt')}</Label><List><ContactLocked /></List></>}
      {(c.phone || c.email) && <><Label>{t('Kontakt')}</Label><List>
        {c.phone && <ContactRow label={t('Mobil')} value={showTel(c.phone)} href={`tel:${tel(c.phone)}`} icon={<Phone size={15} />} action={t('Anrufen')} />}
        {c.landline && <ContactRow label={t('Festnetz')} value={showTel(c.landline)} href={`tel:${tel(c.landline)}`} icon={<Phone size={15} />} action={t('Anrufen')} />}
        {c.email && <ContactRow label={t('E-Mail')} value={c.email} href={`mailto:${c.email}`} icon={<Send size={15} />} action={t('E-Mail schreiben')} />}
      </List></>}
      {facts.length > 0 && <><Label>{t('Angaben aus Phorest')}</Label>
        <List>{facts.map(([k, v]) => <div key={k} className="px-4 py-3 flex justify-between gap-4 text-[15.5px]"><span className="text-mute shrink-0">{k}</span><span className="text-right">{v}</span></div>)}</List></>}
      {c.notes && <div className="mt-6 rounded-[16px] bg-white px-4 py-4"><p className="rubric text-brass">{t('Kundennotiz')}</p><p className="mt-2 text-[17px] leading-relaxed whitespace-pre-wrap">{c.notes}</p></div>}
      <ClientAsk h={h} />
      {(h.upcoming?.length ?? 0) > 0 && <><Label>{t('Kommende Termine')}</Label>
        <List>{h.upcoming!.map((v, i) => <div key={i} className="px-4 py-3 flex justify-between gap-3 text-[15.5px]"><span>{v.service}<span className="block text-[13px] text-mute mt-0.5">{[v.branch, v.staff].filter(Boolean).join(' · ')}</span></span><span className="text-mute shrink-0 text-right">{fmt(v.date)}<span className="block text-[13px]">{v.time}</span></span></div>)}</List></>}
      <Label>{t('Besuche der letzten {n} Monate', { n: h.months })}</Label>
      <List>{h.visits.length === 0 && <Empty>{t('Keine Besuche in diesem Zeitraum.')}</Empty>}{h.visits.map((v, i) => (
        <div key={i} className="px-4 py-3">
          <div className="flex justify-between gap-3 text-[15.5px]"><span className={v.cancelled ? 'line-through text-mute' : ''}>{v.service}</span><span className="text-mute shrink-0">{fmt(v.date)}</span></div>
          <p className="text-[13px] text-mute mt-0.5">{[v.time, v.branch, v.staff, v.cancelled && t('abgesagt')].filter(Boolean).join(' · ')}</p>
          {v.notes && <p className="text-[14.5px] mt-1.5 text-ink/80 whitespace-pre-wrap">{v.notes}</p>}
        </div>))}</List>
    </div>
  )
}

/** Zusammenfassung von Marc und direkt Fragen zur Kundin stellen (ohne eigenen Chat). */
function ClientAsk({ h }: { h: ClientHistory & { id: string } }) {
  const { t } = useApp()
  const first = h.client.name.split(' ')[0]
  const [q, setQ] = useState(''), [thread, setThread] = useState<{ q: string; a?: string; steps: Step[] }[]>([])
  const busy = thread.some(x => x.a === undefined)
  const ask = async () => {
    const question = q.trim(); if (!question || busy) return
    setQ('')
    const history = thread.flatMap(x => [{ me: true, t: x.q }, { me: false, t: x.a ?? '' }])
    setThread(l => [...l, { q: question, steps: [{ step: 'think' }] }])
    const r = await askBenniOnce(`Frage zur Kundin ${h.client.name} (client_id ${h.id}): ${question}`, history, st => setThread(l => l.map((x, i) => i === l.length - 1 ? { ...x, steps: [...x.steps, st] } : x)))
    setThread(l => l.map((x, i) => i === l.length - 1 ? { ...x, a: r.ok ? r.text : t('Ich bin gerade nicht erreichbar. Bitte versuche es gleich noch einmal.') } : x))
  }
  return (
    <div className="mt-6 rounded-[16px] bg-white px-4 py-4">
      <p className="rubric text-olive-700 flex items-center gap-2"><BMark className="w-5 h-5" />{t('Zusammenfassung von {name}', { name: ASSISTANT })}</p>
      {h.summary ? <div className="mt-2 text-[17px] leading-relaxed space-y-1">{h.summary.split('\n').filter(Boolean).map((l, i) => <p key={i}>{l}</p>)}</div>
        : <p className="mt-2 text-[15.5px] text-mute">{t('Noch zu wenig Besuche für eine Zusammenfassung.')}</p>}
      {thread.map((x, i) => <div key={i} className="mt-4 pt-4 border-t border-sage-50">
        <p className="text-[15.5px] font-medium">{x.q}</p>
        <div className="mt-1.5 text-[17px] leading-relaxed">{x.a === undefined ? <BenniWorking steps={x.steps} /> : <BenniText text={x.a} />}</div>
      </div>)}
      <div className="mt-4 flex items-center gap-2 rounded-[14px] bg-sage-50 pl-4 pr-1.5 py-1.5">
        <input value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && ask()} placeholder={t('Frag {name} zu {client} …', { name: ASSISTANT, client: first })} className="flex-1 min-w-0 bg-transparent text-[17px] outline-none placeholder:text-mute" />
        <button onClick={ask} disabled={!q.trim() || busy} aria-label={t('Senden')} className="w-8 h-8 rounded-full bg-olive-700 text-white flex items-center justify-center disabled:bg-sage-200 shrink-0"><ArrowUp size={16} strokeWidth={2.2} /></button>
      </div>
    </div>
  )
}

/* ---------- Arbeitszeiten der Woche (aus Phorest) ---------- */
function WeekShifts({ id }: { id?: string }) {
  const { t, branches } = useApp()
  const [w, setW] = useState<StaffWeek | null>(null)
  useEffect(() => { setW(null); phorest<StaffWeek>({ action: 'staff_week', employee_id: id }).then(setW) }, [id])
  const days = Array.from({ length: 7 }, (_, i) => addDays(i))
  const label = (d: string) => new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'numeric' }).format(new Date(d + 'T12:00:00Z'))
  if (!w) return <Empty>{t('Lädt aus Phorest …')}</Empty>
  if (!w.ok || !w.mapped) return <Empty>{t('Keine Arbeitszeiten aus Phorest.')}</Empty>
  return <List>{days.map(d => { const x = w.days.filter(s => s.date === d)
    return <div key={d} className="px-4 py-2.5 flex justify-between text-[15.5px]"><span className="text-ink/80">{label(d)}</span>{x.length ? <span>{x.map(s => `${s.start}–${s.end}${branches.length && x.length > 1 ? ' ' + (branches.find(b => b.id === s.branch_id)?.name ?? '') : ''}`).join(', ')}</span> : <span className="text-mute">{t('frei')}</span>}</div> })}</List>
}
/* ---------- Aushilfe-Tage (Pikett) ---------- */
// Monatskalender: Tage antippen, an denen man kurzfristig einspringen kann (heute bis drei Monate voraus)
function StandbyPicker() {
  const { standby, toggleStandby, me, t } = useApp()
  const mine = new Set(standby.filter(x => x.employee_id === me.id).map(x => x.day))
  const today = isoDay(), first = today.slice(0, 7)
  const shift = (ym: string, n: number) => { const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1)); return d.toISOString().slice(0, 7) }
  const last = shift(first, 3)
  const [month, setMonth] = useState(first)
  const [busy, setBusy] = useState<string | null>(null)
  const y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7)) - 1
  const daysIn = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), pad = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7
  const days = Array.from({ length: daysIn }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
  const fmt = (o: Intl.DateTimeFormatOptions, d: string) => new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', ...o }).format(new Date(d + 'T12:00:00Z'))
  const upcoming = [...mine].filter(d => d >= today).sort()
  const inMonth = days.filter(d => mine.has(d)).length
  const nav = 'w-9 h-9 rounded-full flex items-center justify-center text-ink/70 hover:bg-sage-50 disabled:opacity-25 disabled:hover:bg-transparent'
  return (<div>
    <div className="rounded-[16px] bg-white p-4">
      <div className="flex items-center justify-between mb-3">
        <button onClick={() => setMonth(shift(month, -1))} disabled={month <= first} aria-label={t('Vorheriger Monat')} className={nav}><ChevronLeft size={18} /></button>
        <p className="font-display text-[17px] capitalize">{fmt({ month: 'long', year: 'numeric' }, month + '-01')}</p>
        <button onClick={() => setMonth(shift(month, 1))} disabled={month >= last} aria-label={t('Nächster Monat')} className={nav}><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-[12px] text-mute mb-1">{['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(x => <span key={x}>{t(x)}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-1">{Array.from({ length: pad }, (_, i) => <span key={'p' + i} />)}{days.map(d => {
        const on = mine.has(d), past = d < today, isToday = d === today
        return <button key={d} disabled={past || busy === d} onClick={async () => { setBusy(d); await toggleStandby(d); setBusy(null) }} aria-pressed={on} aria-label={fmt({ weekday: 'long', day: 'numeric', month: 'long' }, d)}
          className={`mx-auto w-10 h-10 rounded-full text-[15.5px] tabular-nums transition ${on ? 'bg-olive-700 text-white' : past ? 'text-ink/25' : 'hover:bg-sage-50'} ${isToday && !on ? 'shadow-[inset_0_0_0_1.5px_#495940] font-medium' : ''} ${busy === d ? 'opacity-50' : ''}`}>{Number(d.slice(8))}</button>
      })}</div>
      <p className="mt-3 pt-3 border-t border-sage-50 text-[14px] text-mute">{inMonth ? t('{n} Tage in diesem Monat eingetragen', { n: inMonth }) : t('In diesem Monat noch keine Tage eingetragen')}</p>
    </div>
    {upcoming.length > 0 && <p className="mt-2.5 px-1 text-[14.5px] text-ink/80">{t('Nächste:')} {upcoming.slice(0, 4).map(d => fmt({ weekday: 'short', day: 'numeric', month: 'numeric' }, d)).join(' · ')}</p>}
    <p className="mt-2 px-1 text-[13px] text-mute leading-relaxed">{t('Tipp die Tage an, an denen du kurzfristig einspringen kannst. Filialleitung und Büro sehen das unter Aushilfe, wenn jemand ausfällt.')}</p>
  </div>)
}

function Profile({ s, open }: { s: Staff; open: (x: Sub) => void }) {
  const { t, me, privateChats } = useApp()
  const [busy, setBusy] = useState(false)
  const write = async () => { setBusy(true); const { data, error } = await supabase!.rpc('start_chat', { p_people: [s.id], p_title: null }); setBusy(false); if (error || !data) toast(t('Das hat nicht geklappt'), 'error'); else open({ k: 'chat', id: data as string }) }
  return (
    <div className="px-4 pb-10">
      <ProfileHead s={s} photo={s.photo} />
      {s.id !== me.id && privateChats && <button disabled={busy} onClick={write} className="mt-3 w-full h-12 rounded-[16px] bg-olive-800 text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60"><MessageCircle size={18} />{t('Nachricht schreiben')}</button>}
      <div className="px-1"><Label>{t('Persönliches')}</Label>{s.about ? <Card className="p-4"><p className="text-[17px] leading-relaxed whitespace-pre-wrap">{s.about}</p></Card> : <p className="text-[15.5px] text-mute">{t('Noch nichts eingetragen.')}</p>}
        <Label>{t('Skills')}</Label>{s.skills.length ? <div className="flex flex-wrap gap-2">{s.skills.map(k => <span key={k} className="px-3 h-8 rounded-full bg-white text-[14.5px] flex items-center">{k}</span>)}</div> : <p className="text-[15.5px] text-mute">{t('Noch keine Skills eingetragen.')}</p>}
        <Label>{t('Arbeitszeiten diese Woche')}</Label><WeekShifts id={s.id} />
        <Label>{t('Kontakt')}</Label>
        <List>
          {s.phone && <ContactRow label={t('Telefon')} value={s.phone} href={`tel:${s.phone.replace(/\s/g, '')}`} icon={<Phone size={15} />} action={t('Anrufen')} />}
          <ContactRow label={t('E-Mail')} value={s.email} href={`mailto:${s.email}`} icon={<Send size={15} />} action={t('E-Mail schreiben')} />
        </List></div>
    </div>
  )
}
// Geburtstag (Renée 02.12.): nur Tag und Monat. Am Morgen erscheint dann eine Geburtstags-News mit Profilfoto, unter der
// das Team gratulieren kann. Freiwillig: ohne Eintrag gibt es keine News.
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
function BirthdayField() {
  const { me, staff, reload, t } = useApp()
  const saved = staff.find(x => x.id === me.id)?.birthday ?? null
  const [m, setM] = useState(saved ? Number(saved.slice(5, 7)) : 0), [d, setD] = useState(saved ? Number(saved.slice(8, 10)) : 0), [busy, setBusy] = useState(false)
  useEffect(() => { setM(saved ? Number(saved.slice(5, 7)) : 0); setD(saved ? Number(saved.slice(8, 10)) : 0) }, [saved])
  const days = m ? new Date(2000, m, 0).getDate() : 31
  const dirty = (saved ? `${Number(saved.slice(5, 7))}-${Number(saved.slice(8, 10))}` : '0-0') !== `${m}-${d}`
  const save = async (clear = false) => {
    setBusy(true)
    const { error } = await supabase!.rpc('update_my_birthday', clear ? { p_month: null, p_day: null } : { p_month: m, p_day: Math.min(d, days) })
    setBusy(false)
    if (error) toast(t('Das hat nicht geklappt'), 'error'); else { toast(t('Gespeichert')); reload() }
  }
  return <>
    <Label>{t('Geburtstag')}</Label>
    <Card className="p-4">
      <div className="flex gap-2">
        <select value={d} onChange={e => setD(Number(e.target.value))} aria-label={t('Tag')} className="h-11 flex-1 min-w-0 rounded-[10px] bg-sage-50 px-2 text-[16px]"><option value={0}>{t('Tag')}</option>{Array.from({ length: days }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}.</option>)}</select>
        <select value={m} onChange={e => setM(Number(e.target.value))} aria-label={t('Monat')} className="h-11 flex-[2] min-w-0 rounded-[10px] bg-sage-50 px-2 text-[16px]"><option value={0}>{t('Monat')}</option>{MONTHS.map((x, i) => <option key={x} value={i + 1}>{t(x)}</option>)}</select>
      </div>
      {(dirty || saved) && <div className="mt-3 flex justify-end gap-2">
        {saved && !dirty && <button disabled={busy} onClick={() => void save(true)} className="h-10 px-3 text-[15px] text-mute">{t('Entfernen')}</button>}
        {dirty && m > 0 && d > 0 && <button disabled={busy} onClick={() => void save()} className="h-10 px-4 rounded-[12px] bg-olive-700 text-white text-[15.5px] font-medium disabled:opacity-60">{t('Speichern')}</button>}
      </div>}
    </Card>
    <p className="mt-2 text-[13px] text-mute">{t('Ohne Jahr. An deinem Geburtstag erscheint eine News mit deinem Profilfoto, unter der das Team gratulieren kann.')}</p>
  </>
}
function MyProfile() {
  const { me, staff, skills, photo, setPhotoFile, lang, setLang, t, reload } = useApp()
  const { signOut } = useAuth()
  const file = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const saved = staff.find(x => x.id === me.id)?.about ?? ''
  const [about, setAbout] = useState(saved), [savingAbout, setSavingAbout] = useState(false)
  useEffect(() => { setAbout(saved) }, [saved])
  const saveAbout = async () => { setSavingAbout(true); const { error } = await supabase!.rpc('update_my_about', { p_about: about }); setSavingAbout(false); if (error) toast(t('Das hat nicht geklappt'), 'error'); else { toast(t('Gespeichert')); reload() } }
  return (
    <div className="px-4 pb-10">
      <ProfileHead s={me} photo={photo} onPhoto={() => file.current?.click()} busy={busy} />
      <input ref={file} type="file" accept="image/*" className="hidden" onChange={async e => { const f = e.target.files?.[0]; if (f) { setBusy(true); await setPhotoFile(f); setBusy(false) } }} />
      <div className="px-1">
      <Label>{t('Persönliches')}</Label>
      <Card className="p-4">
        <textarea value={about} onChange={e => setAbout(e.target.value)} rows={4} maxLength={600} placeholder={t('Was dürfen Kolleginnen über dich wissen? Zum Beispiel Hobbys, Lieblingsbehandlung, Sprachen.')} className="w-full resize-none outline-none bg-transparent text-[17px] leading-relaxed placeholder:text-mute" />
        {about.trim() !== (saved ?? '').trim() && <div className="mt-2 flex justify-end"><button disabled={savingAbout} onClick={saveAbout} className="h-10 px-4 rounded-[12px] bg-olive-700 text-white text-[15.5px] font-medium disabled:opacity-60">{t('Speichern')}</button></div>}
      </Card>
      <p className="mt-2 text-[13px] text-mute">{t('Sichtbar für alle im Team auf deinem Profil.')}</p>
      <BirthdayField />
      <Label>{t('Meine Skills')}</Label>
      {skills.length ? <div className="flex flex-wrap gap-2">{skills.map(k => <span key={k} className="px-3 h-8 rounded-full bg-white text-[14.5px] flex items-center">{k}</span>)}</div>
        : <p className="text-[15.5px] text-mute">{t('Noch keine Skills hinterlegt.')}</p>}
      <p className="mt-3 text-[13px] text-mute">{t('Skills pflegt deine Filialleitung oder das Büro. Kolleginnen finden dich darüber, zum Beispiel wenn jemand Aushilfe sucht.')}</p>
      <Label>{t('Arbeitszeiten · nächste 7 Tage')}</Label>
      <WeekShifts />
      <Label>{t('Aushilfe-Tage')}</Label>
      <StandbyPicker />
      <Label>{t('Mitteilungen')}</Label>
      <PushToggle />
      <Label>{t('Sprache')}</Label>
      <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-white">{([['DE', 'Deutsch'], ['EN', 'English'], ['FR', 'Français']] as [Lang, string][]).map(([k, l]) => <button key={k} onClick={() => setLang(k)} className={`h-10 rounded-xl text-[15.5px] ${lang === k ? 'bg-olive-700 text-white' : ''}`}>{l}</button>)}</div>
      <button onClick={signOut} className="mt-8 w-full h-12 rounded-[14px] bg-white text-[17px] text-ink/80 hover:text-alert flex items-center justify-center gap-2"><LogOut size={17} />{t('Abmelden')}</button>
      </div>
    </div>
  )
}
/** Grosses Profilfoto mit Name und Rolle darüber (Inhaberin 21.10., Punkt 23) */
function ProfileHead({ s, photo, onPhoto, busy }: { s: Staff; photo: string | null; onPhoto?: () => void; busy?: boolean }) {
  const { t } = useApp()
  const initials = (s.first[0] ?? '') + (s.last[0] ?? '')
  return (
    <div className={`mt-2 relative ${photo ? 'h-[320px]' : 'h-[210px]'} rounded-[26px] overflow-hidden bg-studio-50 ${busy ? 'opacity-60' : ''}`}>
      {photo ? <img src={photo} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <span className="absolute inset-x-0 top-0 bottom-16 flex items-center justify-center font-display text-[64px] text-studio/50">{initials}</span>}
      <span className="absolute inset-0 bg-gradient-to-b from-ink/0 via-ink/5 to-ink/70" />
      <div className="absolute left-5 right-5 bottom-4 text-white"><h1 className="text-[28px] leading-tight">{s.first} {s.last}</h1><p className="text-[16px] text-white/85">{s.role} · {t('Studio {name}', { name: s.branch })}</p></div>
      {onPhoto && <button onClick={onPhoto} aria-label={t('Foto ändern')} className="absolute top-3 right-3 h-10 px-3.5 rounded-full bg-white/90 text-ink text-[15px] font-medium flex items-center gap-1.5"><Camera size={16} />{photo ? t('Foto ändern') : t('Foto hinzufügen')}</button>}
    </div>
  )
}

function Tickets({ open, learning }: { open: (s: Sub) => void; learning?: boolean }) {
  const { tickets, addTicket, toggleVote, me, t, branches } = useApp()
  // Dritter Knopf „Learning“: Kolleginnen teilen Videos und Tipps, sichtbar für alle Studios (Inhaberin 20.10., Punkt 18)
  const [kind, setKind] = useState<Ticket['kind']>(learning ? 'Learning' : 'Meldung'), [text, setText] = useState(''), [ok, setOk] = useState(''), [photo, setPhoto] = useState<File | null>(null), [busy, setBusy] = useState(false)
  // Wer woanders aushilft, meldet für das Studio, in dem sie gerade ist
  const studios = branches.filter(b => !b.is_office)
  const [branchId, setBranchId] = useState(studios.some(b => b.id === me.branch_id) ? me.branch_id : studios[0]?.id ?? me.branch_id)
  const [pickB, setPickB] = useState(false)
  const [view, setView] = useState<'offen' | 'erledigt'>('offen')
  const file = useRef<HTMLInputElement>(null)
  const submit = async () => {
    if (!text.trim() || busy) return
    setBusy(true); const good = await addTicket({ kind, title: text.trim(), photo: photo ?? undefined, ...(kind === 'Learning' || kind === 'Anliegen' ? { branchId: me.branch_id } : branchId === '*' ? { allStudios: true } : { branchId }) }); setBusy(false)
    if (good) { setText(''); setPhoto(null); setOk(kind === 'Anliegen' ? t('Vertraulich gesendet. Nur du und das Büro sehen dein Anliegen.') : kind === 'Learning' ? t('Geteilt. Alle Studios sehen es jetzt unter Learning.') : t('Gesendet. Du siehst hier, was daraus wird.')) } else setOk(t('Das hat nicht geklappt. Bitte versuche es noch einmal.'))
    setTimeout(() => setOk(''), 3000)
  }
  // Die Datenbank liefert nur, was diese Person sehen darf: eigene Meldungen, Ideen des Teams, als Leitung das Studio
  // Verlauf zeigt genau die gewählte Art: unter „Idee“ nur Ideen, unter „Meldung“ nur Meldungen (Matteo 28.10.)
  const list = tickets.filter(x => x.kind === kind && (view === 'offen' ? x.status !== 'Erledigt' : x.status === 'Erledigt'))
    .sort((a, b) => b.votes - a.votes)
  const learnings = tickets.filter(x => x.kind === 'Learning')
  const isVideo = photo?.type.startsWith('video')
  return (
    <div className="pb-10"><Title>{kind === 'Learning' ? t('Learning') : t('Melden & Ideen')}</Title>
      <div className="px-5">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-[12px] bg-white">
          {(['Meldung', 'Idee', 'Learning', 'Anliegen'] as const).map(k => <button key={k} onClick={() => setKind(k)} className={`h-10 rounded-[10px] text-[15.5px] flex items-center justify-center gap-1.5 transition ${kind === k ? 'bg-olive-700 text-white' : ''}`}>{k === 'Meldung' ? <AlertTriangle size={15} /> : k === 'Idee' ? <Lightbulb size={15} /> : k === 'Anliegen' ? <Lock size={15} /> : <GraduationCap size={15} />}{t(k === 'Anliegen' ? 'Persönlich' : k)}</button>)}
        </div>
        {kind === 'Anliegen' && <p className="mt-3 text-[13px] text-mute flex items-start gap-2"><Lock size={15} className="shrink-0 mt-0.5" />{t('Nur du und das Büro sehen dieses Anliegen, Kommentare und Anhänge. Keine Weiterleitung an Facility.')}</p>}
        <Card className="mt-3 p-4">
          <textarea value={text} onChange={e => setText(e.target.value)} rows={3} placeholder={kind === 'Anliegen' ? t('Was möchtest du vertraulich mit dem Büro besprechen?') : kind === 'Meldung' ? t('Was ist kaputt oder fehlt?') : kind === 'Learning' ? t('Was möchtest du dem Team zeigen? Zum Beispiel, wie du Brauen formst.') : t('Was könnten wir besser machen?')} className="w-full resize-none outline-none text-[17px] placeholder:text-mute bg-transparent" />
          <div className="ticket-tools mt-2 flex items-center justify-between gap-2 text-[14.5px] text-mute">
            <span className="ticket-attachments flex items-center gap-3 min-w-0 whitespace-nowrap"><button onClick={() => file.current?.click()} className={`flex items-center gap-1 ${photo ? 'text-olive-700' : ''}`}>{isVideo ? <Video size={15} /> : <Camera size={15} />}{photo ? (isVideo ? t('Video dabei') : t('Foto dabei')) : t('Foto oder Video')}</button>{kind !== 'Learning' && kind !== 'Anliegen' && <span className="ticket-studio-picker relative"><button onClick={() => setPickB(!pickB)} className="flex items-center gap-1 hover:text-ink"><MapPin size={15} />{branchId === '*' ? t('Alle Studios') : branches.find(b => b.id === branchId)?.name ?? me.branch}<ChevronRight size={13} className={`transition ${pickB ? 'rotate-90' : ''}`} /></button>
              {pickB && <span className="ticket-studio-menu absolute z-20 left-0 bottom-7 w-48 rounded-[12px] bg-white shadow-[0_12px_32px_-12px_rgba(29,34,28,.45)] p-1 flex flex-col">{[{ id: '*', name: t('Alle Studios') }, ...studios].map(b => <button key={b.id} onClick={() => { setBranchId(b.id); setPickB(false) }} className={`h-9 px-3 rounded-[8px] text-left text-[15.5px] flex items-center justify-between ${b.id === branchId ? 'bg-sage-50 text-ink' : 'text-ink/80 hover:bg-sage-50'}`}>{b.name}{b.id === branchId && <Check size={14} />}</button>)}</span>}
            </span>}</span>
            <button disabled={busy || !text.trim()} onClick={submit} className="h-9 px-4 rounded-[10px] bg-olive-700 text-white flex items-center gap-1.5 shrink-0 disabled:opacity-60"><Send size={13} />{kind === 'Learning' ? t('Teilen') : t('Senden')}</button>
          </div>
          <input ref={file} type="file" accept="image/*,video/*" className="hidden" onChange={e => setPhoto(e.target.files?.[0] ?? null)} />
        </Card>
        {ok && <p className="mt-2 text-[13px] text-mute">{ok}</p>}
        {kind === 'Learning' ? <>
          <Label action={<span className="text-[13px] text-mute">{t('{n} geteilt', { n: learnings.length })}</span>}>{t('Aus den Studios')}</Label>
          {learnings.length === 0 && <Card><Empty>{t('Noch nichts geteilt. Zeig dem Team, wie du etwas machst, mit Video oder Foto.')}</Empty></Card>}
          <div className="space-y-3">{learnings.map(x => (
            <div key={x.id} className="rounded-[20px] bg-white overflow-hidden">
              {x.photo && (x.mediaKind === 'video' ? <video src={x.photo} controls playsInline preload="metadata" className="w-full max-h-[320px] bg-olive-800 object-cover" /> : <img src={x.photo} alt="" className="w-full max-h-[320px] object-cover" />)}
              <div className="p-4">
                <p className="text-[14px] text-mute">{x.who} · {x.branch} · {x.when}</p>
                <p className="mt-1 text-[17px] leading-snug">{x.title}</p>
                <div className="mt-3 flex items-center gap-2">
                  <button onClick={() => toggleVote(x.id)} aria-pressed={x.voted} className={`h-9 px-3 rounded-full text-[14.5px] flex items-center gap-1.5 ${x.voted ? 'bg-olive-700 text-white' : 'bg-sage-50 text-ink/80'}`}><ArrowBigUp size={15} />{t('Hilfreich')} · {x.votes}</button>
                  <button onClick={() => open({ k: 'ticket', id: x.id })} className="h-9 px-3 rounded-full bg-sage-50 text-[14.5px] text-ink/80">{x.comments.length ? (x.comments.length === 1 ? t('1 Kommentar') : t('{n} Kommentare', { n: x.comments.length })) : t('Kommentieren')}</button>
                </div>
              </div>
            </div>))}</div>
        </> : <>
        <div className="mt-8 mb-2.5 px-1 flex flex-wrap gap-3 items-center justify-between"><div><h2 className="rubric text-ink/70">{t('Verlauf')}</h2>{kind !== 'Anliegen' && <p className="text-[13px] text-mute mt-1">{kind === 'Idee' ? t('Schon vorgeschlagen? Dann einfach upvoten.') : t('Schon gemeldet? Dann einfach upvoten.')}</p>}</div>
          <div className="flex shrink-0 gap-1 p-0.5 rounded-[8px] bg-white">{(['offen', 'erledigt'] as const).map(k => <button key={k} onClick={() => setView(k)} className={`h-11 whitespace-nowrap px-3 rounded-[6px] text-[13px] transition ${view === k ? 'bg-olive-700 text-white' : 'text-ink/60'}`}>{t(k === 'offen' ? 'Offen' : 'Erledigt')}</button>)}</div></div>
        <List>{list.length === 0 && <Empty>{view === 'offen' ? t('Nichts offen.') : t('Noch nichts erledigt.')}</Empty>}{list.map(x => (
          <div key={x.id} className="px-4 py-3 flex gap-3 items-start">
            <button onClick={() => open({ k: 'ticket', id: x.id })} className="flex-1 min-w-0 text-left">
              <p className="text-[13px] text-mute truncate"><span className="text-olive-700">{t(x.kind)}</span> · {x.branch} · {x.when}{!x.mine && ` · ${x.who}`}</p>
              <p className="text-[17px] mt-1">{x.title}</p>
              <p className="text-[13px] mt-1 flex items-center gap-2"><Status s={x.status} />{x.assignee && <span className="text-mute">· {x.assignee}</span>}{x.comments.length > 0 && <span className="text-mute">· {(x.comments.length === 1 ? t('1 Kommentar') : t('{n} Kommentare', { n: x.comments.length }))}</span>}</p>
            </button>
            {x.kind !== 'Anliegen' && <button onClick={() => toggleVote(x.id)} aria-pressed={x.voted} title={t('Upvote')} className={`shrink-0 w-11 py-1.5 rounded-[10px] flex flex-col items-center text-[13px] transition ${x.voted ? 'bg-olive-700 text-white' : 'bg-sage-50 text-ink/70 hover:bg-sage-100'}`}><ArrowBigUp size={16} strokeWidth={1.8} />{x.votes}</button>}
          </div>
        ))}</List>
        </>}
      </div>
    </div>
  )
}
// Zuweisen und Stand ändern in der App (Renée 02.12.: «die Ideenzuteilung sollte fürs Büro auch über die App gehen»).
// Büro alles, Filialleitung im eigenen Studio (ohne Anliegen), die zuständige Person nur den Stand. Rechte prüft die Datenbank.
const STATI: Ticket['status'][] = ['Neu', 'Zugewiesen', 'In Arbeit', 'Erledigt']
function TicketManage({ x }: { x: Ticket }) {
  const { me, staff, assign, setStatus, t } = useApp()
  const [pick, setPick] = useState(false), [q, setQ] = useState(''), [busy, setBusy] = useState(false)
  const mine = [me.branch_id, ...(me.extra ?? [])]
  const lead = me.app_role === 'buero' || (me.app_role === 'filialleitung' && x.kind !== 'Anliegen' && (mine.includes(x.branchId) || x.allStudios))
  const own = x.assigneeId === me.id
  if (!lead && !own) return null
  const people = staff.filter(p => p.active && (x.kind === 'Anliegen' ? p.app_role === 'buero' : true))
    .sort((a, b) => Number(b.app_role !== 'mitarbeiterin') - Number(a.app_role !== 'mitarbeiterin') || a.first.localeCompare(b.first))
  const names = [...(x.kind === 'Anliegen' ? [] : ['Facility']), ...people.map(p => `${p.first} ${p.last}`)].filter(n => !q.trim() || fuzzyIncludes(n, q))
  const run = async (f: () => Promise<void>) => { setBusy(true); try { await f(); toast(t('Gespeichert')) } catch { toast(t('Das hat nicht geklappt'), 'error') } finally { setBusy(false) } }
  return <div className="mt-5 rounded-[16px] bg-white p-4">
    {lead && <>
      <p className="text-[13px] font-semibold uppercase tracking-[.05em] text-mute">{t('Zuständig')}</p>
      <button disabled={busy} onClick={() => setPick(!pick)} className="mt-1.5 w-full h-11 px-3 rounded-[10px] bg-sage-50 text-left text-[16px] flex items-center justify-between gap-2">
        <span className={x.assignee ? '' : 'text-mute'}>{x.assignee ?? t('Noch niemand')}</span><ChevronDown size={17} className="text-mute shrink-0" /></button>
      {pick && <div className="mt-2">
        <SearchBox value={q} onChange={setQ} placeholder={t('Name suchen')} />
        <div className="mt-2 max-h-64 overflow-y-auto rounded-[10px] border border-line divide-y divide-line">
          {x.assignee && <button onClick={() => { setPick(false); void run(() => assign(x.id, '')) }} className="w-full text-left px-3 py-2.5 text-[15.5px] text-mute">{t('Zuweisung entfernen')}</button>}
          {names.map(n => <button key={n} onClick={() => { setPick(false); setQ(''); void run(() => assign(x.id, n)) }} className={`w-full text-left px-3 py-2.5 text-[15.5px] flex items-center justify-between ${n === x.assignee ? 'text-olive-800 font-medium' : ''}`}>{n}{n === x.assignee && <Check size={16} />}</button>)}
        </div>
      </div>}
    </>}
    <p className={`${lead ? 'mt-4' : ''} text-[13px] font-semibold uppercase tracking-[.05em] text-mute`}>{t('Stand')}</p>
    <div className="mt-1.5 flex flex-wrap gap-2">{STATI.filter(st => lead || st === 'In Arbeit' || st === 'Erledigt' || st === x.status).map(st =>
      <button key={st} disabled={busy || st === x.status} onClick={() => void run(() => setStatus(x.id, st))} className={`h-10 px-3.5 rounded-full text-[15px] ${st === x.status ? 'bg-olive-700 text-white' : 'bg-sage-50 text-ink'}`}>{t(st)}</button>)}</div>
  </div>
}
function TicketDetail({ id }: { id: string }) {
  const { tickets, toggleVote, t } = useApp()
  const x = tickets.find(y => y.id === id)
  if (!x) return <Empty>{t('Nicht mehr vorhanden.')}</Empty>
  return (
    <div className="px-5 pb-10">
      <p className="rubric text-olive-700 mt-2">{t(x.kind)} · {x.branch}</p>
      <h1 className="text-[24px] leading-tight mt-2">{x.title}</h1>
      {x.body && <p className="mt-2 text-[17px] whitespace-pre-wrap">{x.body}</p>}
      <p className="mt-2 text-[14.5px] text-mute flex items-center gap-2"><Status s={x.status} />{x.assignee && <span>· {x.assignee}</span>}<span>· {x.who}, {x.when}</span></p>
      {x.photo && <div className="mt-4"><Media tk={x} /></div>}
      <TicketManage x={x} />
      {x.kind !== 'Anliegen' && <button onClick={() => toggleVote(x.id)} className={`mt-4 h-10 px-4 rounded-[10px] text-[15.5px] flex items-center gap-2 transition ${x.voted ? 'bg-olive-700 text-white' : 'bg-white'}`}><ArrowBigUp size={17} strokeWidth={1.8} />{x.voted ? t('Upvoted') : t('Upvote')} · {x.votes}</button>}
      {x.kind === 'Anliegen' && <p className="mt-4 text-[13px] text-mute">{t('Nur du und das Büro sehen dieses Anliegen, Kommentare und Anhänge. Keine Weiterleitung an Facility.')}</p>}
      <Label>{t('Verlauf')}</Label>
      <div className="rounded-[16px] bg-white px-4 py-2"><Comments tk={x} compact /></div>
    </div>
  )
}
export const Status = ({ s }: { s: string }) => {
  const c = s === 'Erledigt' ? 'bg-ok' : s === 'Neu' ? 'bg-sage-400' : 'bg-brass'
  return <span className="inline-flex items-center gap-1.5 text-ink/80"><span className={`w-[7px] h-[7px] rounded-full ${c}`} />{tr(s)}</span>
}

function Events({ focus }: { focus?: string }) {
  const { t } = useApp()
  return <div className="pb-10"><Title sub={t('Deine Termine und Schulungen')}>{t('Mein Kalender')}</Title><div className="px-5"><EventCalendar focus={focus} /></div></div>
}


/* ---------- Zeit & Ferien (Timebutler) und Postfach: Link statt Einbettung ----------
   Timebutler, Cyon-Webmail und Phorest verbieten Einbettung (X-Frame-Options/frame-ancestors),
   deshalb direkter Zugang zur App bzw. zum Browser mit eigener Anmeldung (BLTH-22, Stand 10/2026). */
const TOOL_LINKS = {
  timebutlerWeb: 'https://app.timebutler.com/login/',
  timebutlerIOS: 'https://apps.apple.com/ch/app/timebutler/id6763064084',
  timebutlerAndroid: 'https://play.google.com/store/apps/details?id=com.timebutler.mobile',
  webmail: 'https://webmail.cyon.ch',
}
function Connections() {
  const { me, myPhorest, branches, t } = useApp()
  const rows = [
    { k: 'phorest', name: 'Phorest', logo: 'P', color: '#495940', on: myPhorest.length > 0, what: myPhorest.length ? t('Automatisch · {list}', { list: myPhorest.map(m => branches.find(b => b.id === m.branch_id)?.name).join(', ') }) : t('Keine Phorest-Spalte zu {email} gefunden', { email: me.email }) },
    { k: 'timebutler', name: 'Timebutler', logo: 'T', color: '#495940', on: false, link: true, what: t('Ferien, Anträge, Stempeluhr · eigene Anmeldung') },
    { k: 'mail', name: t('Postfach'), logo: '@', color: '#495940', on: false, link: true, what: `${me.email} · ${t('Webmail, eigene Anmeldung')}` },
  ]
  return (
    <div className="pb-10"><Title>{t('Verbindungen')}</Title>
      <div className="px-5">
        <p className="text-[15.5px] text-mute -mt-2 mb-4">{t('Deine Konten in anderen Tools.')}</p>
        <List>{rows.map(c => (
          <div key={c.k} className="flex items-center gap-3 px-4 py-3.5">
            <span className="w-10 h-10 rounded-xl text-white flex items-center justify-center font-medium" style={{ background: c.color }}>{c.logo}</span>
            <span className="flex-1 min-w-0"><span className="block text-[17px] font-medium">{c.name}</span><span className="block text-[13px] text-mute truncate">{c.what}</span></span>
            {c.on ? <span className="flex items-center gap-1 text-[14.5px] text-sage-800"><Check size={15} />{t('Aktiv')}</span> : 'link' in c ? <a href={c.k === 'mail' ? TOOL_LINKS.webmail : TOOL_LINKS.timebutlerWeb} target="_blank" rel="noreferrer" className="text-[14.5px] text-sage-800 flex items-center gap-1">{t('Öffnen')}<ExternalLink size={13} /></a> : <span className="text-[14.5px] text-mute flex items-center gap-1"><Lock size={13} />{c.k === 'phorest' ? t('offen') : t('bald')}</span>}
          </div>
        ))}</List>
        <p className="mt-3 text-[13px] text-mute">{t('Phorest braucht keine eigene Anmeldung. TeamHub erkennt dich über deine Firmen-Mail und zeigt dir deine eigenen Termine.')}</p>
      </div>
    </div>
  )
}

/* ---------- Startklar: Homescreen + Mitteilungen (BLTH-27) ---------- */
function usePush() {
  const { me } = useApp()
  const [st, setSt] = useState<PushState | null>(null)
  const pending = useRef(0)
  const refresh = () => { const request = ++pending.current; return pushState().then(state => { if (request === pending.current) setSt(state) }) }
  useEffect(() => {
    void refresh()
    const visible = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('th-push-state', visible)
    navigator.serviceWorker?.addEventListener('controllerchange', visible)
    return () => { pending.current++; document.removeEventListener('visibilitychange', visible); window.removeEventListener('th-push-state', visible); navigator.serviceWorker?.removeEventListener('controllerchange', visible) }
  }, [me.id])
  return [st, refresh] as const
}
function ReadyCard({ open }: { open: (s: Sub) => void }) {
  const { me, t } = useApp()
  const [st] = usePush()
  // Nur bis die App einmal auf einem Handy installiert ist (Renée 26.10.: „sollte weg sein, sobald man das gemacht hat“).
  // Mitteilungen lassen sich danach im Menü unter „App & Mitteilungen“ einschalten. „Später“ hält 14 Tage.
  const key = `th-ready-later-${me.id}`
  const [hide, setHide] = useState(() => { try { return Number(localStorage.getItem(key) ?? 0) > Date.now() } catch { return false } })
  if (hide || st === null || matchMedia(DESKTOP_MEDIA).matches || isStandalone() || me.appInstalled) return null
  return <div className="mt-3 rounded-[16px] bg-white px-4 py-3.5 flex gap-3 items-center">
    <Smartphone size={20} className="text-olive-700 shrink-0" />
    <button onClick={() => open({ k: 'install' })} className="flex-1 text-left"><span className="block text-[17px] text-olive-700 font-medium">{t('TeamHub als App einrichten')}</span><span className="block text-[13px] text-mute mt-0.5">{t('Mit eigenem Symbol und Mitteilungen auf deinem Handy')}</span></button>
    <button onClick={() => { setHide(true); try { localStorage.setItem(key, String(Date.now() + 14 * 864e5)) } catch { /* private mode */ } }} className="text-[14.5px] text-mute">{t('Später')}</button>
  </div>
}
/** Auf «Heute», solange Mitteilungen auf diesem Gerät möglich, aber noch aus sind: ein Tipp schaltet sie ein.
 *  Ohne das erreichen News und Antworten auf Meldungen die Person nur, wenn sie die App öffnet. «Später» hält sieben Tage. */
function PushNudge() {
  const { me, t } = useApp()
  const [st, refresh] = usePush()
  const key = `th-push-later-${me.id}`
  const [hide, setHide] = useState(() => { try { return Number(localStorage.getItem(key) ?? 0) > Date.now() } catch { return false } })
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState('')
  if (hide || st !== 'off' || matchMedia(DESKTOP_MEDIA).matches) return null
  const enable = async () => {
    setBusy(true); setMsg('')
    try { const next = await enablePush(me.id); await refresh(); if (next === 'on') toast(t('Mitteilungen eingeschaltet')); else if (next === 'denied') setMsg(t('Du hast Mitteilungen abgelehnt.')) }
    catch { setMsg(t('Mitteilungen konnten nicht eingerichtet werden. Lade die App neu und versuche es noch einmal.')); await refresh() }
    finally { setBusy(false) }
  }
  return <div className="mt-3 rounded-[16px] bg-white px-4 py-3.5">
    <div className="flex gap-3 items-center">
      <Bell size={20} className="text-olive-700 shrink-0" />
      <p className="flex-1 min-w-0"><span className="block text-[17px] font-medium">{t('Mitteilungen einschalten')}</span><span className="block text-[13.5px] text-mute mt-0.5">{t('Damit dich News und Antworten auf deine Meldungen sofort erreichen')}</span></p>
    </div>
    <div className="mt-3 flex gap-2">
      <button disabled={busy} onClick={enable} className="flex-1 h-11 rounded-[12px] bg-olive-700 text-white text-[15.5px] font-medium disabled:opacity-60">{busy ? t('Wird eingerichtet …') : t('Einschalten')}</button>
      <button onClick={() => { setHide(true); try { localStorage.setItem(key, String(Date.now() + 7 * 864e5)) } catch { /* private mode */ } }} className="h-11 px-4 rounded-[12px] text-[15.5px] text-mute">{t('Später')}</button>
    </div>
    {msg && <p role="status" className="mt-2 text-[14px] text-mute">{msg}</p>}
  </div>
}
function PushToggle() {
  const { me, staff, reload, t } = useApp()
  const [st, refresh] = usePush()
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [pick, setPick] = useState(false), [until, setUntil] = useState(addDays(7))
  // Pause (Renée 02.12.: «wenn jemand in die Ferien geht»): Abo bleibt, der Server schickt bis zum Datum nichts
  const pausedUntil = staff.find(x => x.id === me.id)?.pushPausedUntil ?? null
  const paused = !!pausedUntil && new Date(pausedUntil) > new Date()
  const info: Record<PushState, string> = {
    on: t('Eingeschaltet auf diesem Gerät. Neue Chatnachrichten, News, Aufgaben und Schulungen können dich jetzt erreichen.'),
    off: t('Erlaube Mitteilungen, damit neue Nachrichten auch bei geschlossener App auf deinem Handy erscheinen.'),
    denied: t('Mitteilungen sind blockiert. Öffne auf dem iPhone Einstellungen → Mitteilungen → TeamHub und erlaube sie dort.'),
    unsupported: isIOS() ? t('Für Mitteilungen brauchst du iOS 16.4 oder neuer und TeamHub auf dem Home-Bildschirm.') : t('Dieser Browser unterstützt keine Push-Mitteilungen. Nutze einen aktuellen Browser auf deinem Handy.'),
    'needs-install': t('Öffne TeamHub zuerst über das Symbol auf deinem Home-Bildschirm. Dort kannst du Mitteilungen erlauben.'),
    error: t('Der Mitteilungsstatus konnte nicht geprüft werden. Prüfe die Verbindung und versuche es erneut.'),
  }
  const enable = async () => {
    setBusy(true); setMsg('')
    try { const next = await enablePush(me.id); await refresh(); if (next === 'on') toast(t('Mitteilungen eingeschaltet')); else if (next === 'denied') setMsg(t('Du hast Mitteilungen abgelehnt.')) }
    catch { setMsg(t('Mitteilungen konnten nicht eingerichtet werden. Lade die App neu und versuche es noch einmal.')); await refresh() }
    finally { setBusy(false) }
  }
  const disable = async () => {
    setBusy(true); setMsg('')
    try { await disablePush(); toast(t('Mitteilungen ausgeschaltet')) } catch { setMsg(t('Die Abmeldung konnte nicht vollständig bestätigt werden. Bitte erneut prüfen.')) } finally { await refresh(); setBusy(false) }
  }
  const setPause = async (day: string | null) => {
    if (!supabase) return
    setBusy(true); setMsg('')
    // Bis zum Ende des gewählten Tages (Zürich), höchstens 120 Tage (prüft die Datenbank)
    const { error } = await supabase.rpc('update_my_push_pause', { p_until: day ? new Date(`${day}T23:59:00`).toISOString() : null })
    setBusy(false); setPick(false)
    if (error) { setMsg(t('Das hat nicht geklappt. Bitte erneut versuchen.')); return }
    toast(day ? t('Mitteilungen pausiert bis {date}', { date: new Date(`${day}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }) }) : t('Mitteilungen wieder aktiv'))
    void reload()
  }
  const on = st === 'on'
  return <Card className="p-4">
    {(on || st === 'off') && <button role="switch" aria-checked={on} disabled={busy} onClick={() => void (on ? disable() : enable())} className="w-full flex items-center justify-between gap-3 text-left">
      <span><span className="block text-[16.5px] font-medium">{t('Mitteilungen auf diesem Gerät')}</span><span className="block text-[14px] text-mute">{busy ? t('Einen Moment …') : on ? (paused ? t('Pausiert') : t('Eingeschaltet')) : t('Ausgeschaltet')}</span></span>
      <span className={`relative w-[52px] h-[32px] rounded-full shrink-0 transition-colors ${on ? 'bg-olive-700' : 'bg-sage-200'}`}><span className={`absolute top-[3px] w-[26px] h-[26px] rounded-full bg-white shadow transition-all ${on ? 'left-[23px]' : 'left-[3px]'}`} /></span>
    </button>}
    <p className={`${on || st === 'off' ? 'mt-3' : ''} text-[15px] leading-relaxed text-mute`}>{st ? (on && paused ? t('Pausiert bis {date}. Danach kommen Mitteilungen wieder wie gewohnt.', { date: new Date(pausedUntil!).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'long' }) }) : info[st]) : t('Wird geprüft …')}</p>
    {on && <div className="mt-3 flex flex-wrap gap-2">
      {paused ? <button disabled={busy} onClick={() => void setPause(null)} className="h-11 px-4 rounded-full bg-olive-700 text-white text-[15.5px] disabled:opacity-60">{t('Pause beenden')}</button>
        : !pick ? <button disabled={busy} onClick={() => setPick(true)} className="h-11 px-4 rounded-full bg-sage-100 text-olive-800 text-[15.5px] disabled:opacity-60">{t('Pausieren, z. B. für die Ferien')}</button>
        : <div className="w-full rounded-[14px] bg-sage-50 p-3">
            <p className="text-[14.5px] font-medium">{t('Keine Mitteilungen bis und mit')}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {[[addDays(1), t('Morgen')], [addDays(7), t('1 Woche')], [addDays(14), t('2 Wochen')]].map(([d, l]) => <button key={d} disabled={busy} onClick={() => void setPause(d)} className="h-10 px-3.5 rounded-full bg-white text-[15px]">{l}</button>)}
            </div>
            <div className="mt-2 flex items-center gap-2"><input type="date" value={until} min={addDays(1)} max={addDays(120)} onChange={e => setUntil(e.target.value)} aria-label={t('Datum')} className="h-10 px-3 rounded-[10px] bg-white text-[16px]" />
              <button disabled={busy || !until} onClick={() => void setPause(until)} className="h-10 px-3.5 rounded-full bg-olive-700 text-white text-[15px]">{t('Pausieren')}</button>
              <button onClick={() => setPick(false)} className="h-10 px-2 text-[15px] text-mute">{t('Abbrechen')}</button></div>
          </div>}
      <button disabled={busy} onClick={async () => { setBusy(true); try { setMsg(await testPush() ? t('Probe versendet. Prüfe, ob die Mitteilung auf deinem Handy erscheint.') : t('Die Probe konnte nicht versendet werden. Bitte erneut versuchen.')) } catch { setMsg(t('Die Probe konnte nicht versendet werden. Bitte erneut versuchen.')) } finally { setBusy(false) } }} className="h-11 px-4 rounded-full bg-olive-700 text-white text-[15.5px] disabled:opacity-60">{t('Probe-Mitteilung senden')}</button>
    </div>}
    {st === 'error' && <div className="mt-3"><button disabled={busy} onClick={() => refresh()} className="h-11 px-4 rounded-full bg-olive-700 text-white text-[15.5px]">{t('Erneut prüfen')}</button></div>}
    {msg && <p role="status" className="mt-3 text-[14.5px] text-mute leading-relaxed">{msg}</p>}
  </Card>
}
function Install() {
  const { t } = useApp()
  const [st, refresh] = usePush()
  const standalone = isStandalone()
  const [platform, setPlatform] = useState<'iphone' | 'android'>(() => isAndroid() ? 'android' : 'iphone')
  return <div className="pb-10"><Title sub={t('Drei Schritte bis zur ersten Mitteilung')}>{t('TeamHub auf deinem Handy')}</Title>
    <div className="px-5 space-y-4">
      <Card className="p-4 flex gap-3 items-center"><img src="/icon-192.png" alt="" className="w-14 h-14 rounded-[14px]" /><div><p className="text-[18px] font-medium">TeamHub</p><p className="text-[14px] text-mute mt-0.5">{t('Dein Team immer dabei')}</p></div></Card>
      <section><h2 className="mb-2 text-[17px] font-medium flex gap-2 items-center"><span className="w-7 h-7 rounded-full bg-olive-700 text-white text-[14px] flex items-center justify-center">{standalone ? <Check size={15} /> : 1}</span>{t('App auf dem Home-Bildschirm')}</h2>
      {!standalone && <div className="mb-2 inline-flex rounded-full bg-white p-1">{(['iphone', 'android'] as const).map(p => <button key={p} onClick={() => setPlatform(p)} className={`h-10 px-4 rounded-full text-[14px] ${platform === p ? 'bg-olive-700 text-white' : 'text-mute'}`}>{p === 'iphone' ? 'iPhone' : 'Android'}</button>)}</div>}
      {standalone ? <Card className="p-4 text-[15.5px] text-olive-700">{t('Erledigt. Du hast TeamHub als App geöffnet.')}</Card> : <Card className="p-4 space-y-3 text-[15.5px] leading-relaxed">
        {platform === 'iphone' ? <>
          <p><Rich text={t('Öffne diese Seite in **Safari**. Tippe auf **Teilen**, je nach Safari-Ansicht zuerst im **Mehr-Menü**.')} /></p>
          <p><Rich text={t('Wähle **Zum Home-Bildschirm**. Wenn angezeigt, lass **Als Web-App öffnen** eingeschaltet und tippe auf **Hinzufügen**.')} /></p>
          <p><Rich text={t('Öffne TeamHub danach über das **neue Symbol** auf deinem Home-Bildschirm und melde dich an.')} /></p>
        </> : <>
          {canPromptInstall() && <Btn onClick={async () => { await promptInstall(); await refresh() }}>{t('App installieren')}</Btn>}
          <p><Rich text={t('Öffne in **Chrome** das Menü und wähle **App installieren** oder **Zum Startbildschirm hinzufügen**.')} /></p>
          <p>{t('TeamHub über das neue Symbol öffnen')}</p>
        </>}
        {platform === 'iphone' && <p className="text-[13px] text-mute">{t('Fehlt der Eintrag? Scrolle im Teilen-Menü nach unten zu „Aktionen bearbeiten“.')}</p>}
      </Card>}</section>
      <section><h2 className="mb-2 text-[17px] font-medium flex gap-2 items-center"><span className="w-7 h-7 rounded-full bg-olive-700 text-white text-[14px] flex items-center justify-center">{st === 'on' ? <Check size={15} /> : 2}</span>{t('Mitteilungen erlauben')}</h2><PushToggle /></section>
      <section><h2 className="mb-2 text-[17px] font-medium flex gap-2 items-center"><span className="w-7 h-7 rounded-full bg-sage-100 text-olive-700 text-[14px] flex items-center justify-center">3</span>{t('Einmal auf deinem Handy testen')}</h2><Card className="p-4 text-[15.5px] leading-relaxed space-y-2">
        <p>{t('Sende eine Probe-Mitteilung. Öffne sie durch Antippen – TeamHub startet direkt.')}</p>
        <p>{t('Teste danach mit einer Kollegin eine neue Gruppennachricht, während dein Handy gesperrt ist. Antippen öffnet den passenden Chat.')}</p>
        <p className="text-[13px] text-mute">{t('Keine Einblendung? Prüfe Banner und Sperrbildschirm unter Einstellungen → Mitteilungen → TeamHub sowie deinen Fokus-Modus.')}</p>
      </Card></section>
      <p className="text-[13px] text-mute px-1">{t('Apple entscheidet anhand deiner Mitteilungs- und Fokus-Einstellungen, ob Banner, Ton und Hinweise auf dem Sperrbildschirm erscheinen.')}</p>
    </div>
  </div>
}
