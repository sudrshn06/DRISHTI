import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const page = await readFile(new URL('../src/components/auth/AuthPortal.jsx', import.meta.url), 'utf8')

test('auth modes mount separate named forms with labelled first fields', () => {
  for (const [mode, id] of [['signin', 'login-user'], ['signup', 'full-name']]) {
    assert.ok(page.includes(`<form key="${mode}" aria-labelledby="auth-title"`))
    assert.ok(page.includes(`htmlFor="${id}"`))
    assert.ok(page.split(`<input id="${id}"`)[1].split('/>')[0].includes('autoFocus'))
  }
})

test('password fields keep their autofill purpose and independent visibility controls', () => {
  assert.ok(page.includes('autoComplete="current-password"'))
  assert.ok(page.includes('autoComplete="new-password"'))
  assert.ok(page.includes('required minLength={8}'))
  assert.ok(page.includes('aria-controls="login-password"'))
  assert.ok(page.includes('aria-controls={id}'))
  assert.equal(page.split('<RegistrationPassword ').length - 1, 2)
})

test('validation links feedback to the field and treats structured errors as untrusted data', () => {
  assert.ok(page.includes("'aria-invalid': invalid"))
  assert.ok(page.includes("'aria-describedby':"))
  assert.ok(page.includes("document.getElementById(error.field || 'auth-message')?.focus()"))
  assert.equal(page.split("typeof err.response?.data?.detail === 'string'").length - 1, 2)
  assert.equal(page.split('err.response?.status === 429').length - 1, 2)
})

test('enrollment is separate from public sign-in and only offered to admins', async () => {
  const dashboard = await readFile(new URL('../src/pages/Dashboard.jsx', import.meta.url), 'utf8')
  const [auth, enrollment] = page.split('export function InspectorEnrollment')
  assert.doesNotMatch(auth.split('export default function AuthPortal')[1], /registerUser|signup|Create Account/i)
  assert.match(dashboard, /role === 'ADMIN' && admin && \([\s\S]*<InspectorEnrollment/)
  assert.match(enrollment, /registerUser\(\{ full_name: fullName, username, email, password \}\)/)
  assert.doesNotMatch(enrollment, /loginUser\(|localStorage\.setItem/)
})
