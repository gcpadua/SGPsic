const MAGIC_PREFIX = 'SGPSIC_ENC_V1\n'
const MAGIC_BYTES = new TextEncoder().encode(MAGIC_PREFIX)
const PBKDF2_ITERATIONS = 100000
const GOOGLE_KEY_DOMAIN_SALT = 'sgpsic-google-identity-v1:'

function bytesToBase64(bytes) {
  let binary = ''
  const len = bytes.byteLength
  for (let i = 0; i < len; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

function base64ToBytes(base64) {
  const binary = atob(base64)
  const len = binary.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export function isEncryptedBinary(binary) {
  if (!binary || binary.byteLength < MAGIC_BYTES.byteLength + 4) {
    return false
  }
  const view = binary instanceof Uint8Array ? binary : new Uint8Array(binary)
  for (let i = 0; i < MAGIC_BYTES.byteLength; i += 1) {
    if (view[i] !== MAGIC_BYTES[i]) {
      return false
    }
  }
  return true
}

export function parseEncryptedEnvelope(binary) {
  const view = binary instanceof Uint8Array ? binary : new Uint8Array(binary)
  if (!isEncryptedBinary(view)) {
    throw new Error('O arquivo não está no formato criptografado do SGPsic.')
  }

  const offset = MAGIC_BYTES.byteLength
  const dataView = new DataView(view.buffer, view.byteOffset + offset, 4)
  const headerLength = dataView.getUint32(0, false)
  const headerStart = offset + 4
  const headerEnd = headerStart + headerLength

  if (headerEnd > view.byteLength) {
    throw new Error('Cabeçalho de criptografia corrompido.')
  }

  const headerBytes = view.subarray(headerStart, headerEnd)
  const headerJson = new TextDecoder().decode(headerBytes)
  const header = JSON.parse(headerJson)
  const ciphertext = view.subarray(headerEnd)

  return { header, ciphertext }
}

export function readEnvelopeHeader(binary) {
  if (!isEncryptedBinary(binary)) return null
  try {
    return parseEncryptedEnvelope(binary).header
  } catch {
    return null
  }
}

export async function sha256Hex(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export async function deriveGoogleSecretFromId(googleUserId) {
  if (!googleUserId) {
    throw new Error('Identificador do usuário Google ausente.')
  }
  return sha256Hex(`${GOOGLE_KEY_DOMAIN_SALT}${String(googleUserId).trim()}`)
}

export function generateRecoveryPassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const randomValues = new Uint8Array(12)
  crypto.getRandomValues(randomValues)
  const chars = Array.from(randomValues, (v) => alphabet[v % alphabet.length])
  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`
}

export function generateDekBytes() {
  const dek = new Uint8Array(32)
  crypto.getRandomValues(dek)
  return dek
}

async function deriveKek(secret, saltBytes) {
  const secretBytes = new TextEncoder().encode(String(secret))
  const baseKey = await crypto.subtle.importKey('raw', secretBytes, 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

export async function createKeySlot(dekBytes, secret, extraMeta = {}) {
  const salt = new Uint8Array(16)
  const iv = new Uint8Array(12)
  crypto.getRandomValues(salt)
  crypto.getRandomValues(iv)

  const kek = await deriveKek(secret, salt)
  const wrappedBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, kek, dekBytes)

  return {
    ...extraMeta,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    wrappedDek: bytesToBase64(new Uint8Array(wrappedBuffer)),
  }
}

export async function unwrapKeySlot(slot, secret) {
  if (!slot || !slot.salt || !slot.iv || !slot.wrappedDek) {
    throw new Error('Chave de criptografia não disponível para este método.')
  }

  const salt = base64ToBytes(slot.salt)
  const iv = base64ToBytes(slot.iv)
  const wrappedDek = base64ToBytes(slot.wrappedDek)

  const kek = await deriveKek(secret, salt)
  try {
    const rawBuffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, kek, wrappedDek)
    return new Uint8Array(rawBuffer)
  } catch {
    throw new Error('Senha ou chave de desbloqueio incorreta.')
  }
}

export async function encryptDatabaseBinary(plainBinary, dekBytes, slots, summaryMeta = {}) {
  const iv = new Uint8Array(12)
  crypto.getRandomValues(iv)

  const cryptoKey = await crypto.subtle.importKey('raw', dekBytes, { name: 'AES-GCM' }, false, [
    'encrypt',
  ])

  const plainView = plainBinary instanceof Uint8Array ? plainBinary : new Uint8Array(plainBinary)
  const encryptedBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, plainView)
  const ciphertext = new Uint8Array(encryptedBuffer)

  const headerObj = {
    version: 1,
    iv: bytesToBase64(iv),
    passwordSlot: slots.passwordSlot || null,
    googleSlot: slots.googleSlot || null,
    summary: summaryMeta || null,
  }

  const headerBytes = new TextEncoder().encode(JSON.stringify(headerObj))
  const totalLength = MAGIC_BYTES.byteLength + 4 + headerBytes.byteLength + ciphertext.byteLength
  const result = new Uint8Array(totalLength)

  result.set(MAGIC_BYTES, 0)
  const lengthView = new DataView(result.buffer, MAGIC_BYTES.byteLength, 4)
  lengthView.setUint32(0, headerBytes.byteLength, false)
  result.set(headerBytes, MAGIC_BYTES.byteLength + 4)
  result.set(ciphertext, MAGIC_BYTES.byteLength + 4 + headerBytes.byteLength)

  return result
}

export async function decryptDatabaseBinary(encryptedBinary, dekBytes) {
  const { header, ciphertext } = parseEncryptedEnvelope(encryptedBinary)
  const iv = base64ToBytes(header.iv)

  const cryptoKey = await crypto.subtle.importKey('raw', dekBytes, { name: 'AES-GCM' }, false, [
    'decrypt',
  ])

  try {
    const plainBuffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, cryptoKey, ciphertext)
    return new Uint8Array(plainBuffer)
  } catch {
    throw new Error('Não foi possível descriptografar o banco de dados.')
  }
}
