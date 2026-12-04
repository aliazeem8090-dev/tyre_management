import { route } from '../lib/http.js';
import { getState } from '../lib/db.js';

// GET /api/state → { companies: [{ id, name, sizes: [...] }], sales: [...] }
export default route({
  GET: () => getState(),
});
