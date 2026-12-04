import { route, bad, HttpError } from '../lib/http.js';
import { passwordMatches, setSession } from '../lib/auth.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

export default route({
  async POST(req, res) {
    const { password } = req.body;
    if (typeof password !== 'string' || !password) throw bad('Enter your password.');
    if (!passwordMatches(password)) {
      await sleep(800); // slows down password guessing
      throw new HttpError(401, 'Wrong password.');
    }
    setSession(req, res);
    return { ok: true };
  },
}, { auth: false });
