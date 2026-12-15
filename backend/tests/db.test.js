import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildDirectSeedlistUri,
  redactMongoUri,
  sanitizeMongoErrorMessage,
  validateMongoUriFormat,
} from '../src/config/db.js';

describe('MongoDB URI validation, sanitization, and SRV fallback helpers', () => {
  it('redacts database username and password from URIs and error messages', () => {
    const raw = 'mongodb+srv://dbuser:SuperSecretPass@cluster0.example.mongodb.net/tce_exam?retryWrites=true';
    const redacted = redactMongoUri(raw);
    assert.equal(redacted.includes('dbuser'), false);
    assert.equal(redacted.includes('SuperSecretPass'), false);
    assert.match(redacted, /^mongodb\+srv:\/\/\*\*\*:\*\*\*@cluster0\.example\.mongodb\.net/);

    const sanitizedErr = sanitizeMongoErrorMessage(`Failed connecting to ${raw}`);
    assert.equal(sanitizedErr.includes('SuperSecretPass'), false);
    assert.equal(sanitizedErr.includes('dbuser'), false);
  });

  it('validates mongodb:// and mongodb+srv:// URI formats', () => {
    assert.equal(validateMongoUriFormat('').valid, false);
    assert.equal(validateMongoUriFormat('https://example.com').valid, false);
    const ok = validateMongoUriFormat('mongodb+srv://u:p@cluster0.example.mongodb.net/examdb');
    assert.equal(ok.valid, true);
    assert.equal(ok.isSrv, true);
    assert.equal(ok.host, 'cluster0.example.mongodb.net');
    assert.equal(ok.dbName, 'examdb');
  });

  it('builds a direct TLS seedlist URI from SRV and TXT records while preserving query overrides', () => {
    const direct = buildDirectSeedlistUri(
      'mongodb+srv://u:p@cluster0.example.mongodb.net/examdb?retryWrites=true&w=majority',
      [
        { name: 'shard-00-00.example.mongodb.net', port: 27017 },
        { name: 'shard-00-01.example.mongodb.net', port: 27017 },
      ],
      'authSource=admin&replicaSet=atlas-xyz-shard-0'
    );
    assert.match(direct, /^mongodb:\/\/u:p@shard-00-00\.example\.mongodb\.net:27017,shard-00-01\.example\.mongodb\.net:27017\/examdb\?/);
    assert.match(direct, /authSource=admin/);
    assert.match(direct, /replicaSet=atlas-xyz-shard-0/);
    assert.match(direct, /retryWrites=true/);
    assert.match(direct, /tls=true/);
  });
});
