-- ALEGN: enable public Telegram channel sources for existing installations.
-- Run once in the Supabase SQL Editor after the original AI automation schema.
alter table public.ai_sources drop constraint if exists ai_sources_source_type_check;
alter table public.ai_sources
 add constraint ai_sources_source_type_check
 check (source_type in ('website','rss','api_feed','telegram'));
