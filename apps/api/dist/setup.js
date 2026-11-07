import {
  createUser
} from "./chunk-6W4JNHHZ.js";
import {
  SettingsModel,
  UserModel,
  connectDatabase,
  createUserSchema,
  disconnectDatabase,
  isValidGstin
} from "./chunk-ZBLRYGIF.js";

// src/setup/cli.ts
import { randomBytes } from "crypto";
import { parseArgs } from "util";
import { ZodError } from "zod";
var USAGE = `Usage: npm run setup -- --shop-name "..." --gstin 29ABCDE1234F1Z5 --admin-name "..." --admin-email owner@example.com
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
      "shop-name": { type: "string" },
      "legal-name": { type: "string" },
      gstin: { type: "string" },
      "admin-name": { type: "string" },
      "admin-email": { type: "string" },
      help: { type: "boolean", short: "h", default: false }
    }
  });
  if (values.help) {
    console.log(USAGE);
    return;
  }
  const gstin = values.gstin?.trim().toUpperCase();
  const missing = ["shop-name", "gstin", "admin-name", "admin-email"].filter(
    (k) => !values[k]
  );
  if (missing.length > 0)
    throw new Error(`Missing ${missing.map((m) => `--${m}`).join(", ")}

${USAGE}`);
  if (!isValidGstin(gstin)) throw new Error(`${gstin} is not a valid GSTIN (check the digits)`);
  const generated = !process.env.ADMIN_PASSWORD;
  const admin = createUserSchema.parse({
    name: values["admin-name"],
    email: values["admin-email"],
    role: "admin",
    password: process.env.ADMIN_PASSWORD ?? `${randomBytes(9).toString("base64url")}A1!`
  });
  await connectDatabase();
  try {
    if (await SettingsModel.exists({})) {
      console.log("Shop settings already exist: left unchanged.");
    } else {
      await SettingsModel.create({
        shopName: values["shop-name"],
        ...values["legal-name"] && { legalName: values["legal-name"] },
        gstin,
        stateCode: gstin.slice(0, 2)
      });
      console.log(`Shop settings saved for ${values["shop-name"]} (GSTIN ${gstin}).`);
    }
    if (await UserModel.exists({ role: "admin" })) {
      console.log("An admin account already exists: no new account made.");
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
main().catch((err) => {
  console.error(
    err instanceof ZodError ? err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n") : err instanceof Error ? err.message : err
  );
  process.exit(1);
});
//# sourceMappingURL=setup.js.map