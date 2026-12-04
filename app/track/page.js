import Link from 'next/link';
import { getItemByBarcode, getItemSteps, getEmployees, getDefectCodes, itemStatusLabel } from '@/lib/queries';
import { completeStep } from '@/app/actions';
import Messages, { StatusBadge } from '@/app/Messages';

export const dynamic = 'force-dynamic';

function fmt(ts) {
  return ts ? new Date(ts).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', dateStyle: 'short', timeStyle: 'short' }) : '';
}

function stepStatus(s, nextId) {
  if (s.activity_status === 'Completed') return { label: 'Done', cls: 'b-ok' };
  if (s.activity_status === 'Failed') return { label: 'Failed inspection', cls: 'b-err' };
  if (s.routing_step_id === nextId) return { label: 'Next', cls: 'b-warn' };
  return { label: 'Pending', cls: 'b-neutral' };
}

export default async function TrackPage({ searchParams }) {
  const sp = await searchParams;
  const barcode = typeof sp.barcode === 'string' ? sp.barcode.trim() : '';
  const item = barcode ? await getItemByBarcode(barcode) : null;

  let steps = [], employees = [], defects = [], next = null;
  if (item) {
    [steps, employees, defects] = await Promise.all([
      getItemSteps(item.production_item_id, item.routing_id), getEmployees(), getDefectCodes(),
    ]);
    next = item.on_hold ? null : steps.find((s) => s.activity_status !== 'Completed') ?? null;
  }
  const operators = employees.filter((e) => e.role !== 'Quality Inspector');
  const inspectors = employees.filter((e) => e.role === 'Quality Inspector');
  const failed = steps.find((s) => s.activity_status === 'Failed');

  return (
    <>
      <h1>Track a production unit</h1>
      <p className="lead">Scan or type a unit barcode to see its routing and record the next step.</p>
      <Messages ok={sp.ok} error={sp.error} />

      <section className="card" aria-labelledby="find-h">
        <h2 id="find-h">Find unit</h2>
        <form className="inline" method="get" role="search">
          <div className="field">
            <label htmlFor="barcode">Unit barcode</label>
            <input id="barcode" name="barcode" type="search" defaultValue={barcode} required autoComplete="off" />
          </div>
          <button type="submit">Look up</button>
        </form>
      </section>

      {barcode && !item && (
        <div className="alert alert-err" role="alert">No unit found with barcode “{barcode}”. Check the barcode or create the unit from its <Link href="/">production order</Link>.</div>
      )}

      {item && (
        <>
          <section className="card" aria-labelledby="unit-h">
            <h2 id="unit-h">Unit {item.barcode}</h2>
            <dl className="grid">
              <div><dt>Status</dt><dd><StatusBadge label={itemStatusLabel(item)} /></dd></div>
              <div><dt>Progress</dt><dd>Step {Math.min(item.steps_done + (item.on_hold ? 1 : 0), item.steps_total)} of {item.steps_total}</dd></div>
              <div><dt>Item</dt><dd>{item.item_code} – {item.item_name}</dd></div>
              <div><dt>Routing revision</dt><dd>Rev {item.revision_no}</dd></div>
              <div><dt>Production order</dt><dd><Link href={`/orders/${item.production_order_id}`}>PO-{item.production_order_id}</Link></dd></div>
              <div><dt>Customer</dt><dd>{item.customer_name ?? '—'}</dd></div>
            </dl>
          </section>

          <section className="card" aria-labelledby="action-h">
            <h2 id="action-h">Next action</h2>
            {failed ? (
              <div className="alert alert-err">
                <strong>On hold.</strong> Inspection failed at step {failed.sequence_no} – {failed.operation_name}
                {failed.defect_codes ? ` (defect ${failed.defect_codes})` : ''}. A production supervisor must authorize rework
                before this unit can continue. It cannot be packaged or shipped.
              </div>
            ) : !next ? (
              <div className="alert alert-ok"><strong>Complete.</strong> All {item.steps_total} steps are done and every required inspection passed. This unit is ready to ship.</div>
            ) : (
              <form action={completeStep}>
                <input type="hidden" name="barcode" value={item.barcode} />
                <input type="hidden" name="routing_step_id" value={next.routing_step_id} />
                <p>Step {next.sequence_no}: <strong>OP-{next.operation_id} {next.operation_name}</strong>
                  {next.requires_inspection ? ' · inspection required' : ''}</p>
                <div className="inline" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-end' }}>
                  <div className="field">
                    <label htmlFor="employee_id">Performed by <span className="req" aria-hidden="true">*</span></label>
                    <select id="employee_id" name="employee_id" required defaultValue="">
                      <option value="" disabled>Select employee</option>
                      {operators.map((e) => <option key={e.employee_id} value={e.employee_id}>{e.employee_name} ({e.role})</option>)}
                    </select>
                  </div>
                  {next.requires_inspection && (
                    <>
                      <div className="field">
                        <label htmlFor="inspector_id">Inspector <span className="req" aria-hidden="true">*</span></label>
                        <select id="inspector_id" name="inspector_id" required defaultValue="">
                          <option value="" disabled>Select inspector</option>
                          {inspectors.map((e) => <option key={e.employee_id} value={e.employee_id}>{e.employee_name}</option>)}
                        </select>
                      </div>
                      <fieldset>
                        <legend>Inspection result <span className="req" aria-hidden="true">*</span></legend>
                        <div className="radio-row">
                          <label><input type="radio" name="result" value="Pass" required /> Pass</label>
                          <label><input type="radio" name="result" value="Fail" /> Fail</label>
                        </div>
                      </fieldset>
                      <div className="field">
                        <label htmlFor="defect_code">Defect code</label>
                        <select id="defect_code" name="defect_code" defaultValue="" aria-describedby="defect-hint">
                          <option value="">None</option>
                          {defects.map((d) => <option key={d.defect_code} value={d.defect_code}>{d.defect_code} – {d.description}</option>)}
                        </select>
                        <span id="defect-hint" className="hint">Required when the result is Fail.</span>
                      </div>
                    </>
                  )}
                  <button type="submit">Complete step {next.sequence_no}</button>
                </div>
                {employees.length === 0 && (
                  <p className="alert alert-warn">No employees found. Run sql/app_seed.sql in Supabase first.</p>
                )}
              </form>
            )}
          </section>

          <section aria-labelledby="route-h">
            <h2 id="route-h">Routing steps</h2>
            <div className="table-scroll">
              <table>
                <caption className="sr-only">Routing steps for unit {item.barcode} with status and inspection results</caption>
                <thead>
                  <tr>
                    <th scope="col">Seq.</th><th scope="col">Operation</th><th scope="col">Inspection</th>
                    <th scope="col">Status</th><th scope="col">Performed by</th><th scope="col">Result</th><th scope="col">Completed</th>
                  </tr>
                </thead>
                <tbody>
                  {steps.map((s) => {
                    const st = stepStatus(s, next?.routing_step_id);
                    return (
                      <tr key={s.routing_step_id} className={st.label === 'Next' ? 'is-next' : undefined}>
                        <td>{s.sequence_no}</td>
                        <th scope="row">OP-{s.operation_id} {s.operation_name}</th>
                        <td>{s.requires_inspection ? 'Required' : 'No'}</td>
                        <td><span className={`badge ${st.cls}`}>{st.label}</span></td>
                        <td>{s.operator_name ?? ''}</td>
                        <td>{s.inspection_result ? `${s.inspection_result}${s.inspector_name ? ` · ${s.inspector_name}` : ''}${s.defect_codes ? ` · ${s.defect_codes}` : ''}` : ''}</td>
                        <td>{fmt(s.end_time)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
