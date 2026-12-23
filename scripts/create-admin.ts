import { auth } from "../src/lib/auth";
import { db } from "../src/lib/db";
import { ensureDefaultSettings, ensureKinshipTerms } from "../src/lib/lineage";

async function main() {
  const [email, name] = process.argv.slice(2);
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !name || !password) {
    throw new Error('Set ADMIN_PASSWORD, then run: npm run create-admin -- email "Full name"');
  }
  if (password.length < 10) {
    throw new Error("ADMIN_PASSWORD must be at least 10 characters long.");
  }

  const existing = await db.user.findUnique({ where: { email: email.toLowerCase() } });
  if (existing) {
    console.log(`User ${email} already exists.`);
    return;
  }

  await auth.api.createUser({
    body: {
      email: email.toLowerCase(),
      name,
      password,
      role: "ADMIN",
    },
  });

  await ensureDefaultSettings();
  await ensureKinshipTerms();
  console.log(`Admin account created for ${email}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
