import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.join(DATA_DIR, 'app-state.json');
const AUTH_SECRETS_FILE = path.join(DATA_DIR, '.auth-secrets.json');
const AUDIT_LOG_FILE = path.join(DATA_DIR, 'audit-log.enc.jsonl');
const AUDIT_KEY_FILE = path.join(DATA_DIR, '.audit-secret.key');
const GENESIS_HASH =
  '0000000000000000000000000000000000000000000000000000000000000000';

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function hashSecret(value) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(value, salt, 64).toString('hex');
  return { salt, hash };
}

function verifySecret(value, record) {
  if (!record || !record.salt || !record.hash) return false;
  const derived = crypto.scryptSync(value, record.salt, 64);
  const expected = Buffer.from(record.hash, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function getAuditKey() {
  if (process.env.VIRUTA_AUDIT_KEY) {
    return crypto.createHash('sha256').update(process.env.VIRUTA_AUDIT_KEY).digest();
  }
  ensureDataDir();
  if (fs.existsSync(AUDIT_KEY_FILE)) {
    const hex = fs.readFileSync(AUDIT_KEY_FILE, 'utf-8').trim();
    if (hex.length === 64) return Buffer.from(hex, 'hex');
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(AUDIT_KEY_FILE, generated.toString('hex'), {
    encoding: 'utf-8',
    mode: 0o600,
  });
  return generated;
}

function appendAudit(plain) {
  const key = getAuditKey();
  const lines = fs.existsSync(AUDIT_LOG_FILE)
    ? fs
        .readFileSync(AUDIT_LOG_FILE, 'utf-8')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : [];
  const last = lines[lines.length - 1];
  const seq = last ? last.seq + 1 : 1;
  const prevHash = last ? last.entryHash : GENESIS_HASH;
  const timestamp = new Date().toISOString();

  const ivBuf = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, ivBuf);
  cipher.setAAD(Buffer.from(`${seq}|${timestamp}|${prevHash}`, 'utf-8'));
  const encBuf = Buffer.concat([
    cipher.update(Buffer.from(JSON.stringify(plain), 'utf-8')),
    cipher.final(),
  ]);
  const authTagBuf = cipher.getAuthTag();
  const iv = ivBuf.toString('hex');
  const authTag = authTagBuf.toString('hex');
  const ciphertext = encBuf.toString('base64');

  const entryHash = crypto
    .createHmac('sha256', key)
    .update(`${seq}|${timestamp}|${prevHash}|${iv}|${authTag}|${ciphertext}`)
    .digest('hex');

  const line = {
    seq,
    timestamp,
    alg: 'AES-256-GCM+HMAC-SHA256',
    iv,
    authTag,
    ciphertext,
    prevHash,
    entryHash,
  };
  fs.appendFileSync(AUDIT_LOG_FILE, JSON.stringify(line) + '\n', 'utf-8');
  return seq;
}

async function main() {
  ensureDataDir();
  const args = process.argv.slice(2);
  const pinFlagIdx = args.indexOf('--pin');
  let newPin = pinFlagIdx >= 0 ? String(args[pinFlagIdx + 1] || '').trim() : '';

  if (!newPin) {
    const rl = readline.createInterface({ input, output });
    console.log('\n=== ViruPack — Rescate Local de PIN de Gerencia (Break-Glass) ===');
    newPin = (await rl.question('Ingresá el nuevo PIN de Gerente (4 a 12 caracteres): ')).trim();
    const confirmPin = (await rl.question('Confirmá el nuevo PIN: ')).trim();
    rl.close();
    if (newPin !== confirmPin) {
      console.error('Error: los PINs no coinciden.');
      process.exit(1);
    }
  }

  if (newPin.length < 4 || newPin.length > 12) {
    console.error('Error: el PIN debe tener entre 4 y 12 caracteres.');
    process.exit(1);
  }

  let users = [{ id: 'usr-ger1', name: 'Gerente', role: 'gerente', active: true }];
  if (fs.existsSync(STATE_FILE)) {
    try {
      const env = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
      if (Array.isArray(env?.state?.users) && env.state.users.length > 0) {
        users = env.state.users;
      }
    } catch {
      // fallback default manager
    }
  }

  const manager = users.find((u) => u.role === 'gerente' && u.active !== false);
  if (!manager) {
    console.error('Error: no se encontró ningún usuario con rol gerente activo.');
    process.exit(1);
  }

  const secrets = fs.existsSync(AUTH_SECRETS_FILE)
    ? JSON.parse(fs.readFileSync(AUTH_SECRETS_FILE, 'utf-8'))
    : { sessionEpoch: 1, users: {}, recoveryCodes: [] };

  const collides = users.some(
    (u) =>
      u.id !== manager.id &&
      u.active !== false &&
      verifySecret(newPin, secrets.users?.[u.id])
  );
  if (collides) {
    console.error('Error: ese PIN ya pertenece a otro perfil. Elegí otro diferente.');
    process.exit(1);
  }

  secrets.users = secrets.users || {};
  secrets.users[manager.id] = hashSecret(newPin);
  secrets.sessionEpoch = (Number(secrets.sessionEpoch) || 1) + 1;
  secrets.updatedAt = new Date().toISOString();

  fs.writeFileSync(AUTH_SECRETS_FILE, JSON.stringify(secrets, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });

  const auditSeq = appendAudit({
    action: 'RECUPERACION_PIN_GERENTE',
    entityType: 'Seguridad / Break-Glass Local',
    entityId: manager.id,
    summary: `Rescate local de PIN de Gerente (${manager.name}) desde consola del servidor. Sesiones revocadas.`,
    reason: 'Ejecución local de npm run reset-manager-pin',
    actorName: 'Consola Servidor (Break-Glass)',
    actorRole: 'gerente',
    beforeSnapshot: { sessionEpoch: secrets.sessionEpoch - 1 },
    afterSnapshot: { sessionEpoch: secrets.sessionEpoch },
  });

  console.log(`\nPIN actualizado para ${manager.name} (${manager.id}).`);
  console.log(`Todas las sesiones abiertas fueron revocadas (epoch ${secrets.sessionEpoch}).`);
  console.log(`Evento registrado en auditoría cifrada (#${auditSeq}).\n`);
}

main().catch((err) => {
  console.error('Error ejecutando rescate:', err);
  process.exit(1);
});
