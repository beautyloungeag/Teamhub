// App aktuell halten (07.12.2026).
//
// Bisher lud ein Gerät eine neue Version nur bei einem echten Neuladen der Seite. Eine installierte
// App, die nur in den Hintergrund geht und wiederkommt, oder ein dauerhaft offener Tab im Studio blieb
// tagelang auf dem alten Stand. Am 07.12. liefen so zwei dauerhaft offene Geräte weiter mit der
// Version, die alle zwei Minuten alle Bilder neu lud (11 GB am Tag).
//
// Jetzt prüft die App beim Zurückkommen und alle 15 Minuten, ob auf dem Server eine neuere Fassung
// liegt (Name der Startdatei in index.html). Neu geladen wird nur in einem ruhigen Moment:
//  - beim Zurückkommen, wenn die App mindestens fünf Minuten weg war, oder
//  - bei dauerhaft sichtbarer App nach einer Stunde, wenn fünf Minuten nichts getippt oder getippt wurde.
// Nie, solange irgendwo etwas Ungespeichertes oder ein angefangener Text steht.
import { hasUnsaved } from './unsaved.ts'

const CHECK_EVERY = 15 * 60_000
const AWAY_ENOUGH = 5 * 60_000
const FORCE_AFTER = 60 * 60_000
const IDLE = 5 * 60_000
const GUARD = 'th-update-reload-at'

/** Name der Startdatei aus index.html, z. B. /assets/index-x1saUjEO.js */
export function entryOf(html: string): string | null {
  return html.match(/\/assets\/index-[\w-]+\.js/)?.[0] ?? null
}

/** Steht irgendwo ein angefangener Text? Dann wird nicht neu geladen. */
export function draftsOpen(doc: Pick<Document, 'querySelectorAll'>): boolean {
  for (const el of Array.from(doc.querySelectorAll('textarea, input, [contenteditable="true"]')) as unknown as Array<{ tagName?: string; type?: string; value?: string; defaultValue?: string; textContent?: string | null }>) {
    const tag = String(el.tagName ?? '').toLowerCase()
    if (tag === 'textarea') { if ((el.value ?? '').trim()) return true; continue }
    if (tag === 'input') {
      if (!['text', 'search', 'email', 'tel', 'url', 'number', 'password', ''].includes(el.type ?? '')) continue
      if ((el.value ?? '').trim() && el.value !== el.defaultValue) return true
      continue
    }
    if ((el.textContent ?? '').trim()) return true
  }
  return false
}

/** Entscheidung, ob jetzt neu geladen wird. Getrennt von den Browser-Ereignissen, damit sie prüfbar bleibt. */
export function shouldReload(s: { staleSince: number; now: number; visible: boolean; awayFor: number; lastInput: number; busy: boolean }): boolean {
  if (!s.staleSince || s.busy) return false
  if (s.awayFor >= AWAY_ENOUGH) return true
  return s.visible && s.now - s.staleSince >= FORCE_AFTER && s.now - s.lastInput >= IDLE
}

function install() {
  const current = entryOf(document.querySelector('script[src*="/assets/index-"]')?.getAttribute('src') ?? '')
  if (!current) return // lokale Entwicklung: keine gebaute Startdatei
  let staleSince = 0, lastCheck = Date.now(), lastInput = Date.now(), hiddenAt = 0

  const check = async () => {
    if (staleSince || Date.now() - lastCheck < CHECK_EVERY) return
    lastCheck = Date.now()
    try {
      void navigator.serviceWorker?.getRegistration().then(reg => reg?.update()).catch(() => {})
      const res = await fetch('/?v=' + Date.now(), { cache: 'no-store' })
      if (!res.ok) return
      const next = entryOf(await res.text())
      if (next && next !== current) staleSince = Date.now()
    } catch { /* offline: später wieder */ }
  }
  const reloadIfQuiet = (awayFor: number) => {
    const now = Date.now()
    if (!shouldReload({ staleSince, now, visible: document.visibilityState === 'visible', awayFor, lastInput, busy: hasUnsaved() || draftsOpen(document) })) return
    // Höchstens ein Neuladen in zehn Minuten, falls der Server während eines Deploys zwei Fassungen ausliefert
    try { if (now - Number(sessionStorage.getItem(GUARD) || 0) < 10 * 60_000) return; sessionStorage.setItem(GUARD, String(now)) } catch { /* egal */ }
    location.reload()
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return }
    const awayFor = hiddenAt ? Date.now() - hiddenAt : 0
    hiddenAt = 0
    void check().then(() => reloadIfQuiet(awayFor))
  })
  for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, () => { lastInput = Date.now() }, { passive: true, capture: true })
  window.setInterval(() => { if (document.visibilityState === 'visible') void check().then(() => reloadIfQuiet(0)) }, 5 * 60_000)
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') install()
