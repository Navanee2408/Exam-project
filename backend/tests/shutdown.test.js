import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createGracefulShutdown } from '../src/server.js';

describe('Graceful Server Shutdown Handler', () => {
  it('closes Socket.IO, HTTP server, and MongoDB connection in order and exits cleanly', async () => {
    const events = [];
    const exitCodes = [];

    const mockIo = {
      close(cb) {
        events.push('io:close');
        cb();
      },
    };
    const mockHttpServer = {
      closeIdleConnections() {
        events.push('http:closeIdle');
      },
      close(cb) {
        events.push('http:close');
        cb();
      },
    };
    const disconnectDbFn = async () => {
      events.push('db:close');
      return true;
    };
    const silentLog = { info() {}, warn() {}, error() {} };

    const shutdown = createGracefulShutdown({
      httpServer: mockHttpServer,
      io: mockIo,
      disconnectDbFn,
      exitFn: (code) => exitCodes.push(code),
      log: silentLog,
    });

    await shutdown('SIGTERM');

    assert.deepEqual(events, ['io:close', 'http:closeIdle', 'http:close', 'db:close']);
    assert.deepEqual(exitCodes, [0]);
  });

  it('prevents duplicate shutdown work when SIGINT and SIGTERM fire close together', async () => {
    let ioCloses = 0;
    let httpCloses = 0;
    let dbCloses = 0;
    const exitCodes = [];

    const mockIo = {
      close(cb) {
        ioCloses += 1;
        setTimeout(cb, 15);
      },
    };
    const mockHttpServer = {
      close(cb) {
        httpCloses += 1;
        setTimeout(cb, 15);
      },
    };
    const disconnectDbFn = async () => {
      dbCloses += 1;
    };
    const silentLog = { info() {}, warn() {}, error() {} };

    const shutdown = createGracefulShutdown({
      httpServer: mockHttpServer,
      io: mockIo,
      disconnectDbFn,
      exitFn: (code) => exitCodes.push(code),
      log: silentLog,
    });

    await Promise.all([shutdown('SIGINT'), shutdown('SIGTERM')]);

    assert.equal(ioCloses, 1);
    assert.equal(httpCloses, 1);
    assert.equal(dbCloses, 1);
    assert.deepEqual(exitCodes, [0]);
  });

  it('handles database disconnect errors safely without throwing and exits with code 1', async () => {
    const exitCodes = [];
    const loggedErrors = [];

    const shutdown = createGracefulShutdown({
      httpServer: { close: (cb) => cb() },
      io: { close: (cb) => cb() },
      disconnectDbFn: async () => {
        throw new Error('Mongo close error');
      },
      exitFn: (code) => exitCodes.push(code),
      log: {
        info() {},
        warn() {},
        error(obj, msg) {
          loggedErrors.push({ obj, msg });
        },
      },
    });

    await shutdown('SIGTERM');

    assert.equal(loggedErrors.length, 1);
    assert.deepEqual(exitCodes, [1]);
  });
});
