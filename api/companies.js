import { route, text, id, notFound } from '../lib/http.js';
import { db, getState } from '../lib/db.js';

// Every write returns the fresh dashboard state, so the page needs one request per action.
export default route({
  // Register a company: { name }
  async POST(req) {
    const name = text(req.body.name, 'Company name');
    const { rows } = await db().query('insert into companies (name) values ($1) returning id', [name]);
    return { ...(await getState()), created: rows[0].id };
  },

  // Rename: { id, name }
  async PATCH(req) {
    const { rowCount } = await db().query('update companies set name = $2 where id = $1',
      [id(req.body.id), text(req.body.name, 'Company name')]);
    if (!rowCount) throw notFound('Company not found.');
    return getState();
  },

  // Delete: ?id=...  (its sizes are deleted too; sales history is kept)
  async DELETE(req) {
    const { rowCount } = await db().query('delete from companies where id = $1', [id(req.query.id)]);
    if (!rowCount) throw notFound('Company not found.');
    return getState();
  },
});
