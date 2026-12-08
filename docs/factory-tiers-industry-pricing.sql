-- Industry plans on the new tiers (Dec 2026). Applied as migration `factory_tiers_industry_pricing`, after `factory_tiers`.
--   * Business industry plans: half price, rounded to a $_9 figure (99->49, 129->59, 149->69, 199->99, 249->119,
--     299->149, 349->169). Included credits are unchanged.
--   * Personal services (12, incl. Personal Assistant) move to the shared Basic tier `personal_basic` ($49, 5 tools).
--     Their old per-service plans are retired (active = false), not deleted.
-- Source of truth for the onboarding industries is app/lib/onboarding/catalog-data.ts (docs/factory-industry-onboarding.sql
-- is regenerated from it); recycling is seeded in docs/factory-verticals.sql.

update public.factory_plans p set monthly_price_cents = v.cents
from (values
  ('real_estate_base', 11900), ('financial_advising_base', 16900), ('health_care_base', 16900), ('home_repair_base', 9900),
  ('construction_base', 14900), ('re_investor_base', 9900), ('barbershop_base', 4900), ('car_detailing_base', 4900),
  ('cleaning_service_base', 5900), ('debris_removal_base', 6900), ('landscaping_base', 6900), ('sales_rep_base', 4900),
  ('retail_store_base', 6900), ('pet_sitting_base', 4900), ('consignment_base', 6900), ('ecommerce_base', 9900),
  ('social_builder_base', 4900), ('general_base', 6900), ('recycling_base', 14900)
) as v(code, cents)
where p.code = v.code;

update public.factory_verticals set plan_code = 'personal_basic'
where code in ('privacy_tools', 'scheduling_tools', 'elder_care', 'news_tools', 'email_management', 'travel_agent',
               'stock_agent', 'shopping_agent', 'legal_agent', 'security_agent', 'home_automation', 'personal_assistant');

update public.factory_plans set active = false
where code in ('privacy_tools_base', 'scheduling_tools_base', 'elder_care_base', 'news_tools_base', 'email_management_base',
               'travel_agent_base', 'stock_agent_base', 'shopping_agent_base', 'legal_agent_base', 'security_agent_base',
               'home_automation_base', 'personal_assistant_max')
  and not exists (select 1 from public.factory_subscriptions s where s.plan_id = factory_plans.id)
  and not exists (select 1 from public.factory_verticals v where v.plan_code = factory_plans.code);
