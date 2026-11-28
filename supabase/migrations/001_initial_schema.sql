-- basboliye PostgreSQL schema for Supabase

create table if not exists public.user_sessions (
  id uuid primary key default gen_random_uuid(),
  active_preferences jsonb not null default '{}'::jsonb,
  current_location text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.conversation_turns (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.user_sessions(id) on delete cascade,
  raw_input text not null,
  edited_input text,
  extracted_intent jsonb not null default '{}'::jsonb,
  clarification_asked text,
  created_at timestamptz not null default now()
);

create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  external_id text unique,
  name text not null,
  image_url text,
  cuisines text[] not null default '{}',
  area text,
  city text,
  latitude double precision,
  longitude double precision,
  rating numeric(2,1),
  is_open boolean,
  opening_hours text,
  zomato_url text,
  swiggy_url text,
  zomato_verified boolean not null default false,
  swiggy_verified boolean not null default false,
  data_source text not null default 'live_api',
  updated_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null,
  description text,
  image_url text,
  price_inr integer not null,
  veg_type text check (veg_type in ('veg', 'non_veg', 'egg', 'vegan')),
  tags text[] not null default '{}',
  meal_types text[] not null default '{}',
  is_available boolean not null default true
);

create index if not exists idx_turns_session_id on public.conversation_turns(session_id, created_at desc);
create index if not exists idx_menu_items_restaurant_id on public.menu_items(restaurant_id);
