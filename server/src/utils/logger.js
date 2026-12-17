// Minimal leveled logger. Never pass tokens, cookies, resume text or raw API responses here.
const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const current = process.env.NODE_ENV === 'production' ? LEVELS.info : LEVELS.debug;

function write(level, message, meta) {
  if (LEVELS[level] > current) return;
  const line = { time: new Date().toISOString(), level, message };
  if (meta !== undefined) line.meta = meta instanceof Error ? { name: meta.name, message: meta.message } : meta;
  const out = level === 'error' || level === 'warn' ? console.error : console.log;
  out(JSON.stringify(line));
}

export const logger = {
  error: (message, meta) => write('error', message, meta),
  warn: (message, meta) => write('warn', message, meta),
  info: (message, meta) => write('info', message, meta),
  debug: (message, meta) => write('debug', message, meta),
};
