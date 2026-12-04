-- =====================================================================
-- Test data the app needs that the Group 4 data load did not include.
-- Run ONCE in the Supabase SQL Editor (after ppm_schema.sql and
-- ppm_group4_data.sql). Safe to re-run: it skips rows that already exist.
-- =====================================================================
set search_path to ppm;

insert into employee (employee_name, role)
select v.name, v.role
from (values
  ('Maria Lopez',   'Machine Operator'),
  ('James Carter',  'Assembly Technician'),
  ('Priya Nair',    'Assembly Technician'),
  ('Daniel Kim',    'Packing/Shipping Clerk'),
  ('Angela Torres', 'Quality Inspector'),
  ('Kevin Brooks',  'Quality Inspector'),
  ('Robert Chen',   'Production Supervisor')
) as v(name, role)
where not exists (select 1 from employee e where e.employee_name = v.name);

insert into defect_code (defect_code, description, category, severity) values
  ('DIM-01', 'Dimension out of tolerance',          'Dimensional', 'Major'),
  ('ALN-01', 'Clamp misaligned',                    'Assembly',    'Major'),
  ('TRQ-01', 'Nut torque outside specification',    'Assembly',    'Major'),
  ('LD-01',  'Failed load / stability test',        'Performance', 'Critical'),
  ('INS-01', 'Rubber insert missing or damaged',    'Assembly',    'Minor'),
  ('LBL-01', 'Missing or incorrect label',          'Packaging',   'Minor')
on conflict (defect_code) do nothing;

select role, count(*) from employee group by role order by role;
