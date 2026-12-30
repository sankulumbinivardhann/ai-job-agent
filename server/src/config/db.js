import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

// Node's resolver can't do SRV lookups (mongodb+srv://) through some routers on Windows; use public DNS.
dns.setServers(['8.8.8.8', '1.1.1.1']);

// Reject query filters containing operator objects built from user input (NoSQL injection).
mongoose.set('sanitizeFilter', true);
mongoose.set('strictQuery', true);

export async function connectDB() {
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));
  mongoose.connection.on('error', (err) => logger.error('MongoDB error', err));

  await mongoose.connect(env.MONGODB_URI, {
    autoIndex: !env.isProd, // build indexes automatically in dev only
    serverSelectionTimeoutMS: 10_000,
  });
  logger.info('MongoDB connected');
}

export async function disconnectDB() {
  await mongoose.connection.close(false);
  logger.info('MongoDB connection closed');
}
