import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appointmentPermissions, clinicDateTime } from '../src/agenda/rules.js'
import { googleAgendaMessage } from '../src/account/googleAgendaMessages.js'

const now = Date.parse('2026-11-28T12:00:00-03:00')
const appointment = { inicio: '2026-11-29T12:00:00-03:00', fim: '2026-11-29T12:30:00-03:00', status: 'AGENDADA' }
test('patient may change through the exact 24 hour limit', () => {
  assert.deepEqual(appointmentPermissions(appointment, 'PACIENTE', now), { cancel: true, reschedule: true, complete: false })
  assert.equal(appointmentPermissions(appointment, 'PACIENTE', now + 1).cancel, false)
})
test('doctor cancels before the start and only admin reschedules without the patient deadline', () => {
  assert.deepEqual(appointmentPermissions(appointment, 'MEDICO', now + 1), { cancel: true, reschedule: false, complete: false })
  assert.equal(appointmentPermissions(appointment, 'ADMIN', Date.parse(appointment.inicio) - 1).reschedule, true)
  assert.equal(appointmentPermissions(appointment, 'ADMIN', Date.parse(appointment.inicio)).cancel, false)
})
test('manual completion only after the end and never for patients or cancelled consultations', () => {
  const end = Date.parse(appointment.fim)
  for (const role of ['ADMIN', 'MEDICO']) {
    assert.equal(appointmentPermissions(appointment, role, end).complete, false)
    assert.equal(appointmentPermissions(appointment, role, end + 1).complete, true)
    assert.equal(appointmentPermissions({ ...appointment, status: 'CANCELADA' }, role, end + 1).complete, false)
    assert.equal(appointmentPermissions({ ...appointment, status: 'CONCLUIDA' }, role, end + 1).complete, false)
  }
  assert.equal(appointmentPermissions(appointment, 'PACIENTE', end + 1).complete, false)
})
test('appointment instants display in the clinic timezone', () => {
  const formatted = clinicDateTime('2026-11-29T01:00:00Z')
  assert.match(formatted, /28\/11\/2026/)
  assert.match(formatted, /22:00/)
})
test('calendar callback maps known errors and never displays arbitrary content', () => {
  assert.match(googleAgendaMessage('conta_google_diferente'), /mesma conta Google/)
  assert.match(googleAgendaMessage('conectado'), /conectado/)
  assert.equal(googleAgendaMessage(null), '')
  assert.doesNotMatch(googleAgendaMessage('<script>private</script>'), /script|private/)
})
