-- =====================================================================
-- Run in DBeaver during the demo to show the app's changes in the database.
-- =====================================================================
set search_path to ppm;

-- 1. Units created through the app
select pi.production_item_id, pi.barcode, pi.production_order_id, po.order_status
from production_item pi join production_order po using (production_order_id)
order by pi.production_item_id desc;

-- 2. Steps recorded for one unit (change the barcode)
select pi.barcode, rs.sequence_no, o.operation_name, e.employee_name,
       oa.activity_status, oa.end_time, i.result, insp.employee_name as inspector, d.defect_code
from operation_activity oa
join production_item pi using (production_item_id)
join routing_step rs using (routing_step_id)
join operation o using (operation_id)
join employee e on e.employee_id = oa.employee_id
left join inspection i on i.activity_id = oa.activity_id
left join employee insp on insp.employee_id = i.inspector_id
left join inspection_defect d on d.inspection_id = i.inspection_id
where pi.barcode = 'PO4201-001'
order by rs.sequence_no;

-- 3. Production order statuses
select production_order_id, quantity_planned, order_status from production_order order by 1;
