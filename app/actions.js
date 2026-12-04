'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { transaction, RuleError } from '@/lib/db';

const BARCODE_RE = /^[A-Z0-9][A-Z0-9-]{2,49}$/;

function back(path, params) {
  const qs = new URLSearchParams(params).toString();
  redirect(`${path}${path.includes('?') ? '&' : '?'}${qs}`);
}

// ---------------------------------------------------------------------
// Transaction 1: create a production item (unit) for a production order.
// Rules: order exists and is not Completed; barcode required, 3-50 chars,
// letters/digits/hyphens, unique; items created cannot exceed quantity_planned.
// DB: INSERT production_item; UPDATE production_order.order_status Planned -> In Progress.
// ---------------------------------------------------------------------
export async function createProductionItem(formData) {
  const orderId = Number(formData.get('production_order_id'));
  const barcode = String(formData.get('barcode') ?? '').trim().toUpperCase();
  const path = `/orders/${orderId}`;
  let message;

  try {
    if (!barcode) throw new RuleError('Barcode is required.');
    if (!BARCODE_RE.test(barcode))
      throw new RuleError('Barcode must be 3–50 characters: letters, numbers and hyphens only.');

    message = await transaction(async (db) => {
      const po = (await db.query(
        `select production_order_id, quantity_planned::int as qty, order_status
           from ppm.production_order where production_order_id = $1 for update`, [orderId])).rows[0];
      if (!po) throw new RuleError(`Production order ${orderId} does not exist.`);
      if (po.order_status === 'Completed')
        throw new RuleError(`Production order ${orderId} is already Completed.`);

      const { n } = (await db.query(
        `select count(*)::int as n from ppm.production_item where production_order_id = $1`, [orderId])).rows[0];
      if (n >= po.qty)
        throw new RuleError(`Cannot create more items: order ${orderId} plans ${po.qty} units and ${n} already exist.`);

      const dup = await db.query(`select 1 from ppm.production_item where upper(barcode) = $1`, [barcode]);
      if (dup.rowCount) throw new RuleError(`Barcode ${barcode} is already in use. Enter a unique barcode.`);

      await db.query(
        `insert into ppm.production_item (production_order_id, barcode) values ($1, $2)`, [orderId, barcode]);
      if (po.order_status === 'Planned')
        await db.query(
          `update ppm.production_order set order_status = 'In Progress' where production_order_id = $1`, [orderId]);
      return `Item ${barcode} created for production order ${orderId} (${n + 1} of ${po.qty}).`;
    });
  } catch (err) {
    if (err instanceof RuleError) back(path, { error: err.message, barcode });
    console.error(err);
    back(path, { error: 'The item could not be saved because of a database error. Try again.', barcode });
  }
  revalidatePath('/');
  revalidatePath(path);
  back(path, { ok: message });
}

// ---------------------------------------------------------------------
// Transaction 2: complete the next routing step for an item, recording an
// inspection when the step requires one.
// Rules: steps must be completed in sequence; an item with a failed
// inspection is on hold and cannot continue (rework authorization needed);
// operator required; inspection steps need a Quality Inspector, a Pass/Fail
// result, and a defect code when the result is Fail.
// DB: INSERT operation_activity; INSERT inspection; INSERT inspection_defect;
// UPDATE production_order.order_status -> Completed when every unit is done.
// ---------------------------------------------------------------------
export async function completeStep(formData) {
  const barcode = String(formData.get('barcode') ?? '').trim();
  const stepId = Number(formData.get('routing_step_id'));
  const operatorId = Number(formData.get('employee_id')) || null;
  const inspectorId = Number(formData.get('inspector_id')) || null;
  const result = String(formData.get('result') ?? '');
  const defectCode = String(formData.get('defect_code') ?? '');
  const path = `/track?barcode=${encodeURIComponent(barcode)}`;
  let message;

  try {
    message = await transaction(async (db) => {
      const item = (await db.query(
        `select pi.production_item_id, pi.production_order_id, po.routing_id
           from ppm.production_item pi
           join ppm.production_order po on po.production_order_id = pi.production_order_id
          where upper(pi.barcode) = upper($1)
          for update of pi`, [barcode])).rows[0];
      if (!item) throw new RuleError(`No production item found with barcode ${barcode}.`);

      const hold = await db.query(
        `select 1 from ppm.operation_activity
          where production_item_id = $1 and activity_status = 'Failed'`, [item.production_item_id]);
      if (hold.rowCount)
        throw new RuleError('This item is on hold after a failed inspection. A supervisor must authorize rework before it can continue.');

      const next = (await db.query(
        `select rs.routing_step_id, rs.sequence_no, rs.requires_inspection, o.operation_name
           from ppm.routing_step rs
           join ppm.operation o on o.operation_id = rs.operation_id
          where rs.routing_id = $1
            and not exists (select 1 from ppm.operation_activity oa
                             where oa.production_item_id = $2
                               and oa.routing_step_id = rs.routing_step_id
                               and oa.activity_status = 'Completed')
          order by rs.sequence_no limit 1`, [item.routing_id, item.production_item_id])).rows[0];
      if (!next) throw new RuleError('All routing steps for this item are already complete.');
      if (next.routing_step_id !== stepId)
        throw new RuleError(`Steps must be completed in order. The next step is ${next.sequence_no} – ${next.operation_name}.`);

      if (!operatorId) throw new RuleError('Select the employee who performed this step.');
      const op = await db.query(`select 1 from ppm.employee where employee_id = $1`, [operatorId]);
      if (!op.rowCount) throw new RuleError('The selected employee does not exist.');

      if (next.requires_inspection) {
        if (!inspectorId) throw new RuleError('This step requires an inspection. Select the inspector.');
        const insp = (await db.query(`select role from ppm.employee where employee_id = $1`, [inspectorId])).rows[0];
        if (!insp || insp.role !== 'Quality Inspector')
          throw new RuleError('Only a Quality Inspector can record an inspection result.');
        if (result !== 'Pass' && result !== 'Fail') throw new RuleError('Select an inspection result: Pass or Fail.');
        if (result === 'Fail' && !defectCode) throw new RuleError('A failed inspection needs a defect code.');
        if (result === 'Pass' && defectCode)
          throw new RuleError('A passing inspection cannot have a defect code. Clear the defect code or select Fail.');
        if (defectCode) {
          const dc = await db.query(`select 1 from ppm.defect_code where defect_code = $1`, [defectCode]);
          if (!dc.rowCount) throw new RuleError(`Defect code ${defectCode} does not exist.`);
        }
      }

      const status = next.requires_inspection && result === 'Fail' ? 'Failed' : 'Completed';
      const { activity_id } = (await db.query(
        `insert into ppm.operation_activity
           (production_item_id, routing_step_id, employee_id, attempt_no, start_time, end_time, activity_status)
                  values ($1, $2, $3, 1, now(), now(), $4)
         on conflict (production_item_id, routing_step_id, attempt_no) do update
           set employee_id = excluded.employee_id, end_time = now(), activity_status = excluded.activity_status,
               start_time = coalesce(ppm.operation_activity.start_time, excluded.start_time)
         returning activity_id`,
        [item.production_item_id, next.routing_step_id, operatorId, status])).rows[0];

      if (next.requires_inspection) {
        const { inspection_id } = (await db.query(
          `insert into ppm.inspection (activity_id, inspector_id, inspection_time, result)
           values ($1, $2, now(), $3) returning inspection_id`, [activity_id, inspectorId, result])).rows[0];
        if (result === 'Fail')
          await db.query(
            `insert into ppm.inspection_defect (inspection_id, defect_code) values ($1, $2)`, [inspection_id, defectCode]);
      }

      if (status === 'Failed')
        return `Inspection FAILED at step ${next.sequence_no} (${defectCode}). Item ${barcode} is now on hold.`;

      // Close the production order when every planned unit has finished every step.
      const done = (await db.query(
        `select po.quantity_planned::int as qty,
                count(pi.production_item_id) filter (where
                  (select count(distinct oa.routing_step_id) from ppm.operation_activity oa
                    where oa.production_item_id = pi.production_item_id and oa.activity_status = 'Completed')
                  = (select count(*) from ppm.routing_step rs where rs.routing_id = po.routing_id))::int as complete
           from ppm.production_order po
           left join ppm.production_item pi on pi.production_order_id = po.production_order_id
          where po.production_order_id = $1
          group by po.quantity_planned`, [item.production_order_id])).rows[0];
      if (done.complete >= done.qty) {
        await db.query(
          `update ppm.production_order set order_status = 'Completed' where production_order_id = $1`,
          [item.production_order_id]);
        return `Step ${next.sequence_no} completed. All ${done.qty} units of production order ${item.production_order_id} are done; the order is now Completed.`;
      }
      return `Step ${next.sequence_no} – ${next.operation_name} completed${next.requires_inspection ? ' (inspection passed)' : ''}.`;
    });
  } catch (err) {
    if (err instanceof RuleError) back(path, { error: err.message });
    console.error(err);
    back(path, { error: 'The step could not be saved because of a database error. Try again.' });
  }
  revalidatePath('/');
  back(path, { ok: message });
}
