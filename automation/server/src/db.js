import mongoose from 'mongoose';
import { config } from './config.js';

/**
 * One MongoDB connection, two databases:
 *  - appDb   → Autopilot's own data (read/write)
 *  - storeDb → Ink Dapper store data (READ-ONLY by convention — Autopilot never
 *              writes to store collections)
 */
export const appDb = mongoose.createConnection(config.mongoUri, {
  dbName: config.appDbName,
  serverSelectionTimeoutMS: 10000,
});

export const storeDb = appDb.useDb(config.storeDbName, { useCache: true });

export const waitForDb = () =>
  appDb.asPromise().then(() => {
    console.log(`[db] connected — app: ${config.appDbName}, store: ${config.storeDbName}`);
  });

export const dbStatus = () => (appDb.readyState === 1 ? 'connected' : 'disconnected');
