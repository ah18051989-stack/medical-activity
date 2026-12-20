import crypto from 'node:crypto';
const stored = process.env.H;
const [scheme, salt, hash] = stored.split('$');
const test = crypto.scryptSync(String(process.env.P), salt, 64);
const known = Buffer.from(hash, 'hex');
console.log('match:', known.length === test.length && crypto.timingSafeEqual(known, test));
