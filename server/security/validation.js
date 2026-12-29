import { GAME_CONFIG } from '../../shared/constants.js';

export function sanitizeName(name) {
  if (typeof name !== 'string') return 'Investigator';
  const cleaned = name
    .replace(/[<>&"'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 18);
  return cleaned.length >= 2 ? cleaned : 'Investigator';
}

export function sanitizeChatMessage(msg) {
  if (typeof msg !== 'string') return '';
  return msg
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

export function isValidRoomCode(code) {
  if (typeof code !== 'string') return false;
  return /^[A-Z0-9]{6}$/.test(code.trim().toUpperCase());
}

export function generateRoomCode(existingCodes) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    code = '';
    for (let i = 0; i < GAME_CONFIG.ROOM_CODE_LENGTH; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
  } while (existingCodes.has(code));
  return code;
}

export function createRateLimiter(maxEvents = 40, windowMs = 1000) {
  const buckets = new Map();
  return function allow(socketId, weight = 1) {
    const now = Date.now();
    let entry = buckets.get(socketId);
    if (!entry || now - entry.start > windowMs) {
      entry = { start: now, count: 0 };
      buckets.set(socketId, entry);
    }
    entry.count += weight;
    return entry.count <= maxEvents;
  };
}
