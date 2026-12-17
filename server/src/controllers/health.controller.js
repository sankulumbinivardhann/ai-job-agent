import mongoose from 'mongoose';

const DB_STATES = ['disconnected', 'connected', 'connecting', 'disconnecting'];

// Liveness + DB readiness. Returns 503 with the standard error shape if MongoDB is down.
export function getHealth(_req, res) {
  const db = DB_STATES[mongoose.connection.readyState] ?? 'unknown';
  if (db !== 'connected') {
    return res.status(503).json({ success: false, error: { code: 'DB_UNAVAILABLE', message: `Database is ${db}` } });
  }
  res.json({ success: true, data: { status: 'ok', db, uptime: Math.round(process.uptime()) } });
}
