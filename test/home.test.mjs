import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clinicDay, clinicTime, doctorOverview, normalizeSearch, patientOverview } from '../src/agenda/home.js'

const now = Date.parse('2026-11-28T12:00:00-03:00')
const item = (id, inicio, status = 'AGENDADA', patient = id) => ({ id, inicio, fim: new Date(Date.parse(inicio) + 1800000).toISOString(), status, pacienteId: patient, paciente: 'Pessoa fictícia', medicoId: 1, medico: 'Médico fictício', especialidade: 'Geral' })

test('dashboard day and time use the clinic timezone across UTC midnight', () => {
  assert.equal(clinicDay('2026-11-29T01:00:00Z'), '2026-11-28')
  assert.equal(clinicTime('2026-11-29T01:00:00Z'), '22:00')
})

test('doctor summary preserves server status and counts distinct non-cancelled patients', () => {
  const items = [
    item(1, '2026-11-28T08:00:00-03:00', 'AGENDADA', 10),
    item(2, '2026-11-28T09:00:00-03:00', 'CONCLUIDA', 10),
    item(3, '2026-11-28T13:00:00-03:00', 'AGENDADA', 11),
    item(4, '2026-11-28T14:00:00-03:00', 'CANCELADA', 12),
    item(5, '2026-11-29T08:00:00-03:00', 'AGENDADA', 13),
    item(6, '2026-11-29T01:00:00Z', 'AGENDADA', 11),
  ]
  const result = doctorOverview(items, now)
  assert.equal(result.scheduled, 3)
  assert.equal(result.completed, 1)
  assert.equal(result.cancelled, 1)
  assert.equal(result.patients, 2)
  assert.equal(result.next.id, 3)
  assert.deepEqual(result.today.map(item => item.id), [1, 2, 3, 4, 6])
  assert.equal(items[0].status, 'AGENDADA')
})

test('patient next appointment ignores cancelled and completed records and keeps recent history', () => {
  const items = [
    item(1, '2026-11-27T10:00:00-03:00', 'CONCLUIDA'),
    item(2, '2026-11-28T13:00:00-03:00', 'CANCELADA'),
    item(3, '2026-11-30T10:00:00-03:00'),
    item(4, '2026-11-29T10:00:00-03:00'),
    item(5, '2026-11-26T10:00:00-03:00', 'CONCLUIDA'),
    item(6, '2026-11-25T10:00:00-03:00', 'CONCLUIDA'),
  ]
  const result = patientOverview(items, now)
  assert.equal(result.next.id, 4)
  assert.deepEqual(result.history.map(item => item.id), [2, 1, 5])
  assert.equal(patientOverview([], now).next, null)
})

test('doctor search ignores accents and surrounding spaces', () => {
  assert.equal(normalizeSearch('  Clínica MÉDICA  '), 'clinica medica')
})
