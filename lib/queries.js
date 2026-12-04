import 'server-only';
import { query } from './db';

// Derived status of each production item (counts only attempt-1 activities;
// rework is outside the MVP).
//   steps_total  = number of steps in the order's routing revision
//   steps_done   = steps with a 'Completed' activity
//   on_hold      = a step has a 'Failed' activity (failed inspection) and no completion
const ITEM_STATUS_SQL = `
  select pi.production_item_id, pi.barcode, pi.production_order_id,
         (select count(*) from ppm.routing_step rs where rs.routing_id = po.routing_id)::int as steps_total,
         (select count(distinct oa.routing_step_id) from ppm.operation_activity oa
            where oa.production_item_id = pi.production_item_id
              and oa.activity_status = 'Completed')::int as steps_done,
         exists (select 1 from ppm.operation_activity f
                  where f.production_item_id = pi.production_item_id
                    and f.activity_status = 'Failed'
                    and not exists (select 1 from ppm.operation_activity c
                                     where c.production_item_id = f.production_item_id
                                       and c.routing_step_id = f.routing_step_id
                                       and c.activity_status = 'Completed')) as on_hold
  from ppm.production_item pi
  join ppm.production_order po on po.production_order_id = pi.production_order_id`;

export function itemStatusLabel(it) {
  if (it.on_hold) return 'On hold – failed inspection';
  if (it.steps_done >= it.steps_total) return 'Complete – ready to ship';
  if (it.steps_done === 0) return 'Not started';
  return 'In progress';
}

export async function getOrders({ q = '', status = '' } = {}) {
  return query(
    `with st as (${ITEM_STATUS_SQL})
     select po.production_order_id, po.order_status, po.quantity_planned::int as quantity_planned,
            po.release_date, i.item_code, i.item_name, r.revision_no,
            so.sales_order_id, so.customer_name,
            (select count(*) from st where st.production_order_id = po.production_order_id)::int as items_created,
            (select count(*) from st where st.production_order_id = po.production_order_id
                                       and st.steps_done >= st.steps_total)::int as items_complete,
            (select count(*) from st where st.production_order_id = po.production_order_id
                                       and st.on_hold)::int as items_on_hold
     from ppm.production_order po
     join ppm.routing r on r.routing_id = po.routing_id
     join ppm.item i on i.item_id = r.item_id
     left join ppm.production_allocation pa on pa.production_order_id = po.production_order_id
     left join ppm.sales_order_line sol on sol.sales_order_line_id = pa.sales_order_line_id
     left join ppm.sales_order so on so.sales_order_id = sol.sales_order_id
     where ($1 = '' or po.production_order_id::text ilike '%' || $1 || '%'
                    or so.customer_name ilike '%' || $1 || '%'
                    or i.item_code ilike '%' || $1 || '%'
                    or so.sales_order_id::text ilike '%' || $1 || '%')
       and ($2 = '' or po.order_status = $2)
     order by po.production_order_id`,
    [q.trim(), status]
  );
}

export async function getOrder(id) {
  const rows = await query(
    `select po.production_order_id, po.order_status, po.quantity_planned::int as quantity_planned,
            po.release_date, po.routing_id, i.item_code, i.item_name, r.revision_no,
            so.sales_order_id, so.customer_name, sol.quantity_ordered::int as quantity_ordered
     from ppm.production_order po
     join ppm.routing r on r.routing_id = po.routing_id
     join ppm.item i on i.item_id = r.item_id
     left join ppm.production_allocation pa on pa.production_order_id = po.production_order_id
     left join ppm.sales_order_line sol on sol.sales_order_line_id = pa.sales_order_line_id
     left join ppm.sales_order so on so.sales_order_id = sol.sales_order_id
     where po.production_order_id = $1`,
    [id]
  );
  return rows[0] ?? null;
}

export async function getOrderItems(orderId) {
  return query(`${ITEM_STATUS_SQL} where pi.production_order_id = $1 order by pi.barcode`, [orderId]);
}

export async function getItemByBarcode(barcode) {
  const rows = await query(
    `with st as (${ITEM_STATUS_SQL})
     select st.*, po.routing_id, po.order_status, i.item_code, i.item_name, r.revision_no,
            so.sales_order_id, so.customer_name
     from st
     join ppm.production_order po on po.production_order_id = st.production_order_id
     join ppm.routing r on r.routing_id = po.routing_id
     join ppm.item i on i.item_id = r.item_id
     left join ppm.production_allocation pa on pa.production_order_id = po.production_order_id
     left join ppm.sales_order_line sol on sol.sales_order_line_id = pa.sales_order_line_id
     left join ppm.sales_order so on so.sales_order_id = sol.sales_order_id
     where upper(st.barcode) = upper($1)`,
    [barcode.trim()]
  );
  return rows[0] ?? null;
}

// Routing steps for an item with what happened at each one.
export async function getItemSteps(itemId, routingId) {
  return query(
    `select rs.routing_step_id, rs.sequence_no, rs.requires_inspection,
            o.operation_id, o.operation_name,
            oa.activity_id, oa.activity_status, oa.end_time,
            e.employee_name as operator_name,
            ins.result as inspection_result, insp.employee_name as inspector_name,
            (select string_agg(d.defect_code, ', ') from ppm.inspection_defect d
              where d.inspection_id = ins.inspection_id) as defect_codes
     from ppm.routing_step rs
     join ppm.operation o on o.operation_id = rs.operation_id
     left join ppm.operation_activity oa
            on oa.routing_step_id = rs.routing_step_id
           and oa.production_item_id = $1 and oa.attempt_no = 1
     left join ppm.employee e on e.employee_id = oa.employee_id
     left join ppm.inspection ins on ins.activity_id = oa.activity_id
     left join ppm.employee insp on insp.employee_id = ins.inspector_id
     where rs.routing_id = $2
     order by rs.sequence_no`,
    [itemId, routingId]
  );
}

export async function getEmployees() {
  return query(`select employee_id, employee_name, role from ppm.employee order by role, employee_name`);
}

export async function getDefectCodes() {
  return query(`select defect_code, description from ppm.defect_code order by defect_code`);
}
