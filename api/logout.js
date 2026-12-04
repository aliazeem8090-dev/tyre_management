import { route } from '../lib/http.js';
import { clearSession } from '../lib/auth.js';

export default route({
  async POST(req, res) {
    clearSession(req, res);
    return { ok: true };
  },
}, { auth: false });
