-- Charge Factory Credits when a project gets its own GitHub repository.
-- Applied to the AIrealsolutions.com Supabase project as migration `factory_repo_credits`.
--
-- Rule: starting a GitHub repo for a Factory project costs 100 credits, paid by the project's owner
-- (factory_projects.created_by), not by the admin who clicks "Create repository".
--
-- The server's provisioning step (app/lib/integrations/provision.ts) calls this with the service-role key:
--   'charge' right before it asks GitHub for the repo. A project that has already paid (and was not refunded)
--            is not charged again, so retries are free. Raises P0402 when the owner's balance is short.
--   'refund' if GitHub then fails, returning whatever this project paid for its repo.
-- Ledger rows carry metadata.kind = 'github_repo' so the net paid per project can be computed.

create or replace function public.factory_repo_charge(p_project uuid, p_credits bigint, p_action text)
returns bigint
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_org uuid;
  v_name text;
  v_paid bigint;
  v_balance bigint;
begin
  if p_action not in ('charge', 'refund') then
    raise exception 'Invalid action %.', p_action using errcode = '22023';
  end if;
  select created_by, organization_id, name into v_owner, v_org, v_name from public.factory_projects where id = p_project;
  if not found then
    raise exception 'Project not found.' using errcode = 'P0002';
  end if;
  if v_owner is null then
    raise exception 'This project has no owner to charge.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('factory_wallet:' || v_owner::text, 0));
  select -coalesce(sum(credits), 0) into v_paid
  from public.factory_credit_ledger
  where project_id = p_project and metadata->>'kind' = 'github_repo';

  if p_action = 'refund' then
    if v_paid <= 0 then return 0; end if;
    insert into public.factory_credit_ledger(organization_id, project_id, user_id, entry_type, credits,
      balance_bucket, description, idempotency_key, metadata)
    values (v_org, p_project, v_owner, 'refund', v_paid, 'included',
      'Refund: GitHub repository for ' || v_name || ' was not created',
      'github_repo:' || p_project || ':' || gen_random_uuid(), jsonb_build_object('kind', 'github_repo'));
    return v_paid;
  end if;

  if v_paid > 0 then return 0; end if; -- already paid for this project's repo
  if p_credits is null or p_credits <= 0 or p_credits > 10000 then
    raise exception 'Invalid credit charge.' using errcode = '22023';
  end if;
  select coalesce(sum(credits), 0) into v_balance from public.factory_credit_ledger where user_id = v_owner;
  if v_balance < p_credits then
    raise exception 'Not enough Factory Credits: a GitHub repository costs %, the project owner''s balance is %.', p_credits, v_balance
      using errcode = 'P0402';
  end if;
  insert into public.factory_credit_ledger(organization_id, project_id, user_id, entry_type, credits,
    balance_bucket, description, idempotency_key, metadata)
  values (v_org, p_project, v_owner, 'usage', -p_credits, 'included',
    'GitHub repository for ' || v_name,
    'github_repo:' || p_project || ':' || gen_random_uuid(), jsonb_build_object('kind', 'github_repo'));
  return p_credits;
end;
$$;

revoke all on function public.factory_repo_charge(uuid, bigint, text) from public, anon, authenticated;
grant execute on function public.factory_repo_charge(uuid, bigint, text) to service_role;
