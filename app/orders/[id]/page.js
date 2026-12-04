import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getOrder, getOrderItems, itemStatusLabel } from '@/lib/queries';
import { createProductionItem } from '@/app/actions';
import Messages, { StatusBadge } from '@/app/Messages';

export const dynamic = 'force-dynamic';

export default async function OrderPage({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  const orderId = Number(id);
  if (!Number.isInteger(orderId)) notFound();
  const order = await getOrder(orderId);
  if (!order) notFound();
  const items = await getOrderItems(orderId);
  const remaining = order.quantity_planned - items.length;
  const suggested = `PO${orderId}-${String(items.length + 1).padStart(3, '0')}`;

  return (
    <>
      <p><Link href="/">← All production orders</Link></p>
      <h1>Production order PO-{order.production_order_id}</h1>
      <Messages ok={sp.ok} error={sp.error} />

      <section className="card" aria-labelledby="details-h">
        <h2 id="details-h">Order details</h2>
        <dl className="grid">
          <div><dt>Status</dt><dd><StatusBadge label={order.order_status} /></dd></div>
          <div><dt>Customer</dt><dd>{order.customer_name ?? '—'}</dd></div>
          <div><dt>Sales order</dt><dd>SO-{order.sales_order_id ?? '—'}</dd></div>
          <div><dt>Item</dt><dd>{order.item_code} – {order.item_name}</dd></div>
          <div><dt>Routing revision</dt><dd>Rev {order.revision_no}</dd></div>
          <div><dt>Units planned</dt><dd>{order.quantity_planned}</dd></div>
          <div><dt>Units remaining to create</dt><dd>{remaining}</dd></div>
        </dl>
      </section>

      <section className="card" aria-labelledby="create-h">
        <h2 id="create-h">Create a unit barcode</h2>
        {order.order_status === 'Completed' ? (
          <p className="alert alert-ok">This order is Completed. No more units can be added.</p>
        ) : remaining <= 0 ? (
          <p className="alert alert-warn">All {order.quantity_planned} planned units already have barcodes.</p>
        ) : (
          <form className="inline" action={createProductionItem}>
            <input type="hidden" name="production_order_id" value={orderId} />
            <div className="field">
              <label htmlFor="barcode">Barcode <span className="req" aria-hidden="true">*</span></label>
              <input id="barcode" name="barcode" type="text" required maxLength={50}
                     defaultValue={sp.barcode ?? suggested} aria-describedby="barcode-hint" autoComplete="off" />
              <span id="barcode-hint" className="hint">3–50 characters: letters, numbers, hyphens. Must be unique.</span>
            </div>
            <button type="submit">Create unit</button>
          </form>
        )}
      </section>

      <section aria-labelledby="units-h">
        <h2 id="units-h">Units ({items.length} of {order.quantity_planned})</h2>
        {items.length === 0 ? <p>No units created yet.</p> : (
          <div className="table-scroll">
            <table>
              <caption className="sr-only">Units for production order {orderId}</caption>
              <thead><tr><th scope="col">Barcode</th><th scope="col">Steps done</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.production_item_id}>
                    <th scope="row"><Link href={`/track?barcode=${encodeURIComponent(it.barcode)}`}>{it.barcode}</Link></th>
                    <td>{it.steps_done} of {it.steps_total}</td>
                    <td><StatusBadge label={itemStatusLabel(it)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
