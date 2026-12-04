// Membuat admin pertama. Pakai: ADMIN_EMAIL=... ADMIN_NAME=... [ADMIN_PASSWORD=...] npm run seed:admin
// Tanpa ADMIN_PASSWORD, kata sandi acak ditulis ke data/admin-credentials.txt (jangan di-commit).
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { openDb } from '../src/db.js';
import { createUser } from '../src/auth.js';
const { ADMIN_EMAIL, ADMIN_NAME = 'Admin', ADMIN_PASSWORD, DATABASE_URL } = process.env;
if (!ADMIN_EMAIL || !DATABASE_URL) {
    console.error('Set ADMIN_EMAIL dan DATABASE_URL');
    process.exit(1);
}
const db = await openDb(DATABASE_URL);
const password = ADMIN_PASSWORD ?? randomBytes(12).toString('base64url');
if (password.length < 8) {
    console.error('ADMIN_PASSWORD minimal 8 karakter');
    process.exit(1);
}
const user = await createUser(db, { name: ADMIN_NAME, email: ADMIN_EMAIL, password, role: 'admin' });
if (!ADMIN_PASSWORD) {
    mkdirSync('data', { recursive: true });
    const file = 'data/admin-credentials.txt';
    writeFileSync(file, `email: ${user.email}\npassword: ${password}\n`, { mode: 0o600 });
    console.log(`Admin ${user.email} dibuat. Kata sandi di ${file}`);
}
else {
    console.log(`Admin ${user.email} dibuat.`);
}
await db.close();
