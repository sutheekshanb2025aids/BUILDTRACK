import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { User } from '../models/index.js';
import { hashPassword } from '../services/authCrypto.js';

function readBootstrapCredentials() {
  const fullName = process.env.SUPER_ADMIN_NAME?.trim();
  const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD;

  if (!fullName || fullName.length < 2 || fullName.length > 160) {
    throw new Error('SUPER_ADMIN_NAME must be between 2 and 160 characters');
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error('SUPER_ADMIN_EMAIL must be a valid email address');
  }
  if (
    !password
    || password.length < 12
    || password.length > 128
    || !/[A-Z]/.test(password)
    || !/[a-z]/.test(password)
    || !/\d/.test(password)
    || !/[^A-Za-z0-9]/.test(password)
  ) {
    throw new Error('SUPER_ADMIN_PASSWORD must meet the configured password complexity rules');
  }
  return { fullName, email, password };
}

async function bootstrapSuperAdmin() {
  const { fullName, email, password } = readBootstrapCredentials();
  await connectDatabase();
  try {
    if (await User.exists({ role: 'SUPER_ADMIN' })) {
      throw new Error('A SUPER_ADMIN account already exists; bootstrap is one-time only');
    }
    if (await User.exists({ email })) {
      throw new Error('The requested email address is already in use');
    }

    const user = await User.create({
      fullName,
      email,
      passwordHash: await hashPassword(password),
      role: 'SUPER_ADMIN',
      status: 'active',
    });
    console.log(`Created the initial SUPER_ADMIN account (${user.email}).`);
  } finally {
    await disconnectDatabase();
  }
}

bootstrapSuperAdmin().catch((error) => {
  console.error(`Unable to bootstrap SUPER_ADMIN: ${error.message}`);
  process.exitCode = 1;
});
