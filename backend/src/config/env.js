import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = path.resolve(__dirname, '../../.env');

dotenv.config({ path: envPath });

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'https://tceexamportal.vercel.app',
];

function buildAllowedOrigins() {
  const configured = process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL.split(',').map((origin) => origin.trim()).filter(Boolean)
    : [];
  return Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured]));
}

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: (process.env.MONGODB_URI || process.env.MONGO_URI || '').trim(),
  jwtSecret: (process.env.JWT_SECRET || '').trim(),
  jwtExpiresIn: (process.env.JWT_EXPIRES_IN || '12h').trim(),
  googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  allowedStudentDomain: (process.env.ALLOWED_STUDENT_DOMAIN || 'student.tce.edu.in')
    .trim()
    .toLowerCase(),
  registerNumberPattern: (process.env.REGISTER_NUMBER_PATTERN || '^[A-Za-z0-9]{5,20}$').trim(),
  adminEmail: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || '',
  adminName: (process.env.ADMIN_NAME || 'Controller of Examinations').trim(),
  allowedOrigins: buildAllowedOrigins(),
};
