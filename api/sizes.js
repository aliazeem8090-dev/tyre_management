import { route, text, int, money, id, bad, notFound } from '../lib/http.js';
import { db, getState } from '../lib/db.js';

export default route({
  // Add a size to a company: { company_id, size, qty, cost, price }
  async POST(req) {
    const b = req.body;
    const { rows } = await db().query(
      `insert into tire_sizes (company_id, size, qty, cost, price)
       values ($1, $2, $3, $4, $5) returning id`,
      [id(b.company_id, 'company'), text(b.size, 'Tire size', 30), int(b.qty ?? 0, 'Quantity'),
       money(b.cost, 'Cost price'), money(b.price, 'Sale price')]);
    return { ...(await getState()), created: rows[0].id };
  },

  // Either adjust stock atomically: { id, delta }   (e.g. +1, -1, +20 for a delivery)
  // or edit details:                { id, size, qty, cost, price }
  async PATCH(req) {
    const b = req.body;
    const sizeId = id(b.id);
    if (b.delta !== undefined) {
      const delta = int(b.delta, 'Change', { min: -1_000_000 });
      if (delta === 0) throw bad('Change must not be 0.');
      const { rowCount } = await db().query(
        'update tire_sizes set qty = qty + $2 where id = $1 and qty + $2 >= 0', [sizeId, delta]);
      if (!rowCount) throw bad('Stock cannot go below 0.');
    } else {
      const { rowCount } = await db().query(
        'update tire_sizes set size = $2, qty = $3, cost = $4, price = $5 where id = $1',
        [sizeId, text(b.size, 'Tire size', 30), int(b.qty, 'Quantity'),
         money(b.cost, 'Cost price'), money(b.price, 'Sale price')]);
      if (!rowCount) throw notFound('Size not found.');
    }
    return getState();
  },

  // Delete: ?id=...
  async DELETE(req) {
    const { rowCount } = await db().query('delete from tire_sizes where id = $1', [id(req.query.id)]);
    if (!rowCount) throw notFound('Size not found.');
    return getState();
  },
});
