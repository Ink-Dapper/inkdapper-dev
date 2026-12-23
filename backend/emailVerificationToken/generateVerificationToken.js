import crypto from 'crypto';

// 6-digit OTP from a cryptographically secure source (Math.random is guessable).
export const generateVerificationToken = () => String(crypto.randomInt(100000, 1000000));
