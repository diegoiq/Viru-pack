import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import react from '@vitejs/plugin-react'
import { defineConfig, type Connect } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const DATA_DIR = path.resolve(process.cwd(), 'data')
const STATE_FILE = path.join(DATA_DIR, 'app-state.json')
const AUDIT_LOG_FILE = path.join(DATA_DIR, 'audit-log.enc.jsonl')
const AUDIT_KEY_FILE = path.join(DATA_DIR, '.audit-secret.key')
const SESSION_KEY_FILE = path.join(DATA_DIR, '.session-secret.key')
const AUTH_SECRETS_FILE = path.join(DATA_DIR, '.auth-secrets.json')
const SESSION_COOKIE_NAME = 'virupak_session'
const SESSION_TTL_MS = 8 * 60 * 60 * 1000 // 8 horas
const MAX_BODY_BYTES = 5 * 1024 * 1024 // 5 MB
const GENESIS_HASH =
  '0000000000000000000000000000000000000000000000000000000000000000'

interface PersistedEnvelope {
  revision: number
  updatedAt: number
  clearedAt: number
  state: Record<string, unknown> | null
}

interface StoredUser {
  id: string
  name: string
  role: 'operario' | 'supervisor' | 'gerente' | 'admin_tecnico'
  pin?: string
  active: boolean
}

interface PinSecretRecord {
  salt: string
  hash: string
}

interface RecoveryCodeRecord {
  id: string
  salt: string
  hash: string
  usedAt: string | null
}

interface AuthSecretsFile {
  sessionEpoch: number
  users: Record<string, PinSecretRecord>
  recoveryCodes: RecoveryCodeRecord[]
  updatedAt: string
}

interface SessionTokenPayload {
  uid: string
  role: 'operario' | 'supervisor' | 'gerente' | 'admin_tecnico'
  epoch: number
  exp: number
}

const DEFAULT_USERS: StoredUser[] = [
  { id: 'usr-ger1', name: 'Gerente', role: 'gerente', pin: '1234', active: true },
  {
    id: 'usr-sup1',
    name: 'Supervisor',
    role: 'supervisor',
    pin: '5555',
    active: true,
  },
  {
    id: 'usr-op1',
    name: 'Operario 1',
    role: 'operario',
    pin: '1111',
    active: true,
  },
]

const ARRAY_KEYS_WITH_ID = [
  'users',
  'suppliers',
  'freightCarriers',
  'receptions',
  'freightRecords',
  'checklists',
  'batches',
  'samplings',
  'shiftClosures',
  'pallets',
  'dispatches',
  'paymentReceipts',
  'bagMovements',
  'expenses',
  'directives',
  'treasuryAccounts',
  'treasuryMovements',
  'clientPayments',
  'resalePurchases',
  'invoices',
  'afipPeriods',
] as const

const PROTECTED_FINANCE_KEYS = [
  'treasuryAccounts',
  'treasuryMovements',
  'clientPayments',
  'resalePurchases',
  'invoices',
  'afipPeriods',
  'expenses',
  'paymentReceipts',
  'users',
  'config',
] as const

// Rate limiting en memoria por IP + acción
const rateLimitBuckets = new Map<
  string,
  { failures: number; firstAttemptAt: number; lockedUntil: number }
>()

function getClientIp(req: IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for']
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim()
  }
  return req.socket?.remoteAddress || 'unknown'
}

function checkRateLimit(
  bucketKey: string,
  maxAttempts: number,
  windowMs: number
): { blocked: boolean; retryAfterSeconds: number } {
  const now = Date.now()
  const entry = rateLimitBuckets.get(bucketKey)
  if (!entry) return { blocked: false, retryAfterSeconds: 0 }
  if (entry.lockedUntil > now) {
    return {
      blocked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
    }
  }
  if (now - entry.firstAttemptAt > windowMs) {
    rateLimitBuckets.delete(bucketKey)
    return { blocked: false, retryAfterSeconds: 0 }
  }
  if (entry.failures >= maxAttempts) {
    entry.lockedUntil = now + windowMs
    return {
      blocked: true,
      retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
    }
  }
  return { blocked: false, retryAfterSeconds: 0 }
}

function recordFailedAttempt(
  bucketKey: string,
  maxAttempts: number,
  windowMs: number
): void {
  const now = Date.now()
  const existing = rateLimitBuckets.get(bucketKey)
  if (!existing || now - existing.firstAttemptAt > windowMs) {
    rateLimitBuckets.set(bucketKey, {
      failures: 1,
      firstAttemptAt: now,
      lockedUntil: maxAttempts <= 1 ? now + windowMs : 0,
    })
    return
  }
  existing.failures += 1
  if (existing.failures >= maxAttempts) {
    existing.lockedUntil = now + windowMs
  }
}

function clearRateLimit(bucketKey: string): void {
  rateLimitBuckets.delete(bucketKey)
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }
}

function hashSecret(value: string): PinSecretRecord {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(value, salt, 64).toString('hex')
  return { salt, hash }
}

function verifySecret(value: string, record?: PinSecretRecord): boolean {
  if (!record || !record.salt || !record.hash) return false
  try {
    const derived = crypto.scryptSync(value, record.salt, 64)
    const expected = Buffer.from(record.hash, 'hex')
    if (derived.length !== expected.length) return false
    return crypto.timingSafeEqual(derived, expected)
  } catch {
    return false
  }
}

function getOrCreateSessionKey(): Buffer {
  ensureDataDir()
  if (fs.existsSync(SESSION_KEY_FILE)) {
    const hex = fs.readFileSync(SESSION_KEY_FILE, 'utf-8').trim()
    if (hex.length === 64) {
      return Buffer.from(hex, 'hex')
    }
  }
  const generated = crypto.randomBytes(32)
  fs.writeFileSync(SESSION_KEY_FILE, generated.toString('hex'), {
    encoding: 'utf-8',
    mode: 0o600,
  })
  return generated
}

function readAuthSecrets(): AuthSecretsFile {
  ensureDataDir()
  try {
    if (!fs.existsSync(AUTH_SECRETS_FILE)) {
      return {
        sessionEpoch: 1,
        users: {},
        recoveryCodes: [],
        updatedAt: new Date().toISOString(),
      }
    }
    const raw = fs.readFileSync(AUTH_SECRETS_FILE, 'utf-8')
    const parsed = JSON.parse(raw) as Partial<AuthSecretsFile>
    return {
      sessionEpoch: Number(parsed.sessionEpoch) || 1,
      users: parsed.users || {},
      recoveryCodes: Array.isArray(parsed.recoveryCodes)
        ? parsed.recoveryCodes
        : [],
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    }
  } catch {
    return {
      sessionEpoch: 1,
      users: {},
      recoveryCodes: [],
      updatedAt: new Date().toISOString(),
    }
  }
}

function writeAuthSecrets(secrets: AuthSecretsFile): void {
  ensureDataDir()
  const tmpFile = `${AUTH_SECRETS_FILE}.tmp`
  fs.writeFileSync(
    tmpFile,
    JSON.stringify({ ...secrets, updatedAt: new Date().toISOString() }, null, 2),
    { encoding: 'utf-8', mode: 0o600 }
  )
  fs.renameSync(tmpFile, AUTH_SECRETS_FILE)
}

function readEnvelope(): PersistedEnvelope {
  try {
    if (!fs.existsSync(STATE_FILE)) {
      return { revision: 0, updatedAt: 0, clearedAt: 0, state: null }
    }
    const raw = fs.readFileSync(STATE_FILE, 'utf-8')
    const parsed = JSON.parse(raw) as Partial<PersistedEnvelope>
    return {
      revision: Number(parsed.revision) || 0,
      updatedAt: Number(parsed.updatedAt) || 0,
      clearedAt: Number(parsed.clearedAt) || 0,
      state: (parsed.state as Record<string, unknown>) ?? null,
    }
  } catch {
    return { revision: 0, updatedAt: 0, clearedAt: 0, state: null }
  }
}

function stripSecretsFromState(
  state: Record<string, unknown>
): Record<string, unknown> {
  const clone: Record<string, unknown> = { ...state }
  if (Array.isArray(clone.users)) {
    clone.users = (clone.users as StoredUser[]).map((u) => ({
      id: u.id,
      name: u.name,
      role: u.role,
      active: u.active !== false,
    }))
  }
  if (clone.config && typeof clone.config === 'object') {
    const cfg = { ...(clone.config as Record<string, unknown>) }
    delete cfg.employerPin
    clone.config = cfg
  }
  return clone
}

function sanitizeStateForRole(
  state: Record<string, unknown> | null,
  role: StoredUser['role']
): Record<string, unknown> | null {
  if (!state) return null
  const clean = stripSecretsFromState(state)
  if (role === 'gerente') return clean

  // Ocultar información financiera sensible a roles no gerenciales
  clean.treasuryAccounts = []
  clean.treasuryMovements = []
  clean.clientPayments = []
  clean.invoices = []
  clean.afipPeriods = []
  clean.expenses = []
  clean.paymentReceipts = []
  if (clean.config && typeof clean.config === 'object') {
    const cfgClone = { ...(clean.config as Record<string, unknown>) }
    delete cfgClone.fiscalProfile
    clean.config = cfgClone
  }
  if (Array.isArray(clean.resalePurchases)) {
    clean.resalePurchases = (
      clean.resalePurchases as Record<string, unknown>[]
    ).map((rp) => ({
      ...rp,
      unitCost: 0,
      totalCost: 0,
      freightCost: 0,
      treasuryAccountId: undefined,
      ...(role === 'admin_tecnico'
        ? { paymentStatus: 'pendiente', paidAt: undefined }
        : {}),
    }))
  }

  // Para Admin Técnico (Creador): redactar absolutamente TODO campo monetario o de cobro/pago
  if (role === 'admin_tecnico') {
    if (Array.isArray(clean.receptions)) {
      clean.receptions = (clean.receptions as Record<string, unknown>[]).map(
        (r) => ({
          ...r,
          costTotal: 0,
          pricePerTon: 0,
          freightCost: 0,
          sawmillPaymentStatus: undefined,
          sawmillPaidAt: undefined,
          freightPaymentStatus: undefined,
          freightPaidAt: undefined,
        })
      )
    }
    if (Array.isArray(clean.freightRecords)) {
      clean.freightRecords = (
        clean.freightRecords as Record<string, unknown>[]
      ).map((fr) => ({
        ...fr,
        amount: 0,
        pricePerTon: 0,
        paymentStatus: 'pendiente',
        paidAt: undefined,
      }))
    }
    if (Array.isArray(clean.dispatches)) {
      clean.dispatches = (clean.dispatches as Record<string, unknown>[]).map(
        (d) => ({
          ...d,
          totalAmount: 0,
          freightCost: 0,
          resaleUnitCostSnapshot: 0,
        })
      )
    }
    if (Array.isArray(clean.batches)) {
      clean.batches = (clean.batches as Record<string, unknown>[]).map(
        (b) => ({
          ...b,
          paidAmount: 0,
          paymentStatus: 'pendiente',
          paidAt: undefined,
        })
      )
    }
    if (Array.isArray(clean.bagMovements)) {
      clean.bagMovements = (
        clean.bagMovements as Record<string, unknown>[]
      ).map((bm) => ({
        ...bm,
        costTotal: 0,
      }))
    }
    if (clean.config && typeof clean.config === 'object') {
      clean.config = {
        ...(clean.config as Record<string, unknown>),
        bagUnitCost: 0,
        ratePerCompletedBag: 0,
        defaultSalePricePerPkg: 0,
      }
    }
  }
  return clean
}

function writeEnvelope(env: PersistedEnvelope): void {
  ensureDataDir()
  const sanitizedEnv: PersistedEnvelope = {
    ...env,
    state: env.state ? stripSecretsFromState(env.state) : null,
  }
  const tmpFile = `${STATE_FILE}.tmp`
  fs.writeFileSync(tmpFile, JSON.stringify(sanitizedEnv, null, 2), 'utf-8')
  fs.renameSync(tmpFile, STATE_FILE)
}

function getKnownUsers(state: Record<string, unknown> | null): StoredUser[] {
  if (state && Array.isArray(state.users) && state.users.length > 0) {
    return state.users as StoredUser[]
  }
  return DEFAULT_USERS
}

function ensureAuthSecretsSynced(
  state: Record<string, unknown> | null
): AuthSecretsFile {
  const secrets = readAuthSecrets()
  const users = getKnownUsers(state)
  let changed = false

  for (const u of users) {
    if (!u.id) continue
    if (!secrets.users[u.id]) {
      const fallbackDefault = DEFAULT_USERS.find((d) => d.id === u.id)?.pin
      const plainPin =
        typeof u.pin === 'string' && u.pin.trim()
          ? u.pin.trim()
          : fallbackDefault || ''
      if (plainPin) {
        secrets.users[u.id] = hashSecret(plainPin)
        changed = true
      }
    }
  }

  // También asegurar los usuarios por defecto si aún no hay archivo de estado
  if (!state) {
    for (const d of DEFAULT_USERS) {
      if (!secrets.users[d.id] && d.pin) {
        secrets.users[d.id] = hashSecret(d.pin)
        changed = true
      }
    }
  }

  if (changed || !fs.existsSync(AUTH_SECRETS_FILE)) {
    writeAuthSecrets(secrets)
  }
  return secrets
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {}
  if (!cookieHeader) return result
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const key = part.slice(0, idx).trim()
    const val = part.slice(idx + 1).trim()
    if (key) result[key] = decodeURIComponent(val)
  }
  return result
}

function signSessionToken(payload: SessionTokenPayload): string {
  const key = getOrCreateSessionKey()
  const dataB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString(
    'base64url'
  )
  const sig = crypto
    .createHmac('sha256', key)
    .update(dataB64)
    .digest('base64url')
  return `${dataB64}.${sig}`
}

function verifySessionFromRequest(
  req: IncomingMessage
): { user: StoredUser; session: SessionTokenPayload } | null {
  const cookies = parseCookies(req.headers.cookie)
  const token = cookies[SESSION_COOKIE_NAME]
  if (!token) return null
  const dotIdx = token.indexOf('.')
  if (dotIdx <= 0) return null

  const dataB64 = token.slice(0, dotIdx)
  const sig = token.slice(dotIdx + 1)
  if (!dataB64 || !sig) return null

  const key = getOrCreateSessionKey()
  const expectedSig = crypto
    .createHmac('sha256', key)
    .update(dataB64)
    .digest('base64url')

  const sigBuf = Buffer.from(sig, 'utf-8')
  const expBuf = Buffer.from(expectedSig, 'utf-8')
  if (
    sigBuf.length !== expBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expBuf)
  ) {
    return null
  }

  let payload: SessionTokenPayload
  try {
    payload = JSON.parse(
      Buffer.from(dataB64, 'base64url').toString('utf-8')
    ) as SessionTokenPayload
  } catch {
    return null
  }

  if (!payload.uid || !payload.exp || payload.exp <= Date.now()) {
    return null
  }

  const env = readEnvelope()
  const secrets = ensureAuthSecretsSynced(env.state)
  if (payload.epoch !== secrets.sessionEpoch) {
    return null
  }

  const users = getKnownUsers(env.state)
  const matched = users.find((u) => u.id === payload.uid && u.active !== false)
  if (!matched) return null

  return {
    user: {
      id: matched.id,
      name: matched.name,
      role: matched.role,
      active: matched.active !== false,
    },
    session: payload,
  }
}

function setSessionCookie(
  res: ServerResponse,
  user: StoredUser,
  epoch: number
): void {
  const token = signSessionToken({
    uid: user.id,
    role: user.role,
    epoch,
    exp: Date.now() + SESSION_TTL_MS,
  })
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000)
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSec}`
  )
}

function clearSessionCookie(res: ServerResponse): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`
  )
}

function readJsonBody(
  req: IncomingMessage,
  maxBytes = MAX_BODY_BYTES
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  return new Promise((resolve) => {
    let totalBytes = 0
    const chunks: Buffer[] = []
    let finished = false

    req.on('data', (chunk: Buffer | string) => {
      if (finished) return
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      totalBytes += buf.length
      if (totalBytes > maxBytes) {
        finished = true
        req.destroy()
        resolve({
          ok: false,
          status: 413,
          error: 'El tamaño de la solicitud supera el límite permitido (5 MB).',
        })
        return
      }
      chunks.push(buf)
    })

    req.on('end', () => {
      if (finished) return
      finished = true
      try {
        const raw = Buffer.concat(chunks).toString('utf-8')
        const parsed = raw.trim() ? JSON.parse(raw) : {}
        resolve({ ok: true, data: parsed })
      } catch {
        resolve({ ok: false, status: 400, error: 'JSON inválido en la solicitud.' })
      }
    })

    req.on('error', () => {
      if (finished) return
      finished = true
      resolve({ ok: false, status: 400, error: 'Error leyendo el cuerpo de la solicitud.' })
    })
  })
}

function generateRecoveryCodeString(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  const bytes = crypto.randomBytes(8)
  let p1 = ''
  let p2 = ''
  for (let i = 0; i < 4; i++) {
    p1 += alphabet[bytes[i] % alphabet.length]
    p2 += alphabet[bytes[i + 4] % alphabet.length]
  }
  return `VP-${p1}-${p2}`
}

function validateFinancialInvariants(
  incomingState: Record<string, unknown>,
  currentState: Record<string, unknown> | null,
  isClearedReset: boolean
): string | null {
  const accounts = Array.isArray(incomingState.treasuryAccounts)
    ? (incomingState.treasuryAccounts as Record<string, unknown>[])
    : []
  for (const acc of accounts) {
    const bal = Number(acc.initialBalance)
    if (!Number.isFinite(bal)) {
      return 'Saldo inicial de cuenta inválido.'
    }
  }

  const movements = Array.isArray(incomingState.treasuryMovements)
    ? (incomingState.treasuryMovements as Record<string, unknown>[])
    : []
  for (const mov of movements) {
    const amt = Number(mov.amount)
    if (!Number.isFinite(amt) || amt <= 0) {
      return 'Todo movimiento de tesorería debe tener un importe finito mayor a 0.'
    }
    if (mov.direction !== 'ingreso' && mov.direction !== 'egreso') {
      return 'Dirección de movimiento de tesorería inválida.'
    }
  }

  const payments = Array.isArray(incomingState.clientPayments)
    ? (incomingState.clientPayments as Record<string, unknown>[])
    : []
  for (const pay of payments) {
    const amt = Number(pay.amount)
    if (!Number.isFinite(amt) || amt <= 0) {
      return 'Todo cobro de cliente debe tener un importe finito mayor a 0.'
    }
  }

  const resale = Array.isArray(incomingState.resalePurchases)
    ? (incomingState.resalePurchases as Record<string, unknown>[])
    : []
  for (const rp of resale) {
    const qty = Number(rp.quantityPacks)
    const unit = Number(rp.unitCost)
    const total = Number(rp.totalCost)
    const freight = Number(rp.freightCost || 0)
    if (!Number.isFinite(qty) || qty <= 0) {
      return 'La compra de packs de reventa debe tener cantidad > 0.'
    }
    if (!Number.isFinite(unit) || unit < 0 || !Number.isFinite(total) || total < 0 || !Number.isFinite(freight) || freight < 0) {
      return 'Los importes de compra de packs de reventa no pueden ser negativos.'
    }
  }

  const invoices = Array.isArray(incomingState.invoices)
    ? (incomingState.invoices as Record<string, unknown>[])
    : []
  for (const inv of invoices) {
    const amt = Number(inv.totalAmount)
    if (!Number.isFinite(amt) || amt <= 0) {
      return 'Toda factura registrada debe tener un importe total finito mayor a 0.'
    }
    if (typeof inv.fileDataUrl === 'string' && inv.fileDataUrl.length > 0) {
      const okPrefix =
        inv.fileDataUrl.startsWith('data:image/jpeg;base64,') ||
        inv.fileDataUrl.startsWith('data:image/png;base64,') ||
        inv.fileDataUrl.startsWith('data:image/webp;base64,') ||
        inv.fileDataUrl.startsWith('data:application/pdf;base64,')
      if (!okPrefix || inv.fileDataUrl.length > 2_300_000) {
        return 'Archivo adjunto de factura inválido o excede el tamaño máximo permitido (1.5 MB).'
      }
    }
  }

  // Inmutabilidad contable: no se pueden borrar físicamente ni alterar montos de movimientos, cobros o facturas ya guardadas
  if (!isClearedReset && currentState) {
    const existingMovs = Array.isArray(currentState.treasuryMovements)
      ? (currentState.treasuryMovements as Record<string, unknown>[])
      : []
    const incomingMovMap = new Map<string, Record<string, unknown>>()
    for (const m of movements) {
      if (typeof m.id === 'string') incomingMovMap.set(m.id, m)
    }
    for (const prev of existingMovs) {
      const id = typeof prev.id === 'string' ? prev.id : ''
      if (!id) continue
      const next = incomingMovMap.get(id)
      if (!next) {
        return `No está permitido eliminar físicamente el movimiento ${id}; usá Anulación con contraasiento.`
      }
      if (
        Number(next.amount) !== Number(prev.amount) ||
        next.accountId !== prev.accountId ||
        next.direction !== prev.direction ||
        next.category !== prev.category
      ) {
        return `No se permite modificar los datos contables del movimiento ${id}; usá Anulación con contraasiento.`
      }
      if (prev.status === 'anulado' && next.status !== 'anulado') {
        return `Un movimiento anulado (${id}) no puede reactivarse.`
      }
    }

    const existingPays = Array.isArray(currentState.clientPayments)
      ? (currentState.clientPayments as Record<string, unknown>[])
      : []
    const incomingPayMap = new Map<string, Record<string, unknown>>()
    for (const p of payments) {
      if (typeof p.id === 'string') incomingPayMap.set(p.id, p)
    }
    for (const prev of existingPays) {
      const id = typeof prev.id === 'string' ? prev.id : ''
      if (!id) continue
      const next = incomingPayMap.get(id)
      if (!next) {
        return `No está permitido eliminar físicamente el cobro ${id}; anulá el movimiento asociado.`
      }
      if (
        Number(next.amount) !== Number(prev.amount) ||
        next.accountId !== prev.accountId ||
        next.dispatchId !== prev.dispatchId
      ) {
        return `No se permite alterar el importe o cuenta del cobro ${id}.`
      }
    }

    const existingInvoices = Array.isArray(currentState.invoices)
      ? (currentState.invoices as Record<string, unknown>[])
      : []
    const incomingInvMap = new Map<string, Record<string, unknown>>()
    for (const inv of invoices) {
      if (typeof inv.id === 'string') incomingInvMap.set(inv.id, inv)
    }
    for (const prev of existingInvoices) {
      const id = typeof prev.id === 'string' ? prev.id : ''
      if (!id) continue
      const next = incomingInvMap.get(id)
      if (!next) {
        return `No está permitido eliminar físicamente la factura ${id}; anulala para conservar trazabilidad.`
      }
      if (prev.status === 'anulada' && next.status !== 'anulada') {
        return `Una factura anulada (${id}) no puede reactivarse.`
      }
    }
  }

  return null
}

function mergeArrayById(
  incomingArr: unknown,
  serverArr: unknown
): Record<string, unknown>[] {
  const inc = Array.isArray(incomingArr)
    ? (incomingArr as Record<string, unknown>[])
    : []
  const srv = Array.isArray(serverArr)
    ? (serverArr as Record<string, unknown>[])
    : []
  const seen = new Set<string>()
  const result: Record<string, unknown>[] = []

  for (const item of inc) {
    const id = typeof item?.id === 'string' ? item.id : ''
    if (id) seen.add(id)
    result.push(item)
  }
  for (const item of srv) {
    const id = typeof item?.id === 'string' ? item.id : ''
    if (id && !seen.has(id)) {
      seen.add(id)
      result.push(item)
    }
  }
  return result
}

function mergeStates(
  incoming: Record<string, unknown>,
  serverState: Record<string, unknown> | null
): Record<string, unknown> {
  if (!serverState) return incoming
  const merged: Record<string, unknown> = { ...serverState, ...incoming }
  for (const key of ARRAY_KEYS_WITH_ID) {
    merged[key] = mergeArrayById(incoming[key], serverState[key])
  }
  return merged
}

interface EncryptedAuditDiskLine {
  seq: number
  timestamp: string
  alg: 'AES-256-GCM+HMAC-SHA256'
  iv: string
  authTag: string
  ciphertext: string
  prevHash: string
  entryHash: string
}

interface AuditPayloadPlain {
  action:
    | 'EDITAR'
    | 'ELIMINAR'
    | 'VACIAR_SISTEMA'
    | 'CREAR_MOVIMIENTO_TESORERIA'
    | 'ANULAR_MOVIMIENTO_TESORERIA'
    | 'REGISTRAR_COBRO_CLIENTE'
    | 'COMPRA_PACKS_REVENTA'
    | 'AJUSTE_STOCK_REVENTA'
    | 'REGISTRAR_FACTURA'
    | 'EDITAR_FACTURA'
    | 'ANULAR_FACTURA'
    | 'ACTUALIZAR_GESTION_AFIP'
    | 'RECUPERACION_PIN_GERENTE'
    | 'REGENERAR_CODIGOS_RECUPERACION'
  entityType: string
  entityId: string
  summary: string
  reason: string
  actorName: string
  actorRole: string
  beforeSnapshot: unknown
  afterSnapshot: unknown
}

function getOrCreateAuditKey(): Buffer {
  if (process.env.VIRUTA_AUDIT_KEY) {
    return crypto
      .createHash('sha256')
      .update(process.env.VIRUTA_AUDIT_KEY)
      .digest()
  }
  ensureDataDir()
  if (fs.existsSync(AUDIT_KEY_FILE)) {
    const hex = fs.readFileSync(AUDIT_KEY_FILE, 'utf-8').trim()
    if (hex.length === 64) {
      return Buffer.from(hex, 'hex')
    }
  }
  const generated = crypto.randomBytes(32)
  fs.writeFileSync(AUDIT_KEY_FILE, generated.toString('hex'), {
    encoding: 'utf-8',
    mode: 0o600,
  })
  return generated
}

function computeAuditHmac(
  key: Buffer,
  seq: number,
  timestamp: string,
  prevHash: string,
  iv: string,
  authTag: string,
  ciphertext: string
): string {
  return crypto
    .createHmac('sha256', key)
    .update(`${seq}|${timestamp}|${prevHash}|${iv}|${authTag}|${ciphertext}`)
    .digest('hex')
}

function readRawAuditLines(): EncryptedAuditDiskLine[] {
  if (!fs.existsSync(AUDIT_LOG_FILE)) return []
  const raw = fs.readFileSync(AUDIT_LOG_FILE, 'utf-8')
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as EncryptedAuditDiskLine)
}

function appendEncryptedAuditEntry(
  plain: AuditPayloadPlain
): EncryptedAuditDiskLine {
  const key = getOrCreateAuditKey()
  const existing = readRawAuditLines()
  const last = existing[existing.length - 1]
  const seq = last ? last.seq + 1 : 1
  const prevHash = last ? last.entryHash : GENESIS_HASH
  const timestamp = new Date().toISOString()

  const ivBuf = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, ivBuf)
  const aad = Buffer.from(`${seq}|${timestamp}|${prevHash}`, 'utf-8')
  cipher.setAAD(aad)

  const plaintextBuf = Buffer.from(JSON.stringify(plain), 'utf-8')
  const encryptedBuf = Buffer.concat([
    cipher.update(plaintextBuf),
    cipher.final(),
  ])
  const authTagBuf = cipher.getAuthTag()

  const iv = ivBuf.toString('hex')
  const authTag = authTagBuf.toString('hex')
  const ciphertext = encryptedBuf.toString('base64')
  const entryHash = computeAuditHmac(
    key,
    seq,
    timestamp,
    prevHash,
    iv,
    authTag,
    ciphertext
  )

  const diskLine: EncryptedAuditDiskLine = {
    seq,
    timestamp,
    alg: 'AES-256-GCM+HMAC-SHA256',
    iv,
    authTag,
    ciphertext,
    prevHash,
    entryHash,
  }

  ensureDataDir()
  fs.appendFileSync(AUDIT_LOG_FILE, JSON.stringify(diskLine) + '\n', 'utf-8')
  return diskLine
}

function verifyAndReadAuditChain(): {
  integrity: {
    valid: boolean
    totalEntries: number
    headHash: string
    algorithm: string
    tamperedAtSeq?: number
  }
  entries: Array<{
    seq: number
    timestamp: string
    prevHash: string
    entryHash: string
    iv: string
    authTag: string
    ciphertextPreview: string
    tampered: boolean
    payload: AuditPayloadPlain | null
  }>
} {
  const key = getOrCreateAuditKey()
  let lines: EncryptedAuditDiskLine[] = []
  try {
    lines = readRawAuditLines()
  } catch {
    return {
      integrity: {
        valid: false,
        totalEntries: 0,
        headHash: GENESIS_HASH,
        algorithm: 'AES-256-GCM + HMAC-SHA256 Chain',
        tamperedAtSeq: 1,
      },
      entries: [],
    }
  }

  let expectedPrevHash = GENESIS_HASH
  let chainValid = true
  let tamperedAtSeq: number | undefined

  const decoded = lines.map((line, idx) => {
    const expectedSeq = idx + 1
    const expectedHmac = computeAuditHmac(
      key,
      line.seq,
      line.timestamp,
      line.prevHash,
      line.iv,
      line.authTag,
      line.ciphertext
    )
    let rowTampered =
      line.seq !== expectedSeq ||
      line.prevHash !== expectedPrevHash ||
      line.entryHash !== expectedHmac

    let payload: AuditPayloadPlain | null = null
    if (!rowTampered) {
      try {
        const decipher = crypto.createDecipheriv(
          'aes-256-gcm',
          key,
          Buffer.from(line.iv, 'hex')
        )
        decipher.setAAD(
          Buffer.from(
            `${line.seq}|${line.timestamp}|${line.prevHash}`,
            'utf-8'
          )
        )
        decipher.setAuthTag(Buffer.from(line.authTag, 'hex'))
        const decBuf = Buffer.concat([
          decipher.update(Buffer.from(line.ciphertext, 'base64')),
          decipher.final(),
        ])
        payload = JSON.parse(decBuf.toString('utf-8')) as AuditPayloadPlain
      } catch {
        rowTampered = true
      }
    }

    if (rowTampered && chainValid) {
      chainValid = false
      tamperedAtSeq = expectedSeq
    }
    expectedPrevHash = line.entryHash

    return {
      seq: line.seq,
      timestamp: line.timestamp,
      prevHash: line.prevHash,
      entryHash: line.entryHash,
      iv: line.iv,
      authTag: line.authTag,
      ciphertextPreview:
        line.ciphertext.length > 64
          ? `${line.ciphertext.slice(0, 64)}...`
          : line.ciphertext,
      tampered: rowTampered,
      payload,
    }
  })

  return {
    integrity: {
      valid: chainValid,
      totalEntries: lines.length,
      headHash: lines.length > 0 ? lines[lines.length - 1].entryHash : GENESIS_HASH,
      algorithm: 'AES-256-GCM + HMAC-SHA256 Chain',
      ...(tamperedAtSeq ? { tamperedAtSeq } : {}),
    },
    entries: decoded.reverse(),
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
  res.end(JSON.stringify(body))
}

function applySecurityHeaders(res: ServerResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
}

function attachSharedStateApi(middlewares: Connect.Server): void {
  // Asegurar migración inicial de PINs a .auth-secrets.json al iniciar
  const bootEnv = readEnvelope()
  ensureAuthSecretsSynced(bootEnv.state)

  middlewares.use(
    (req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
      applySecurityHeaders(res)

      const url = req.url || ''
      const pathname = url.split('?')[0]

      // --- ENDPOINTS DE AUTENTICACIÓN Y RECUPERACIÓN ---
      if (pathname === '/api/auth/public-info' && req.method === 'GET') {
        const env = readEnvelope()
        ensureAuthSecretsSynced(env.state)
        const cfg = (env.state?.config as Record<string, unknown>) || {}
        const queryStr = url.includes('?') ? url.slice(url.indexOf('?') + 1) : ''
        const params = new URLSearchParams(queryStr)
        const targetUid = params.get('user')
        const users = getKnownUsers(env.state)
        const found = targetUid
          ? users.find((u) => u.id === targetUid && u.active !== false)
          : null
        sendJson(res, 200, {
          companyName: String(cfg.companyName || 'ViruPack'),
          location: String(cfg.location || 'Misiones'),
          linkedUser: found
            ? { id: found.id, name: found.name, role: found.role }
            : null,
        })
        return
      }

      if (pathname === '/api/auth/me' && req.method === 'GET') {
        const verified = verifySessionFromRequest(req)
        if (!verified) {
          sendJson(res, 401, { authenticated: false })
          return
        }
        sendJson(res, 200, { authenticated: true, user: verified.user })
        return
      }

      if (pathname === '/api/auth/logout' && req.method === 'POST') {
        clearSessionCookie(res)
        sendJson(res, 200, { ok: true })
        return
      }

      if (pathname === '/api/auth/login' && req.method === 'POST') {
        const ip = getClientIp(req)
        const bucket = `login:${ip}`
        const limit = checkRateLimit(bucket, 5, 5 * 60 * 1000)
        if (limit.blocked) {
          sendJson(res, 429, {
            ok: false,
            error: `Demasiados intentos fallidos. Esperá ${limit.retryAfterSeconds}s antes de reintentar.`,
            retryAfterSeconds: limit.retryAfterSeconds,
          })
          return
        }

        void readJsonBody(req).then((bodyRes) => {
          if (!bodyRes.ok) {
            sendJson(res, bodyRes.status, { ok: false, error: bodyRes.error })
            return
          }
          const payload = (bodyRes.data || {}) as {
            pin?: unknown
            userId?: unknown
          }
          const cleanPin =
            typeof payload.pin === 'string' ? payload.pin.trim() : ''
          const targetUserId =
            typeof payload.userId === 'string' ? payload.userId.trim() : ''

          if (!cleanPin) {
            sendJson(res, 400, { ok: false, error: 'Ingresá tu PIN personal.' })
            return
          }

          const env = readEnvelope()
          const secrets = ensureAuthSecretsSynced(env.state)
          const users = getKnownUsers(env.state).filter(
            (u) => u.active !== false
          )

          let matched: StoredUser | undefined
          if (targetUserId) {
            const candidate = users.find((u) => u.id === targetUserId)
            if (candidate && verifySecret(cleanPin, secrets.users[candidate.id])) {
              matched = candidate
            }
          } else {
            matched = users.find((u) =>
              verifySecret(cleanPin, secrets.users[u.id])
            )
          }

          if (!matched) {
            recordFailedAttempt(bucket, 5, 5 * 60 * 1000)
            sendJson(res, 401, {
              ok: false,
              error: 'PIN incorrecto. Verificá tu clave personal.',
            })
            return
          }

          clearRateLimit(bucket)
          const cleanUser: StoredUser = {
            id: matched.id,
            name: matched.name,
            role: matched.role,
            active: true,
          }
          setSessionCookie(res, cleanUser, secrets.sessionEpoch)
          sendJson(res, 200, { ok: true, user: cleanUser })
        })
        return
      }

      if (pathname === '/api/auth/recover' && req.method === 'POST') {
        const ip = getClientIp(req)
        const bucket = `recover:${ip}`
        const limit = checkRateLimit(bucket, 3, 15 * 60 * 1000)
        if (limit.blocked) {
          sendJson(res, 429, {
            ok: false,
            error: `Límite de intentos alcanzado. Esperá ${limit.retryAfterSeconds}s.`,
          })
          return
        }

        void readJsonBody(req).then((bodyRes) => {
          if (!bodyRes.ok) {
            sendJson(res, bodyRes.status, { ok: false, error: bodyRes.error })
            return
          }
          const payload = (bodyRes.data || {}) as {
            recoveryCode?: unknown
            newPin?: unknown
          }
          const rawCode =
            typeof payload.recoveryCode === 'string'
              ? payload.recoveryCode.trim().toUpperCase()
              : ''
          const newPin =
            typeof payload.newPin === 'string' ? payload.newPin.trim() : ''

          if (!rawCode || newPin.length < 4 || newPin.length > 12) {
            sendJson(res, 400, {
              ok: false,
              error:
                'Ingresá el código de recuperación y un nuevo PIN de 4 a 12 caracteres.',
            })
            return
          }

          const env = readEnvelope()
          const secrets = ensureAuthSecretsSynced(env.state)
          const users = getKnownUsers(env.state)
          const manager = users.find(
            (u) => u.role === 'gerente' && u.active !== false
          )
          if (!manager) {
            sendJson(res, 404, {
              ok: false,
              error: 'No se encontró un perfil de Gerente activo.',
            })
            return
          }

          const codeIdx = secrets.recoveryCodes.findIndex(
            (rc) => !rc.usedAt && verifySecret(rawCode, rc)
          )
          if (codeIdx < 0) {
            recordFailedAttempt(bucket, 3, 15 * 60 * 1000)
            sendJson(res, 401, {
              ok: false,
              error: 'Código de recuperación inválido o ya utilizado.',
            })
            return
          }

          // Verificar que el nuevo PIN no colisione con otro usuario activo
          const collides = users.some(
            (u) =>
              u.id !== manager.id &&
              u.active !== false &&
              verifySecret(newPin, secrets.users[u.id])
          )
          if (collides) {
            sendJson(res, 400, {
              ok: false,
              error: 'Ese PIN ya pertenece a otro perfil. Elegí uno diferente.',
            })
            return
          }

          clearRateLimit(bucket)
          secrets.recoveryCodes[codeIdx].usedAt = new Date().toISOString()
          secrets.users[manager.id] = hashSecret(newPin)
          secrets.sessionEpoch += 1
          writeAuthSecrets(secrets)
          clearSessionCookie(res)

          appendEncryptedAuditEntry({
            action: 'RECUPERACION_PIN_GERENTE',
            entityType: 'Seguridad / Acceso Gerencia',
            entityId: manager.id,
            summary: `Recuperación de PIN de Gerente (${manager.name}) mediante código de respaldo ${secrets.recoveryCodes[codeIdx].id}. Sesiones revocadas.`,
            reason: 'Recuperación de clave de Gerencia con código de un solo uso',
            actorName: manager.name,
            actorRole: 'gerente',
            beforeSnapshot: { sessionEpoch: secrets.sessionEpoch - 1 },
            afterSnapshot: {
              sessionEpoch: secrets.sessionEpoch,
              usedCodeId: secrets.recoveryCodes[codeIdx].id,
            },
          })

          const remainingCodes = secrets.recoveryCodes.filter(
            (rc) => !rc.usedAt
          ).length
          sendJson(res, 200, { ok: true, remainingCodes })
        })
        return
      }

      if (pathname === '/api/auth/recovery-codes/status' && req.method === 'GET') {
        const verified = verifySessionFromRequest(req)
        if (!verified || verified.user.role !== 'gerente') {
          sendJson(res, 403, { error: 'Acceso exclusivo para Gerente.' })
          return
        }
        const env = readEnvelope()
        const secrets = ensureAuthSecretsSynced(env.state)
        const total = secrets.recoveryCodes.length
        const remaining = secrets.recoveryCodes.filter((c) => !c.usedAt).length
        sendJson(res, 200, { total, remaining })
        return
      }

      if (pathname === '/api/auth/recovery-codes' && req.method === 'POST') {
        const verified = verifySessionFromRequest(req)
        if (!verified || verified.user.role !== 'gerente') {
          sendJson(res, 403, { error: 'Acceso exclusivo para Gerente.' })
          return
        }
        const env = readEnvelope()
        const secrets = ensureAuthSecretsSynced(env.state)
        const plainCodes: string[] = []
        const hashedRecords: RecoveryCodeRecord[] = []

        for (let i = 1; i <= 6; i++) {
          const code = generateRecoveryCodeString()
          const sec = hashSecret(code)
          plainCodes.push(code)
          hashedRecords.push({
            id: `RC-${i}`,
            salt: sec.salt,
            hash: sec.hash,
            usedAt: null,
          })
        }

        secrets.recoveryCodes = hashedRecords
        writeAuthSecrets(secrets)

        appendEncryptedAuditEntry({
          action: 'REGENERAR_CODIGOS_RECUPERACION',
          entityType: 'Seguridad / Códigos de Respaldo',
          entityId: verified.user.id,
          summary: `Generación de 6 códigos de recuperación de un solo uso para Gerencia`,
          reason: 'Emisión / renovación de códigos de respaldo por Gerente',
          actorName: verified.user.name,
          actorRole: verified.user.role,
          beforeSnapshot: null,
          afterSnapshot: { count: 6 },
        })

        sendJson(res, 200, { ok: true, codes: plainCodes })
        return
      }

      if (pathname === '/api/auth/users' && req.method === 'POST') {
        const verified = verifySessionFromRequest(req)
        if (!verified || verified.user.role !== 'gerente') {
          sendJson(res, 403, { error: 'Acceso exclusivo para Gerente.' })
          return
        }
        void readJsonBody(req).then((bodyRes) => {
          if (!bodyRes.ok) {
            sendJson(res, bodyRes.status, { ok: false, error: bodyRes.error })
            return
          }
          const payload = (bodyRes.data || {}) as {
            name?: unknown
            role?: unknown
            pin?: unknown
          }
          const cleanName =
            typeof payload.name === 'string' ? payload.name.trim() : ''
          const role = payload.role
          const cleanPin =
            typeof payload.pin === 'string' ? payload.pin.trim() : ''

          if (
            !cleanName ||
            (role !== 'operario' &&
              role !== 'supervisor' &&
              role !== 'gerente' &&
              role !== 'admin_tecnico') ||
            cleanPin.length < 4 ||
            cleanPin.length > 12
          ) {
            sendJson(res, 400, {
              ok: false,
              error: 'Completá nombre, rol válido y PIN (4 a 12 caracteres).',
            })
            return
          }

          const env = readEnvelope()
          const secrets = ensureAuthSecretsSynced(env.state)
          const currentUsers = getKnownUsers(env.state)

          const duplicatePin = currentUsers.some(
            (u) => u.active !== false && verifySecret(cleanPin, secrets.users[u.id])
          )
          if (duplicatePin) {
            sendJson(res, 400, {
              ok: false,
              error: 'Ese PIN ya está asignado a otro perfil. Usá un PIN único.',
            })
            return
          }

          const newUser: StoredUser = {
            id: 'usr-' + Date.now(),
            name: cleanName,
            role,
            active: true,
          }
          secrets.users[newUser.id] = hashSecret(cleanPin)
          writeAuthSecrets(secrets)

          const baseState: Record<string, unknown> = env.state
            ? { ...env.state }
            : { users: [...currentUsers] }
          const nextUsers = [
            ...currentUsers.map((u) => ({
              id: u.id,
              name: u.name,
              role: u.role,
              active: u.active !== false,
            })),
            newUser,
          ]
          baseState.users = nextUsers

          const nextEnv: PersistedEnvelope = {
            revision: env.revision + 1,
            updatedAt: Date.now(),
            clearedAt: env.clearedAt,
            state: baseState,
          }
          writeEnvelope(nextEnv)
          sendJson(res, 201, { ok: true, user: newUser })
        })
        return
      }

      if (pathname === '/api/auth/users/pin' && req.method === 'POST') {
        const verified = verifySessionFromRequest(req)
        if (!verified || verified.user.role !== 'gerente') {
          sendJson(res, 403, { error: 'Acceso exclusivo para Gerente.' })
          return
        }
        void readJsonBody(req).then((bodyRes) => {
          if (!bodyRes.ok) {
            sendJson(res, bodyRes.status, { ok: false, error: bodyRes.error })
            return
          }
          const payload = (bodyRes.data || {}) as {
            userId?: unknown
            newPin?: unknown
          }
          const userId =
            typeof payload.userId === 'string' ? payload.userId.trim() : ''
          const newPin =
            typeof payload.newPin === 'string' ? payload.newPin.trim() : ''

          if (!userId || newPin.length < 4 || newPin.length > 12) {
            sendJson(res, 400, {
              ok: false,
              error: 'Indicá un usuario válido y un PIN de 4 a 12 caracteres.',
            })
            return
          }

          const env = readEnvelope()
          const secrets = ensureAuthSecretsSynced(env.state)
          const users = getKnownUsers(env.state)
          const target = users.find((u) => u.id === userId)
          if (!target) {
            sendJson(res, 404, { ok: false, error: 'Usuario no encontrado.' })
            return
          }

          const duplicatePin = users.some(
            (u) =>
              u.id !== userId &&
              u.active !== false &&
              verifySecret(newPin, secrets.users[u.id])
          )
          if (duplicatePin) {
            sendJson(res, 400, {
              ok: false,
              error: 'Ese PIN ya está asignado a otro perfil.',
            })
            return
          }

          secrets.users[userId] = hashSecret(newPin)
          if (target.role === 'gerente') {
            secrets.sessionEpoch += 1
          }
          writeAuthSecrets(secrets)

          if (target.role === 'gerente') {
            setSessionCookie(res, verified.user, secrets.sessionEpoch)
            appendEncryptedAuditEntry({
              action: 'EDITAR',
              entityType: 'Seguridad / PIN Gerencia',
              entityId: userId,
              summary: `Actualización de PIN del perfil Gerente (${target.name})`,
              reason: 'Cambio de clave desde Ajustes de Gerencia',
              actorName: verified.user.name,
              actorRole: verified.user.role,
              beforeSnapshot: null,
              afterSnapshot: { sessionEpoch: secrets.sessionEpoch },
            })
          }

          sendJson(res, 200, { ok: true })
        })
        return
      }

      if (pathname === '/api/auth/users/remove' && req.method === 'POST') {
        const verified = verifySessionFromRequest(req)
        if (!verified || verified.user.role !== 'gerente') {
          sendJson(res, 403, { error: 'Acceso exclusivo para Gerente.' })
          return
        }
        void readJsonBody(req).then((bodyRes) => {
          if (!bodyRes.ok) {
            sendJson(res, bodyRes.status, { ok: false, error: bodyRes.error })
            return
          }
          const payload = (bodyRes.data || {}) as { userId?: unknown }
          const userId =
            typeof payload.userId === 'string' ? payload.userId.trim() : ''
          if (!userId || userId === verified.user.id) {
            sendJson(res, 400, {
              ok: false,
              error: 'No podés eliminar tu propio perfil activo.',
            })
            return
          }

          const env = readEnvelope()
          const secrets = ensureAuthSecretsSynced(env.state)
          const users = getKnownUsers(env.state)
          const nextUsers = users.filter((u) => u.id !== userId)
          delete secrets.users[userId]
          writeAuthSecrets(secrets)

          if (env.state) {
            writeEnvelope({
              revision: env.revision + 1,
              updatedAt: Date.now(),
              clearedAt: env.clearedAt,
              state: { ...env.state, users: nextUsers },
            })
          }
          sendJson(res, 200, { ok: true })
        })
        return
      }

      if (pathname === '/api/auth/switch-profile' && req.method === 'POST') {
        const verified = verifySessionFromRequest(req)
        if (!verified || verified.user.role !== 'gerente') {
          sendJson(res, 403, {
            ok: false,
            error: 'Solo Gerencia puede cambiar de vista de perfil.',
          })
          return
        }
        void readJsonBody(req).then((bodyRes) => {
          if (!bodyRes.ok) {
            sendJson(res, bodyRes.status, { ok: false, error: bodyRes.error })
            return
          }
          const payload = (bodyRes.data || {}) as { userId?: unknown }
          const targetId =
            typeof payload.userId === 'string' ? payload.userId.trim() : ''
          const env = readEnvelope()
          const secrets = ensureAuthSecretsSynced(env.state)
          const users = getKnownUsers(env.state)
          const target = users.find(
            (u) => u.id === targetId && u.active !== false
          )
          if (!target) {
            sendJson(res, 404, { ok: false, error: 'Perfil no encontrado.' })
            return
          }
          const cleanTarget: StoredUser = {
            id: target.id,
            name: target.name,
            role: target.role,
            active: true,
          }
          setSessionCookie(res, cleanTarget, secrets.sessionEpoch)
          sendJson(res, 200, { ok: true, user: cleanTarget })
        })
        return
      }

      if (pathname === '/api/auth/users/toggle' && req.method === 'POST') {
        const verified = verifySessionFromRequest(req)
        if (!verified || verified.user.role !== 'gerente') {
          sendJson(res, 403, { error: 'Acceso exclusivo para Gerente.' })
          return
        }
        void readJsonBody(req).then((bodyRes) => {
          if (!bodyRes.ok) {
            sendJson(res, bodyRes.status, { ok: false, error: bodyRes.error })
            return
          }
          const payload = (bodyRes.data || {}) as {
            userId?: unknown
            active?: unknown
          }
          const userId =
            typeof payload.userId === 'string' ? payload.userId.trim() : ''
          const active = Boolean(payload.active)
          if (!userId || userId === verified.user.id) {
            sendJson(res, 400, {
              ok: false,
              error: 'No podés desactivar tu propio perfil activo.',
            })
            return
          }
          const env = readEnvelope()
          const users = getKnownUsers(env.state)
          const target = users.find((u) => u.id === userId)
          if (!target) {
            sendJson(res, 404, { ok: false, error: 'Usuario no encontrado.' })
            return
          }
          const nextUsers = users.map((u) =>
            u.id === userId
              ? {
                  id: u.id,
                  name: u.name,
                  role: u.role,
                  active,
                }
              : {
                  id: u.id,
                  name: u.name,
                  role: u.role,
                  active: u.active !== false,
                }
          )
          const baseState: Record<string, unknown> = env.state
            ? { ...env.state }
            : {}
          baseState.users = nextUsers
          writeEnvelope({
            revision: env.revision + 1,
            updatedAt: Date.now(),
            clearedAt: env.clearedAt,
            state: baseState,
          })
          sendJson(res, 200, { ok: true, active })
        })
        return
      }

      // --- ENDPOINT TÉCNICO DE SALUD DEL SISTEMA (SIN DATOS FINANCIEROS NI PAYLOADS) ---
      if (pathname === '/api/system/health' && req.method === 'GET') {
        const verified = verifySessionFromRequest(req)
        if (!verified) {
          sendJson(res, 401, { error: 'Autenticación requerida.' })
          return
        }
        if (
          verified.user.role !== 'gerente' &&
          verified.user.role !== 'admin_tecnico'
        ) {
          sendJson(res, 403, { error: 'Acceso restringido a Gerencia / Admin Técnico.' })
          return
        }
        const env = readEnvelope()
        const secrets = ensureAuthSecretsSynced(env.state)
        const users = getKnownUsers(env.state)
        const usersByRole: Record<
          StoredUser['role'],
          { total: number; active: number }
        > = {
          operario: { total: 0, active: 0 },
          supervisor: { total: 0, active: 0 },
          gerente: { total: 0, active: 0 },
          admin_tecnico: { total: 0, active: 0 },
        }
        for (const u of users) {
          const bucket = usersByRole[u.role]
          if (bucket) {
            bucket.total += 1
            if (u.active !== false) bucket.active += 1
          }
        }
        const stateFileBytes = fs.existsSync(STATE_FILE)
          ? fs.statSync(STATE_FILE).size
          : 0
        const auditLogBytes = fs.existsSync(AUDIT_LOG_FILE)
          ? fs.statSync(AUDIT_LOG_FILE).size
          : 0
        const auditCheck = verifyAndReadAuditChain()
        sendJson(res, 200, {
          checkedAt: new Date().toISOString(),
          revision: env.revision,
          updatedAt: env.updatedAt,
          storage: {
            stateFileBytes,
            auditLogBytes,
            authSecretsConfigured: fs.existsSync(AUTH_SECRETS_FILE),
          },
          auditIntegrity: auditCheck.integrity,
          usersByRole,
          recoveryCodes: {
            total: secrets.recoveryCodes.length,
            remaining: secrets.recoveryCodes.filter((c) => !c.usedAt).length,
          },
        })
        return
      }

      // --- ENDPOINTS DE AUDITORÍA CIFRADA (EXCLUSIVO GERENTE) ---
      if (pathname === '/api/audit/raw' && req.method === 'GET') {
        const verified = verifySessionFromRequest(req)
        if (!verified) {
          sendJson(res, 401, { error: 'Autenticación requerida.' })
          return
        }
        if (verified.user.role !== 'gerente') {
          sendJson(res, 403, {
            error: 'Acceso denegado: la auditoría cifrada es exclusiva de Gerencia.',
          })
          return
        }
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="virupak-audit-cifrado-${new Date().toISOString().slice(0, 10)}.enc.jsonl"`
        )
        const rawContent = fs.existsSync(AUDIT_LOG_FILE)
          ? fs.readFileSync(AUDIT_LOG_FILE, 'utf-8')
          : ''
        res.statusCode = 200
        res.end(rawContent)
        return
      }

      if (pathname.startsWith('/api/audit')) {
        const verified = verifySessionFromRequest(req)
        if (!verified) {
          sendJson(res, 401, { error: 'Autenticación requerida.' })
          return
        }
        if (verified.user.role !== 'gerente') {
          sendJson(res, 403, {
            error: 'Acceso denegado: la auditoría cifrada es exclusiva de Gerencia.',
          })
          return
        }

        if (req.method === 'GET') {
          const result = verifyAndReadAuditChain()
          sendJson(res, 200, result)
          return
        }

        if (req.method === 'POST') {
          void readJsonBody(req).then((bodyRes) => {
            if (!bodyRes.ok) {
              sendJson(res, bodyRes.status, { error: bodyRes.error })
              return
            }
            try {
              const incoming = (bodyRes.data || {}) as Partial<AuditPayloadPlain>
              if (!incoming.action || !incoming.entityType || !incoming.summary) {
                sendJson(res, 400, { error: 'Invalid audit payload' })
                return
              }
              const saved = appendEncryptedAuditEntry({
                action: incoming.action,
                entityType: incoming.entityType,
                entityId: String(incoming.entityId || ''),
                summary: String(incoming.summary),
                reason: String(incoming.reason || 'Acción autorizada por Gerencia'),
                actorName: verified.user.name,
                actorRole: verified.user.role,
                beforeSnapshot: incoming.beforeSnapshot ?? null,
                afterSnapshot: incoming.afterSnapshot ?? null,
              })
              sendJson(res, 201, {
                ok: true,
                seq: saved.seq,
                entryHash: saved.entryHash,
                timestamp: saved.timestamp,
              })
            } catch {
              sendJson(res, 500, { error: 'Failed to append encrypted audit log' })
            }
          })
          return
        }

        // Estrictamente append-only: prohibido DELETE / PUT / PATCH
        sendJson(res, 403, {
          error:
            'El registro de auditoría cifrado es inviolable (solo lectura / append-only).',
        })
        return
      }

      // --- ENDPOINT DE ESTADO SINCRONIZADO (CON RBAC Y VALIDACIONES) ---
      if (!pathname.startsWith('/api/state')) {
        next()
        return
      }

      const verified = verifySessionFromRequest(req)
      if (!verified) {
        sendJson(res, 401, { error: 'Sesión requerida para acceder al estado.' })
        return
      }

      if (req.method === 'GET') {
        const env = readEnvelope()
        ensureAuthSecretsSynced(env.state)
        sendJson(res, 200, {
          ...env,
          state: sanitizeStateForRole(env.state, verified.user.role),
        })
        return
      }

      if (req.method === 'POST') {
        if (verified.user.role === 'admin_tecnico') {
          sendJson(res, 403, {
            error:
              'El perfil Admin Técnico (Creador) es estrictamente de solo lectura.',
          })
          return
        }
        void readJsonBody(req).then((bodyRes) => {
          if (!bodyRes.ok) {
            sendJson(res, bodyRes.status, { error: bodyRes.error })
            return
          }
          try {
            const payload = (bodyRes.data || {}) as {
              baseRevision?: number
              forceReplace?: boolean
              markCleared?: boolean
              state?: Record<string, unknown>
            }
            if (!payload.state || typeof payload.state !== 'object') {
              sendJson(res, 400, { error: 'Invalid state payload' })
              return
            }

            if (
              verified.user.role !== 'gerente' &&
              (payload.forceReplace || payload.markCleared)
            ) {
              sendJson(res, 403, {
                error: 'Solo Gerencia puede reemplazar o vaciar el estado del sistema.',
              })
              return
            }

            const current = readEnvelope()
            const baseRev = Number(payload.baseRevision) || 0
            const shouldMerge =
              !payload.forceReplace &&
              current.state !== null &&
              baseRev < current.revision

            let nextState = shouldMerge
              ? mergeStates(payload.state, current.state)
              : { ...payload.state }

            // Preservar usuarios existentes si se vacía el sistema para no perder accesos
            if (payload.markCleared && current.state?.users) {
              nextState.users = current.state.users
            }

            // Si no es Gerente, blindar colecciones financieras, usuarios y configuración
            // (aunque aún no existan en current.state, impedir que un rol inferior las inyecte)
            if (verified.user.role !== 'gerente') {
              for (const protectedKey of PROTECTED_FINANCE_KEYS) {
                if (current.state && current.state[protectedKey] !== undefined) {
                  nextState[protectedKey] = current.state[protectedKey]
                } else if (
                  protectedKey === 'treasuryAccounts' ||
                  protectedKey === 'treasuryMovements' ||
                  protectedKey === 'clientPayments' ||
                  protectedKey === 'resalePurchases' ||
                  protectedKey === 'invoices' ||
                  protectedKey === 'afipPeriods' ||
                  protectedKey === 'expenses' ||
                  protectedKey === 'paymentReceipts'
                ) {
                  nextState[protectedKey] = []
                } else if (protectedKey === 'users') {
                  nextState.users = getKnownUsers(current.state)
                } else if (protectedKey === 'config' && current.state?.config) {
                  nextState.config = current.state.config
                }
              }
            }

            // Validar invariantes contables y de reventa si es Gerente
            if (verified.user.role === 'gerente') {
              const errMsg = validateFinancialInvariants(
                nextState,
                current.state,
                Boolean(payload.markCleared)
              )
              if (errMsg) {
                sendJson(res, 400, { error: errMsg })
                return
              }
            }

            nextState = stripSecretsFromState(nextState)

            const now = Date.now()
            const nextEnv: PersistedEnvelope = {
              revision: current.revision + 1,
              updatedAt: now,
              clearedAt: payload.markCleared ? now : current.clearedAt,
              state: nextState,
            }
            writeEnvelope(nextEnv)
            sendJson(res, 200, {
              ...nextEnv,
              state: sanitizeStateForRole(nextEnv.state, verified.user.role),
            })
          } catch {
            sendJson(res, 500, { error: 'Failed to persist state' })
          }
        })
        return
      }

      sendJson(res, 405, { error: 'Method not allowed' })
    }
  )
}

// https://vite.dev/config/
export default defineConfig({
  server: {
    host: true,
    allowedHosts: true,
    headers: {
      'Cache-Control': 'no-store',
    },
  },
  preview: {
    port: 5173,
    strictPort: true,
    host: true,
    allowedHosts: true,
    headers: {
      'Cache-Control': 'no-store',
    },
  },
  plugins: [
    {
      name: 'shared-state-sync-api',
      configureServer(server) {
        attachSharedStateApi(server.middlewares)
      },
      configurePreviewServer(server) {
        attachSharedStateApi(server.middlewares)
      },
    },
    {
      name: 'dev-unregister-stale-pwa-sw',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url === '/sw.js' || req.url?.startsWith('/sw.js?')) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8')
            res.setHeader('Cache-Control', 'no-store')
            res.end(`
              self.addEventListener('install', () => self.skipWaiting());
              self.addEventListener('activate', (event) => {
                event.waitUntil(
                  caches.keys()
                    .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
                    .then(() => self.registration.unregister())
                    .then(() => self.clients.matchAll({ type: 'window' }))
                    .then((clients) => {
                      clients.forEach((client) => client.navigate(client.url));
                    })
                );
              });
            `)
            return
          }
          next()
        })
      },
    },
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['pwa-icon.svg'],
      manifest: {
        name: 'VirutaControl Misiones',
        short_name: 'VirutaControl',
        description:
          'Control de galpón, prensa hidráulica, termosellado, estiba en pallets y rendimientos para viruta prensada.',
        theme_color: '#1b4332',
        background_color: '#f5f3ee',
        display: 'standalone',
        orientation: 'any',
        lang: 'es-AR',
        start_url: '/',
        icons: [
          {
            src: 'pwa-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json}'],
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
})
