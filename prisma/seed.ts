import { prisma } from '../src/lib/db/prisma';
import { hashPassword } from '../src/lib/auth/password';

// Bootstrap admin accounts that must always exist, in every environment.
// Emails are fixed (not secrets); each account's password comes from its
// own env var so no password is ever hardcoded in source.
const BOOTSTRAP_ADMINS = [
  { email: 'admin@example.com', passwordEnvVar: 'ADMIN_PASSWORD' },
  { email: 'admin2@example.com', passwordEnvVar: 'ADMIN2_PASSWORD' },
] as const;

const main = async () => {
  for (const { email, passwordEnvVar } of BOOTSTRAP_ADMINS) {
    const password = process.env[passwordEnvVar];
    if (!password) {
      throw new Error(`${passwordEnvVar} must be set to seed ${email}`);
    }

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.upsert({
      where: { email },
      // Seed runs on every `start` - never touch the password here, or each
      // container restart reverts a password the admin changed in the app.
      update: { role: 'SUPER_ADMIN' },
      create: {
        email,
        passwordHash,
        role: 'SUPER_ADMIN',
        mustChangePassword: false,
      },
    });
    console.log(`Seeded user: ${user.email}`);
  }
};

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
