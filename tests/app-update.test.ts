// Automatisches Aktualisieren der App (07.12.2026): nur in einem ruhigen Moment, nie mit angefangenem Text.
import test from 'node:test'
import assert from 'node:assert/strict'
import { entryOf, draftsOpen, shouldReload } from '../src/lib/app-update.ts'

test('Startdatei wird aus index.html gelesen', () => {
  assert.equal(entryOf('<script type="module" crossorigin src="/assets/index-x1saUjEO.js"></script>'), '/assets/index-x1saUjEO.js')
  assert.equal(entryOf('<script type="module" src="/src/main.tsx"></script>'), null)
})

test('angefangener Text verhindert das Neuladen', () => {
  const doc = (els: any[]) => ({ querySelectorAll: () => els }) as any
  assert.equal(draftsOpen(doc([{ tagName: 'TEXTAREA', value: '  ' }, { tagName: 'INPUT', type: 'checkbox', value: 'on' }])), false)
  assert.equal(draftsOpen(doc([{ tagName: 'TEXTAREA', value: 'Hallo' }])), true)
  assert.equal(draftsOpen(doc([{ tagName: 'INPUT', type: 'text', value: 'Wattepads', defaultValue: '' }])), true)
  assert.equal(draftsOpen(doc([{ tagName: 'INPUT', type: 'email', value: 'a@b.ch', defaultValue: 'a@b.ch' }])), false)
  assert.equal(draftsOpen(doc([{ tagName: 'DIV', textContent: 'Entwurf' }])), true)
})

test('neu geladen wird nur, wenn eine neue Fassung da ist und der Moment ruhig ist', () => {
  const now = 10_000_000, min = 60_000
  const base = { staleSince: now - 2 * min, now, visible: true, awayFor: 0, lastInput: now - min, busy: false }
  assert.equal(shouldReload({ ...base, staleSince: 0, awayFor: 60 * min }), false, 'keine neue Fassung')
  assert.equal(shouldReload(base), false, 'gerade in Benutzung')
  assert.equal(shouldReload({ ...base, awayFor: 6 * min }), true, 'kommt nach sechs Minuten zurück')
  assert.equal(shouldReload({ ...base, awayFor: 6 * min, busy: true }), false, 'angefangener Text')
  assert.equal(shouldReload({ ...base, awayFor: 2 * min }), false, 'nur kurz weg')
  assert.equal(shouldReload({ ...base, staleSince: now - 61 * min, lastInput: now - 6 * min }), true, 'Dauerbildschirm, eine Stunde alt, fünf Minuten ruhig')
  assert.equal(shouldReload({ ...base, staleSince: now - 61 * min, lastInput: now - min }), false, 'Dauerbildschirm, aber gerade bedient')
})
