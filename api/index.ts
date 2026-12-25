import { createApp, noAccounts } from '../accounts/app.js';
import { connect } from '../accounts/db.js';

// Everything under /api on Vercel. The address of the Neon database is set there, and is never part of the game.
const database = process.env.DATABASE_URL;

export default { fetch: database ? createApp({ query: connect(database), secret: database }) : noAccounts };
