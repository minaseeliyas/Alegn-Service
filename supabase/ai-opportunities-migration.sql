-- ALEGN AI Automation: add Opportunities as a supported discovery category.
-- Run once in Supabase SQL Editor after the original ai-automation.sql migration.
alter table public.ai_sources drop constraint if exists ai_sources_content_types_check;
alter table public.ai_sources add constraint ai_sources_content_types_check check (content_types in ('events','opportunities','places','events_opportunities','both'));
alter table public.ai_generated_drafts drop constraint if exists ai_generated_drafts_category_check;
alter table public.ai_generated_drafts add constraint ai_generated_drafts_category_check check (category in ('events','opportunities','places'));
alter table public.ai_public_posts drop constraint if exists ai_public_posts_category_check;
alter table public.ai_public_posts add constraint ai_public_posts_category_check check (category in ('events','opportunities','places'));
