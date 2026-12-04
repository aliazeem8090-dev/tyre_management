import { route, int, money, id, bad, notFound } from '../lib/http.js';
import { tx, getState } from '../lib/db.js';

export default route({
  // Record a sale: { size_id, qty, price }
  // Stock is reduced and the sale logged in one transaction, so stock can never go negative.
  async POST(req) {
    const sizeId = id(req.body.size_id, 'size');
    const qty = int(req.body.qty, 'Quantity', { min: 1 });
    const price = money(req.body.price, 'Sale price');
    await tx(async c => {
      const { rows } = await c.query(
        `update tire_sizes s set qty = s.qty - $2
           from companies co
          where s.id = $1 and co.id = s.company_id and s.qty >= $2
         returning s.company_id, co.name as company_name, s.size, s.cost`,
        [sizeId, qty]);
      if (!rows.length) {
        const { rows: cur } = await c.query('select qty from tire_sizes where id = $1', [sizeId]);
        if (!cur.length) throw notFound('Size not found.');
        throw bad(`Only ${cur[0].qty} in stock.`);
      }
      const s = rows[0];
      await c.query(
        `insert into sales (company_id, size_id, company_name, size, qty, price, cost)
         values ($1, $2, $3, $4, $5, $6, $7)`,
        [s.company_id, sizeId, s.company_name, s.size, qty, price, s.cost]);
    });
    return getState();
  },

  // Delete a sale: ?id=...  The tires go back into stock if the size still exists.
  async DELETE(req) {
    await tx(async c => {
      const { rows } = await c.query('delete from sales where id = $1 returning size_id, qty', [id(req.query.id)]);
      if (!rows.length) throw notFound('Sale not found.');
      if (rows[0].size_id) {
        await c.query('update tire_sizes set qty = qty + $2 where id = $1', [rows[0].size_id, rows[0].qty]);
      }
    });
    return getState();
  },
});
