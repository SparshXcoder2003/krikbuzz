# Krikbuzz Live (MERN)

Needs Node 22+ and MongoDB (local or Atlas).

    npm run setup
    cp server/.env.example server/.env   # edit values
    npm run build && npm start           # http://localhost:4000

For development, run `npm start` in one terminal and `npm run dev --prefix client` in another.

Admin: the ADMIN_EMAIL account is created on first start.
Deploy: one Node service (build: `npm run setup && npm run build`, start: `npm start`) plus Atlas.

Assumptions: overs are numbered from 1; only the next over is open for predictions.
Limits: single server instance (chat rate limit and WebSocket rooms are in memory). Not yet built: Redis scale-out, innings summary, push, PWA, voice.
