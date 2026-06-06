-- =============================================================================
-- Migration: 00007_force_bucket_public.sql
--
-- DISTRIBUTED SYSTEMS REQUIREMENT 10: Distributed File System (DFS)
--
-- Forces the `auction_images` bucket to be explicitly public. Even if the
-- RLS policies allow SELECT on the objects table, the bucket itself must
-- be marked `public = true` so that `.list()` returns results without
-- authentication and `.getPublicUrl()` generates accessible URLs.
-- =============================================================================

UPDATE storage.buckets
SET public = true
WHERE id = 'auction_images';
