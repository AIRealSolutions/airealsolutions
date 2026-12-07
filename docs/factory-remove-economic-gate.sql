-- Remove the Economic Gate step from the Factory assembly line (Marc, 2026-12-07).
-- Projects now go from AI Product Synthesis straight to Architecture. Saved economics numbers
-- (factory_project_economics) are kept; only the assembly-line step goes.
delete from public.factory_project_assembly where stage_code = 'economics';
delete from public.factory_assembly_stages where code = 'economics';
