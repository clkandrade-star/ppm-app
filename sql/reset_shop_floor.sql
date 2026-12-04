-- =====================================================================
-- OPTIONAL: clears everything the app recorded so you can redo the demo.
-- Deletes units, activities and inspections; resets order statuses to Planned.
-- Master data (items, routings, orders, employees) is untouched.
-- =====================================================================
begin;
set search_path to ppm;
delete from correction;
update operation_activity set rework_authorization_id = null;
delete from rework_authorization;
delete from inspection_defect;
delete from inspection;
delete from operation_activity;
delete from production_item;
update production_order set order_status = 'Planned';
commit;
