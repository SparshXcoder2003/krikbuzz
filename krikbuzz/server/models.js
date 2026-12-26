import mongoose from 'mongoose';
const { Schema, model } = mongoose;

export const User = model('User', new Schema({
  email: { type: String, unique: true, required: true, lowercase: true, trim: true },
  password: String, googleId: String, photo: String, resetHash: String, resetExpires: Date, resetTries: Number, resetSentAt: Date, name: String, role: { type: String, enum: ['fan', 'admin'], default: 'fan' }
}));
const ball = new Schema({
  matchId: String, seq: Number, game: Number, innings: Number, over: Number, ball: Number,
  batter: String, bowler: String, runs: Number, extra: String, total: Number, wicket: Boolean,
  commentary: String, score: Object
}, { versionKey: false });
ball.index({ matchId: 1, seq: 1 }, { unique: true });
export const Ball = model('Ball', ball);
const pred = new Schema({
  user: Schema.Types.ObjectId, name: String, matchId: String, game: Number,
  innings: Number, over: Number, bucket: String, points: Number
});
pred.index({ user: 1, matchId: 1, game: 1, innings: 1, over: 1 }, { unique: true });
export const Prediction = model('Prediction', pred);
export const Chat = model('Chat', new Schema({ matchId: String, userId: String, name: String, text: String }, { timestamps: true }));

