import express from 'express';
import http from 'node:http';
import path from 'node:path';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { User, Ball, Prediction, Chat } from './models.js';
import { attach, broadcast } from './hub.js';
import { bowl, latest, NAME } from './match.js';
import { isAbusive, ask } from './ai.js';
import reset from './reset.js';
import { scorecard } from './scorecard.js';
import { BUCKETS } from './cricket.js';

const { PORT = 4000, MONGO_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!MONGO_URI || !JWT_SECRET) throw new Error('Set MONGO_URI and JWT_SECRET');
const app = express();
app.use(express.json({ limit: '10kb' }));
const wrap = fn => (req, res, next) => fn(req, res).catch(next);
const fail = (res, code, error) => res.status(code).json({ error });
const session = u => ({ token: jwt.sign({ id: u.id, role: u.role, name: u.name }, JWT_SECRET, { expiresIn: '7d' }),
  user: { id: u.id, email: u.email, name: u.name, role: u.role } });
const auth = role => (req, res, next) => {
  try { req.user = jwt.verify(req.headers.authorization?.split(' ')[1], JWT_SECRET); }
  catch { return fail(res, 401, 'Log in first'); }
  if (role && req.user.role !== role) return fail(res, 403, 'Not allowed');
  next();
};

app.use('/api/auth', reset);
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.post('/api/auth/signup', wrap(async (req, res) => {
  const { email, password, name } = req.body;
  if (![email, password, name].every(v => typeof v === 'string' && v.trim()) || !email.includes('@') || password.length < 6)
    return fail(res, 400, 'Name, valid email and a password of 6+ characters are required');
  if (await User.exists({ email: email.toLowerCase().trim() })) return fail(res, 409, 'Email already registered');
  res.status(201).json(session(await User.create({ email, name, password: await bcrypt.hash(password, 10) })));
}));
app.post('/api/auth/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  const u = typeof email === 'string' && await User.findOne({ email: email.toLowerCase().trim() });
  if (!u?.password || !await bcrypt.compare(String(password), u.password)) return fail(res, 401, 'Wrong email or password');
  res.json(session(u));
}));
app.get('/api/config', (req, res) => res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID || null }));
const google = new OAuth2Client();
app.post('/api/auth/google', wrap(async (req, res) => {
  const audience = process.env.GOOGLE_CLIENT_ID;
  if (!audience) return fail(res, 503, 'Google sign-in is not set up');
  let p;
  try { p = (await google.verifyIdToken({ idToken: String(req.body.credential), audience })).getPayload(); }
  catch { return fail(res, 401, 'Google sign-in failed'); }
  if (!p.email_verified) return fail(res, 401, 'Google email is not verified');
  const email = p.email.toLowerCase();
  let u = await User.findOne({ email });
  if (u && u.googleId !== p.sub) return fail(res, 409, 'This email uses a password. Log in with email instead.');
  u ??= await User.create({ email, name: p.name || email, googleId: p.sub });
  if (!u.photo && p.picture) { u.photo = p.picture; await u.save(); }
  res.json(session(u));
}));
app.post('/api/me/photo', auth(), wrap(async (req, res) => {
  const { photo } = req.body;
  if (typeof photo !== 'string' || photo.length > 9000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo))
    return fail(res, 400, 'Choose a smaller picture');
  await User.updateOne({ _id: req.user.id }, { photo });
  res.json({ ok: true });
}));
app.get('/api/users/:userId/photo', wrap(async (req, res) => {
  const u = mongoose.isValidObjectId(req.params.userId) && await User.findById(req.params.userId, 'photo');
  if (!u?.photo) return res.sendStatus(404);
  if (u.photo.startsWith('https://')) return res.redirect(u.photo);
  res.type('image/jpeg').send(Buffer.from(u.photo.split(',')[1], 'base64'));
}));
app.get('/api/matches', wrap(async (req, res) => {
  const b = await latest('demo');
  res.json({ matches: [{ id: 'demo', name: NAME, status: 'live', seq: b?.seq ?? 0, score: b?.score ?? null }] });
}));
app.param('id', (req, res, next, id) => id === 'demo' ? next() : fail(res, 404, 'Match not found'));
const m = '/api/matches/:id';
app.get(`${m}/balls`, wrap(async (req, res) => res.json({
  balls: await Ball.find({ matchId: req.params.id, seq: { $gt: Number(req.query.since) || 0 } }, '-_id').sort({ seq: 1 }).lean() })));
app.get(`${m}/scorecard`, wrap(async (req, res) => {
  const last = await latest(req.params.id);
  const balls = last ? await Ball.find({ matchId: req.params.id, game: last.game }).sort({ seq: 1 }).lean() : [];
  res.json({ innings: scorecard(balls) });
}));
app.post(`${m}/predictions`, auth(), wrap(async (req, res) => {
  const { innings, over, bucket } = req.body;
  if (![1, 2].includes(innings) || !Number.isInteger(over) || over < 1 || over > 20 || !BUCKETS.includes(bucket))
    return fail(res, 400, 'Send innings, over (1-20) and bucket');
  const next = (await latest(req.params.id))?.score.next ?? { game: 1, innings: 1, over: 1 };
  if (innings !== next.innings || over !== next.over) return fail(res, 409, 'Only the next over is open');
  try {
    const p = await Prediction.create({ user: req.user.id, name: req.user.name, matchId: req.params.id, game: next.game, innings, over, bucket });
    res.status(201).json({ prediction: p });
  } catch (e) {
    if (e.code === 11000) return fail(res, 409, 'You already predicted this over');
    throw e;
  }
}));
app.get(`${m}/predictions/me`, auth(), wrap(async (req, res) => res.json({
  result: await Prediction.findOne({ user: req.user.id, matchId: req.params.id, points: { $ne: null } }).sort({ _id: -1 }).lean() })));
app.get(`${m}/leaderboard`, wrap(async (req, res) => res.json({ leaderboard: await Prediction.aggregate([
  { $match: { matchId: req.params.id, points: { $ne: null } } },
  { $group: { _id: '$user', name: { $first: '$name' }, points: { $sum: '$points' } } },
  { $sort: { points: -1, name: 1 } }, { $limit: 20 }]) })));
const hits = new Map();
app.get(`${m}/chat`, wrap(async (req, res) => res.json({ messages: (await Chat.find({ matchId: req.params.id }).sort({ _id: -1 }).limit(50).lean()).reverse() })));
app.post(`${m}/chat`, auth(), wrap(async (req, res) => {
  const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 300) return fail(res, 400, 'Message must be 1-300 characters');
  const now = Date.now(), recent = (hits.get(req.user.id) || []).filter(t => now - t < 10000);
  if (recent.length >= 5) return fail(res, 429, 'Slow down: 5 messages per 10 seconds');
  hits.set(req.user.id, [...recent, now]);
  if (await isAbusive(text)) return fail(res, 422, 'Message blocked as abusive');
  const msg = await Chat.create({ matchId: req.params.id, userId: req.user.id, name: req.user.name, text });
  broadcast(req.params.id, { type: 'chat', _id: msg.id, userId: msg.userId, name: msg.name, text });
  res.status(201).json({ message: msg });
}));
app.post(`${m}/ask`, wrap(async (req, res) => {
  const q = req.body.question;
  if (typeof q !== 'string' || !q.trim() || q.length > 300) return fail(res, 400, 'Ask a question of up to 300 characters');
  res.json({ answer: await ask(req.params.id, q) });
}));
app.post(`${m}/simulate`, auth('admin'), wrap(async (req, res) => res.json({ ball: await bowl(req.params.id) })));

const dist = path.resolve(import.meta.dirname, '../client/dist');
app.use(express.static(dist));
app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
app.use((err, req, res, next) => { console.error(err); fail(res, err.status || 500, 'Request failed'); });

await mongoose.connect(MONGO_URI);
await Promise.all([Ball.init(), Prediction.init(), User.init()]);
if (ADMIN_EMAIL && ADMIN_PASSWORD) await User.updateOne({ email: ADMIN_EMAIL.toLowerCase() },
  { $setOnInsert: { name: 'Admin', role: 'admin', password: await bcrypt.hash(ADMIN_PASSWORD, 10) } }, { upsert: true });
const server = http.createServer(app);
attach(server);
server.listen(PORT, () => console.log(`http://localhost:${PORT}`));
setInterval(() => bowl('demo').catch(console.error), 2500);
