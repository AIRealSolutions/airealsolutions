-- Client package line-up (Dec 2026): three personal and three business tiers.
-- Applied to the AIrealsolutions.com Supabase project as migration `factory_tiers`.
-- Codes match app/factory/dashboard/tiers.ts, so My Factory highlights the client's current tier.
--   tools  -> max_projects (null = unlimited)      users -> max_members (null = unlimited)
-- Personal tiers are capped (no overage); business tiers allow extra usage at $8 per 1,000 credits.
-- The old general plans (starter, builder, growth, managed) had no subscriptions and no vertical using them;
-- they are retired (active = false), not deleted. The 31 industry base plans are unchanged.

insert into public.factory_plans
  (code, name, monthly_price_cents, included_credits, max_projects, max_members, overage_enabled, overage_price_per_1000_credits_cents, active)
values
  ('personal_basic',     'Basic',        4900,  10000,    5,    1, false,   0, true),
  ('personal_household', 'Household',   14900,  30000,   10,    5, false,   0, true),
  ('personal_max',       'Personal Max',49900,  60000, null,    5, false,   0, true),
  ('single_app',         'Single App',   4900,   5000,    1,    2, true,  800, true),
  ('team',               'Team',        19900,  75000,    5,   10, true,  800, true),
  ('enterprise',         'Enterprise',  49900, 100000, null, null, true,  600, true)
on conflict (code) do update set
  name = excluded.name, monthly_price_cents = excluded.monthly_price_cents, included_credits = excluded.included_credits,
  max_projects = excluded.max_projects, max_members = excluded.max_members, overage_enabled = excluded.overage_enabled,
  overage_price_per_1000_credits_cents = excluded.overage_price_per_1000_credits_cents, active = true;

update public.factory_plans set active = false
 where code in ('starter', 'builder', 'growth', 'managed')
   and not exists (select 1 from public.factory_subscriptions s where s.plan_id = factory_plans.id);
