-- =============================================================================
-- Migration: 00006_fix_storage_policies.sql
--
-- DISTRIBUTED SYSTEMS REQUIREMENT 10: Distributed File System (DFS)
--
-- Ensures the `auction_images` storage bucket has the correct Row Level
-- Security policies so that the Directory Service (gallery page) can query
-- `.list()` and resolve file paths via the Flat File Service.
-- =============================================================================

-- 1. Public read access — allows any client (including unauthenticated
--    gallery visitors) to list/read objects in the bucket.
DROP POLICY IF EXISTS "Public Access" ON storage.objects;
CREATE POLICY "Public Access"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'auction_images');

-- 2. Authenticated upload — only logged-in users can upload images
--    (the CREATE AUCTION flow uses this when submitting a new auction).
DROP POLICY IF EXISTS "Auth Uploads" ON storage.objects;
CREATE POLICY "Auth Uploads"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'auction_images'
    AND auth.role() = 'authenticated'
  );

-- 3. Owner update — users can update/replace their own uploaded files.
DROP POLICY IF EXISTS "Auth Update Own" ON storage.objects;
CREATE POLICY "Auth Update Own"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'auction_images'
    AND auth.uid()::text = owner::text
  );

-- 4. Owner delete — users can delete their own uploaded files.
DROP POLICY IF EXISTS "Auth Delete Own" ON storage.objects;
CREATE POLICY "Auth Delete Own"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'auction_images'
    AND auth.uid()::text = owner::text
  );
