import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { initializeSingleAdmin } from '../services/adminAuthService.js';

async function runSeed() {
  try {
    await connectDB();

    if (!env.adminEmail || !env.adminPassword) {
      logger.error(
        'Missing ADMIN_EMAIL or ADMIN_PASSWORD in backend .env. Configure both before running npm run seed:admin.'
      );
      process.exitCode = 1;
      return;
    }

    const result = await initializeSingleAdmin({
      adminEmail: env.adminEmail,
      adminPassword: env.adminPassword,
      adminName: env.adminName,
      throwIfExists: false,
    });

    if (result.created) {
      logger.info({ email: result.admin.email }, 'Single admin initialized successfully.');
    } else {
      logger.info(
        { email: result.admin.email },
        'Single admin already exists. No duplicate admin created.'
      );
    }
  } catch (err) {
    logger.error({ err: err.message }, 'Admin seed failed.');
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
}

runSeed();
