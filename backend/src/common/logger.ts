export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const weights: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
let threshold = weights.info;

export function setLogThreshold(level: LogLevel) {
  threshold = weights[level];
}

/**
 * Structured logging (BRD sections 19.2 and 20.6): one JSON line per event
 * with a tag and structured data. Log data must never contain OTPs, session
 * identifiers or full phone numbers — callers use redactPhone().
 */
function emit(level: LogLevel, tag: string, data?: Record<string, unknown>) {
  if (weights[level] < threshold) return;
  const entry = { ts: new Date().toISOString(), level, tag, ...(data ?? {}) };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (tag: string, data?: Record<string, unknown>) => emit('debug', tag, data),
  info: (tag: string, data?: Record<string, unknown>) => emit('info', tag, data),
  warn: (tag: string, data?: Record<string, unknown>) => emit('warn', tag, data),
  error: (tag: string, data?: Record<string, unknown>) => emit('error', tag, data),
  child(extra: Record<string, unknown>) {
    const merge = (data?: Record<string, unknown>) => ({ ...extra, ...(data ?? {}) });
    return {
      debug: (tag: string, data?: Record<string, unknown>) => emit('debug', tag, merge(data)),
      info: (tag: string, data?: Record<string, unknown>) => emit('info', tag, merge(data)),
      warn: (tag: string, data?: Record<string, unknown>) => emit('warn', tag, merge(data)),
      error: (tag: string, data?: Record<string, unknown>) => emit('error', tag, merge(data)),
    };
  },
};
