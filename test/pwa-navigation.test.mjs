import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isPatientAppPath, patientReturnUrl } from '../src/pwa/navigation.js'

test('PWA return is fixed to the same origin and copies only callback status', () => {
  const result = new URL(patientReturnUrl(new URL('https://agenda.example/?auth_error=invite_invalid&return=https://other.example&token=private#/usuarios'), '1000000', 1000001))
  assert.equal(result.origin, 'https://agenda.example')
  assert.equal(result.pathname, '/app/')
  assert.equal(result.search, '?auth_error=invite_invalid')
  assert.equal(result.hash, '')
})

test('missing, invalid, future and expired markers cannot redirect the web panel', () => {
  for (const marker of [null, '', 'https://other.example', '-1', '999999999', '1000000']) assert.equal(patientReturnUrl(new URL('https://agenda.example/'), marker, 2000000), null)
  assert.equal(patientReturnUrl(new URL('https://agenda.example/convite/example'), '1000000', 1000001), null)
  assert.equal(isPatientAppPath('/application'), false)
  assert.equal(isPatientAppPath('/app/'), true)
})
