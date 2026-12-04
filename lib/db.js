import pg from 'pg';

// Return NUMERIC and BIGINT columns as JS numbers instead of strings.
pg.types.setTypeParser(1700, v => parseFloat(v));
pg.types.setTypeParser(20, v => parseInt(v, 10));

let pool;
let schemaReady;

export function db() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL is not set');
    // Small pool: serverless functions run many short-lived instances.
    pool = new pg.Pool({ connectionString, max: 3, idleTimeoutMillis: 10_000 });
  }
  return pool;
}

const SCHEMA = `
create table if not exists companies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_at  timestamptz not null default now()
);
create unique index if not exists companies_name_uq on companies (lower(name));

create table if not exists tire_sizes (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references companies(id) on delete cascade,
  size        text not null,
  qty         integer not null default 0 check (qty >= 0),
  cost        numeric(12,2) not null default 0 check (cost >= 0),
  price       numeric(12,2) not null default 0 check (price >= 0),
  created_at  timestamptz not null default now()
);
create unique index if not exists tire_sizes_uq on tire_sizes (company_id, lower(size));

create table if not exists sales (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid references companies(id) on delete set null,
  size_id       uuid references tire_sizes(id) on delete set null,
  company_name  text not null,
  size          text not null,
  qty           integer not null check (qty > 0),
  price         numeric(12,2) not null check (price >= 0),
  cost          numeric(12,2) not null check (cost >= 0),
  sold_at       timestamptz not null default now()
);
create index if not exists sales_sold_at_idx on sales (sold_at desc);
`;

// Creates the tables on first use, once per server instance. Safe to run repeatedly.
export function ensureSchema() {
  if (!schemaReady) {
    schemaReady = db().query(SCHEMA).catch(err => { schemaReady = null; throw err; });
  }
  return schemaReady;
}

// Run fn inside a transaction on a dedicated connection.
export async function tx(fn) {
  const client = await db().connect();
  try {
    await client.query('begin');
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Everything the dashboard needs, in one round trip.
export async function getState() {
  const { rows } = await db().query(`
    select
      coalesce((
        select json_agg(c order by c.name)
        from (
          select co.id, co.name,
            coalesce((
              select json_agg(json_build_object(
                'id', s.id, 'size', s.size, 'qty', s.qty,
                'cost', s.cost::float8, 'price', s.price::float8
              ) order by s.size)
              from tire_sizes s where s.company_id = co.id
            ), '[]') as sizes
          from companies co
        ) c
      ), '[]') as companies,
      coalesce((
        select json_agg(json_build_object(
          'id', x.id, 'cid', x.company_id, 'sid', x.size_id,
          'company', x.company_name, 'size', x.size, 'qty', x.qty,
          'price', x.price::float8, 'cost', x.cost::float8, 'date', x.sold_at
        ) order by x.sold_at desc)
        from (select * from sales order by sold_at desc limit 1000) x
      ), '[]') as sales,
      -- Totals over ALL sales (the list above is capped at the latest 1000).
      (select json_build_object(
        'revenue', coalesce(sum(qty * price), 0)::float8,
        'cost',    coalesce(sum(qty * cost), 0)::float8,
        'count',   count(*)
      ) from sales) as totals
  `);
  return rows[0];
}
