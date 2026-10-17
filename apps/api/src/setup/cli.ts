import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { ZodError } from 'zod';
import { createUserSchema, isValidGstin, type StateCode } from '@ims/shared';
import { connectDatabase, disconnectDatabase } from '../db/connect.js';
import { SettingsModel, UserModel } from '../models/index.js';
import { createUser } from '../modules/users/service.js';

/**
 * Prepares an empty database for a real shop: the shop's details and the first admin account.
 * Unlike the seed, it adds no demo data, and it never changes anything that already exists.
 */
const USAGE = `Usage: npm run setup -- --shop-name "..." --gstin 29ABCDE1234F1Z5 --admin-name "..." --admin-email owner@example.com
       (Docker: docker compose exec api node apps/api/dist/setup.js --shop-name ...)

  --shop-name    Name printed on invoices.
  --legal-name   Registered business name, if different (optional).
  --gstin        The shop's GSTIN; its first two digits set the state for GST.
  --admin-name   The owner's name.
  --admin-email  The owner's sign-in email.

The admin password comes from the ADMIN_PASSWORD environment variable; without it a random one
is made and printed once. Change it after signing in (Account page).`;

async function main() {
  const { values } = parseArgs({
    options: {
      'shop-name': { type: 'string' },
      'legal-name': { type: 'string' },
      gstin: { type: 'string' },
      'admin-name': { type: 'string' },
      'admin-email': { type: 'string' },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  if (values.help) {
    console.log(USAGE);
    return;
  }
  const gstin = values.gstin?.trim().toUpperCase();
  const missing = ['shop-name', 'gstin', 'admin-name', 'admin-email'].filter(
    (k) => !values[k as keyof typeof values],
  );
  if (missing.length > 0)
    throw new Error(`Missing ${missing.map((m) => `--${m}`).join(', ')}\n\n${USAGE}`);
  if (!isValidGstin(gstin!)) throw new Error(`${gstin} is not a valid GSTIN (check the digits)`);

  const generated = !process.env.ADMIN_PASSWORD;
  const admin = createUserSchema.parse({
    name: values['admin-name'],
    email: values['admin-email'],
    role: 'admin',
    password: process.env.ADMIN_PASSWORD ?? `${randomBytes(9).toString('base64url')}A1!`,
  });

  await connectDatabase();
  try {
    if (await SettingsModel.exists({})) {
      console.log('Shop settings already exist: left unchanged.');
    } else {
      await SettingsModel.create({
        shopName: values['shop-name'],
        ...(values['legal-name'] && { legalName: values['legal-name'] }),
        gstin,
        stateCode: gstin!.slice(0, 2) as StateCode,
      });
      console.log(`Shop settings saved for ${values['shop-name']} (GSTIN ${gstin}).`);
    }

    if (await UserModel.exists({ role: 'admin' })) {
      console.log('An admin account already exists: no new account made.');
    } else {
      await createUser(admin);
      console.log(`Admin account created: ${admin.email}`);
      if (generated) {
        console.log(`Password (shown once, change it after signing in): ${admin.password}`);
      }
    }
  } finally {
    await disconnectDatabase();
  }
}

main().catch((err: unknown) => {
  console.error(
    err instanceof ZodError
      ? err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n')
      : err instanceof Error
        ? err.message
        : err,
  );
  process.exit(1);
});
