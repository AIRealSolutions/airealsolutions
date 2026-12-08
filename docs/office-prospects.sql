-- The Office: Prospect Onboarding (Prospect Scout).
-- Snap a photo of a business (storefront, sign, business card, truck, flyer), the AI reads it into a prospect form,
-- the phone's location fills in the address, an optional website scan finds gaps, and the Opportunity Planner picks
-- products from the Factory catalog. Saving creates the CRM company, contact and deal.
-- Run after office-phase5.sql (CRM) and office-phase8.sql (roles). Safe to run more than once.
--
--   office_prospects   one row per scouted business: the form, where it was taken, what the AI saw,
--                      the website scan, the picked products, and the CRM records it became.

create table if not exists public.office_prospects (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.office_businesses(id) on delete set null,  -- which of our businesses is selling
  status text not null default 'new' check (status in ('new','contacted','onboarding','won','lost','archived')),
  business_name text not null check (length(trim(business_name)) > 0),
  contact_name text,
  contact_title text,
  phone text,
  email text,
  website text,
  street text,
  city text,
  state text,
  zip text,
  industry text not null default 'general',
  services text[] not null default '{}',
  notes text,
  photo_kind text,
  photo_summary text,
  observations text[] not null default '{}',
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),
  place jsonb,                                   -- reverse-geocoded address and nearby named places
  knowledge jsonb,                               -- website scan (onboarding Discovery knowledge base)
  plan jsonb,                                    -- Opportunity Planner: summary, pains, picks, custom, pitch, next_step
  products jsonb not null default '[]'::jsonb,   -- what the owner ticked: [{code, name, kind, monthly_usd, why}]
  monthly_cents bigint not null default 0 check (monthly_cents >= 0),
  company_id uuid references public.office_companies(id) on delete set null,
  contact_id uuid references public.office_contacts(id) on delete set null,
  deal_id uuid references public.office_deals(id) on delete set null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists office_prospects_created_idx on public.office_prospects(created_at desc);
create index if not exists office_prospects_status_idx on public.office_prospects(status);

drop trigger if exists office_prospects_touch on public.office_prospects;
create trigger office_prospects_touch before update on public.office_prospects
  for each row execute function public.office_touch_updated_at();

alter table public.office_prospects enable row level security;
drop policy if exists office_prospects_work on public.office_prospects;
create policy office_prospects_work on public.office_prospects for all to authenticated
  using ((select public.office_can_work())) with check ((select public.office_can_work()));
revoke all on public.office_prospects from anon;
grant select, insert, update, delete on public.office_prospects to authenticated;
