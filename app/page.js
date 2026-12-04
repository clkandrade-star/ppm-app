import Link from 'next/link';
import { getOrders } from '@/lib/queries';
import { StatusBadge } from './Messages';

export const dynamic = 'force-dynamic';

const STATUSES = ['Planned', 'In Progress', 'Completed'];

export default async function OrdersPage({ searchParams }) {
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q : '';
  const status = STATUSES.includes(sp.status) ? sp.status : '';
  const orders = await getOrders({ q, status });

  return (
    <>
      <h1>Production orders</h1>
      <p className="lead">Select an order to create unit barcodes, or track a unit through its routing and inspections.</p>

      <section className="card" aria-labelledby="search-h">
        <h2 id="search-h">Search orders</h2>
        <form className="inline" method="get" role="search">
          <div className="field">
            <label htmlFor="q">Order, customer or item</label>
            <input id="q" name="q" type="search" defaultValue={q} aria-describedby="q-hint" />
            <span id="q-hint" className="hint">e.g. 4201, Pacific, FG4-110</span>
          </div>
          <div className="field">
            <label htmlFor="status">Order status</label>
            <select id="status" name="status" defaultValue={status}>
              <option value="">All statuses</option>
              {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <button type="submit">Search</button>
          {(q || status) && <Link href="/" className="button secondary">Clear</Link>}
        </form>
      </section>

      <p role="status">{orders.length} production order{orders.length === 1 ? '' : 's'} found.</p>
      <div className="table-scroll">
        <table>
          <caption className="sr-only">Production orders with customer, item, routing revision and progress</caption>
          <thead>
            <tr>
              <th scope="col">Production order</th>
              <th scope="col">Sales order / customer</th>
              <th scope="col">Item</th>
              <th scope="col">Routing rev.</th>
              <th scope="col">Units planned</th>
              <th scope="col">Units created</th>
              <th scope="col">Units complete</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.production_order_id}>
                <th scope="row"><Link href={`/orders/${o.production_order_id}`}>PO-{o.production_order_id}</Link></th>
                <td>SO-{o.sales_order_id ?? '—'}<br /><span className="hint">{o.customer_name ?? '—'}</span></td>
                <td>{o.item_code}<br /><span className="hint">{o.item_name}</span></td>
                <td>{o.revision_no}</td>
                <td>{o.quantity_planned}</td>
                <td>{o.items_created}</td>
                <td>{o.items_complete}{o.items_on_hold > 0 && <><br /><span className="badge b-err">{o.items_on_hold} on hold</span></>}</td>
                <td><StatusBadge label={o.order_status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
