import dns from 'node:dns/promises';
import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

let listenersAttached = false;
let inFlightConnection = null;

export function redactMongoUri(uri) {
  if (!uri || typeof uri !== 'string') return '';
  return uri.replace(/(mongodb(?:\+srv)?:\/\/)([^/@\s]+)@/gi, '$1***:***@');
}

export function sanitizeMongoErrorMessage(message) {
  if (!message || typeof message !== 'string') return 'Unknown MongoDB error';
  return message.replace(/(mongodb(?:\+srv)?:\/\/)([^/@\s]+)@/gi, '$1***:***@');
}

export function validateMongoUriFormat(uri) {
  if (!uri || typeof uri !== 'string') {
    return { valid: false, reason: 'URI is empty' };
  }
  const trimmed = uri.trim();
  if (!/^mongodb(\+srv)?:\/\//i.test(trimmed)) {
    return {
      valid: false,
      reason: 'URI must begin with mongodb:// or mongodb+srv://',
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname) {
      return { valid: false, reason: 'URI hostname is missing' };
    }
    return {
      valid: true,
      isSrv: parsed.protocol === 'mongodb+srv:',
      host: parsed.hostname,
      dbName: parsed.pathname ? parsed.pathname.replace(/^\//, '') : '',
    };
  } catch {
    return { valid: false, reason: 'URI format is invalid' };
  }
}

async function resolveViaDoh(name, type) {
  const endpoints = [
    `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`,
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
  ];

  for (const endpoint of endpoints) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(endpoint, {
        headers: { Accept: 'application/dns-json' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) continue;
      const json = await res.json();
      if (json.Status === 0 && Array.isArray(json.Answer) && json.Answer.length > 0) {
        return json.Answer;
      }
    } catch {
      // Try next DoH resolver
    }
  }
  return null;
}

async function resolveAtlasSrvAndTxt(hostname) {
  const srvName = `_mongodb._tcp.${hostname}`;

  // 1. Try Node c-ares resolver with public DNS
  try {
    const resolver = new dns.Resolver();
    resolver.setServers(['8.8.8.8', '1.1.1.1']);
    const [srvRecords, txtRecords] = await Promise.all([
      resolver.resolveSrv(srvName),
      resolver.resolveTxt(hostname).catch(() => []),
    ]);
    if (srvRecords && srvRecords.length > 0) {
      const txtString = txtRecords.flat().join('&');
      return { srvRecords, txtString };
    }
  } catch {
    // Fall through to DoH
  }

  // 2. Fallback to DNS-over-HTTPS (works when UDP/53 or c-ares SRV is blocked)
  const srvAnswers = await resolveViaDoh(srvName, 'SRV');
  if (!srvAnswers) {
    throw new Error(`Unable to resolve SRV records for ${srvName}`);
  }

  const srvRecords = srvAnswers
    .map((ans) => {
      const parts = String(ans.data || '').trim().split(/\s+/);
      if (parts.length < 4) return null;
      return {
        priority: Number(parts[0]),
        weight: Number(parts[1]),
        port: Number(parts[2]),
        name: parts[3].replace(/\.$/, ''),
      };
    })
    .filter(Boolean);

  if (srvRecords.length === 0) {
    throw new Error(`No valid SRV targets found for ${srvName}`);
  }

  const txtAnswers = await resolveViaDoh(hostname, 'TXT');
  const txtString = txtAnswers
    ? txtAnswers
        .map((a) => String(a.data || '').replace(/^"|"$/g, ''))
        .join('&')
    : '';

  return { srvRecords, txtString };
}

export function buildDirectSeedlistUri(srvUri, srvRecords, txtString = '') {
  const parsed = new URL(srvUri);
  const hosts = srvRecords.map((r) => `${r.name}:${r.port || 27017}`).join(',');

  const params = new URLSearchParams(txtString);
  // Original URI query params override TXT defaults
  for (const [k, v] of parsed.searchParams.entries()) {
    params.set(k, v);
  }
  if (!params.has('tls') && !params.has('ssl')) {
    params.set('tls', 'true');
  }

  const authPart = parsed.username
    ? `${parsed.username}${parsed.password ? `:${parsed.password}` : ''}@`
    : '';
  const dbPath = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : '/';
  const query = params.toString();

  return `mongodb://${authPart}${hosts}${dbPath}${query ? `?${query}` : ''}`;
}

function attachConnectionListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB connection disconnected');
  });

  mongoose.connection.on('reconnected', () => {
    logger.info('MongoDB connection reconnected');
  });

  mongoose.connection.on('error', (err) => {
    logger.error(
      {
        code: err?.code,
        name: err?.name,
        message: sanitizeMongoErrorMessage(err?.message),
      },
      'MongoDB runtime connection error'
    );
  });
}

function isSrvDnsFailure(error) {
  const msg = String(error?.message || '');
  return (
    msg.includes('querySrv') ||
    error?.syscall === 'querySrv' ||
    ['ECONNREFUSED', 'ETIMEOUT', 'ESERVFAIL', 'ENOTFOUND'].includes(error?.code)
  );
}

/**
 * Connects to MongoDB Atlas via Mongoose when MONGODB_URI / MONGO_URI is configured.
 * Automatically falls back to resolving Atlas SRV/TXT seedlist records when the
 * local Node c-ares DNS resolver refuses `querySrv`. Never logs credentials.
 */
export async function connectDB() {
  if (!env.mongodbUri) {
    logger.warn(
      'MONGODB_URI / MONGO_URI is not configured. Database connection skipped until real credentials are provided.'
    );
    return { connected: false, reason: 'MONGODB_URI_MISSING' };
  }

  // Reuse an active connection without reconnecting
  if (mongoose.connection.readyState === 1) {
    return {
      connected: true,
      host: mongoose.connection.host,
      dbName: mongoose.connection.name,
      reused: true,
    };
  }

  // Deduplicate concurrent connection attempts
  if (inFlightConnection) {
    return inFlightConnection;
  }

  const uriCheck = validateMongoUriFormat(env.mongodbUri);
  if (!uriCheck.valid) {
    logger.error(
      { reason: uriCheck.reason, uri: redactMongoUri(env.mongodbUri) },
      'Invalid MongoDB connection string format'
    );
    throw new Error(`Invalid MongoDB URI: ${uriCheck.reason}`);
  }

  attachConnectionListeners();

  const connectOptions = {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
    minPoolSize: 1,
    family: 4,
  };

  inFlightConnection = (async () => {
    try {
      const conn = await mongoose.connect(env.mongodbUri, connectOptions);
      logger.info(
        { host: conn.connection.host, dbName: conn.connection.name },
        'MongoDB connected successfully'
      );
      return { connected: true, host: conn.connection.host, dbName: conn.connection.name };
    } catch (error) {
      if (uriCheck.isSrv && isSrvDnsFailure(error)) {
        logger.warn(
          {
            code: error?.code,
            srvHost: uriCheck.host,
          },
          'SRV DNS lookup failed on local resolver; attempting direct Atlas seedlist resolution'
        );

        try {
          const { srvRecords, txtString } = await resolveAtlasSrvAndTxt(uriCheck.host);
          const directUri = buildDirectSeedlistUri(env.mongodbUri, srvRecords, txtString);
          const conn = await mongoose.connect(directUri, connectOptions);
          logger.info(
            {
              host: conn.connection.host,
              dbName: conn.connection.name,
              via: 'srv-fallback',
            },
            'MongoDB connected successfully'
          );
          return {
            connected: true,
            host: conn.connection.host,
            dbName: conn.connection.name,
            via: 'srv-fallback',
          };
        } catch (fallbackError) {
          logger.error(
            {
              code: fallbackError?.code,
              name: fallbackError?.name,
              message: sanitizeMongoErrorMessage(fallbackError?.message),
              host: uriCheck.host,
            },
            'MongoDB connection failed after SRV fallback'
          );
          throw fallbackError;
        }
      }

      logger.error(
        {
          code: error?.code,
          name: error?.name,
          message: sanitizeMongoErrorMessage(error?.message),
          host: uriCheck.host,
        },
        'MongoDB connection failed'
      );
      throw error;
    } finally {
      inFlightConnection = null;
    }
  })();

  return inFlightConnection;
}

export async function ensureDatabaseConnected() {
  if (mongoose.connection.readyState === 1) {
    return true;
  }
  const result = await connectDB();
  return Boolean(result?.connected);
}

export async function disconnectDB() {
  if (mongoose.connection.readyState === 0) {
    return false;
  }
  await mongoose.connection.close();
  return true;
}

export function getDatabaseStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
}
