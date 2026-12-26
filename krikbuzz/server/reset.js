import { Router } from 'express';
import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import { User } from './models.js';

const router = Router();
const wrap = fn => (req, res, next) => fn(req, res).catch(next);
const clean = v => typeof v === 'string' ? v.toLowerCase().trim() : '';

async function sendCode(email, code) {
  const { SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_USER) return console.log(`[no email set up] reset code for ${email}: ${code}`);
  const mail = nodemailer.createTransport({ service: 'gmail', auth: { user: SMTP_USER, pass: SMTP_PASS } });
  await mail.sendMail({ from: `Krikbuzz Live <${SMTP_USER}>`, to: email, subject: 'Your Krikbuzz reset code',
    text: `Your code is ${code}. It expires in 10 minutes. If you did not ask for it, ignore this email.` });
}

router.post('/forgot', wrap(async (req, res) => {
  const email = clean(req.body.email);
  const code = String(randomInt(100000, 1000000));
  // At most one code per minute per account.
  const user = email && await User.findOneAndUpdate(
    { email, $or: [{ resetSentAt: null }, { resetSentAt: { $lt: new Date(Date.now() - 60000) } }] },
    { resetHash: await bcrypt.hash(code, 8), resetExpires: new Date(Date.now() + 600000), resetTries: 0, resetSentAt: new Date() });
  if (user) sendCode(email, code).catch(e => console.error('Email failed:', e.message));
  // Same reply either way, so nobody can find out which emails are registered.
  res.json({ message: 'If that email is registered, a code has been sent.' });
}));

router.post('/reset', wrap(async (req, res) => {
  const email = clean(req.body.email), { code, password } = req.body;
  if (typeof password !== 'string' || password.length < 6) return res.status(400).json({ error: 'Password needs 6+ characters' });
  const user = email && await User.findOneAndUpdate(
    { email, resetExpires: { $gt: new Date() }, resetTries: { $lt: 5 } }, { $inc: { resetTries: 1 } });
  if (!user || !await bcrypt.compare(String(code), user.resetHash))
    return res.status(400).json({ error: 'Wrong or expired code' });
  await User.updateOne({ _id: user._id }, { password: await bcrypt.hash(password, 10), $unset: { resetHash: 1, resetExpires: 1 } });
  res.json({ message: 'Password changed. You can log in now.' });
}));

export default router;
