-- The Office: delete a business and everything about it, in one transaction. Owner only.
-- Run after office-phase8.sql (uses public.office_role()). Safe to run more than once.
--
-- Removed: the business, its Incubator venture, plans and reviews, readiness checklists, advisor chats,
-- repo syncs, goals, tasks (and their reminders), reminders, notes, time blocks, feed sources and items,
-- CRM pipelines, deals and activities, contacts that belong to no other business, brand kit, content
-- and publications, connected social accounts, and Library assets (the app then deletes the files).
-- Kept on purpose: money records (customers, products, invoices, payments, subscriptions, bills,
-- expenses, journal lines, bank transactions, rules) stay in the books, untagged; the Agents Desk log
-- of AI runs stays for cost history; a linked Factory project stays (delete it from My Factory).

create or replace function public.office_delete_business(p_business uuid, p_confirm_name text)
returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  b public.office_businesses;
  n jsonb := '{}'::jsonb;
  c integer;
  paths text[];
begin
  if (select public.office_role()) is distinct from 'owner' then
    raise exception 'Only the owner can delete a business.' using errcode = '42501';
  end if;
  select * into b from public.office_businesses where id = p_business;
  if not found then raise exception 'Business not found.' using errcode = 'P0002'; end if;
  if b.relationship = 'parent' then raise exception 'The parent company can''t be deleted.' using errcode = '22023'; end if;
  if lower(trim(coalesce(p_confirm_name, ''))) <> lower(trim(b.name)) then
    raise exception 'Type the business name exactly to confirm.' using errcode = '22023';
  end if;

  delete from public.office_tasks where business_id = b.id;           get diagnostics c = row_count; n := n || jsonb_build_object('tasks', c);
  delete from public.office_reminders where business_id = b.id;       get diagnostics c = row_count; n := n || jsonb_build_object('reminders', c);
  delete from public.office_notes where business_id = b.id;           get diagnostics c = row_count; n := n || jsonb_build_object('notes', c);
  -- Deals first: a deal's pipeline can't be removed while deals point at it.
  delete from public.office_deals
   where business_id = b.id or pipeline_id in (select id from public.office_pipelines where business_id = b.id);
  get diagnostics c = row_count; n := n || jsonb_build_object('deals', c);
  -- Contacts that belong only to this business and have no deal elsewhere.
  delete from public.office_contacts k
   where exists (select 1 from public.office_contact_businesses x where x.contact_id = k.id and x.business_id = b.id)
     and not exists (select 1 from public.office_contact_businesses x where x.contact_id = k.id and x.business_id <> b.id)
     and not exists (select 1 from public.office_deals d where d.contact_id = k.id);
  get diagnostics c = row_count; n := n || jsonb_build_object('contacts', c);
  delete from public.office_social_accounts where business_id = b.id; get diagnostics c = row_count; n := n || jsonb_build_object('social_accounts', c);
  with gone as (delete from public.office_assets where business_id = b.id returning storage_path)
  select coalesce(array_agg(storage_path), '{}') into paths from gone;
  n := n || jsonb_build_object('assets', coalesce(array_length(paths, 1), 0));
  delete from public.office_businesses where id = b.id;   -- cascades to everything else tied to it
  return jsonb_build_object('name', b.name, 'removed', n, 'storage_paths', to_jsonb(paths));
end $$;

revoke all on function public.office_delete_business(uuid, text) from public, anon;
grant execute on function public.office_delete_business(uuid, text) to authenticated;
