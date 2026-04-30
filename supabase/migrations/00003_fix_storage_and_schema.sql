-- =============================================================================
-- Migration 00003: Fix storage bucket + ensure image_url column + cache reload
-- All statements are idempotent (safe to re-run).
-- =============================================================================

-- 1. Add image_url column if it doesn't already exist
ALTER TABLE public.auctions
  ADD COLUMN IF NOT EXISTS image_url TEXT;

-- 2. Reload PostgREST schema cache so the new column is visible immediately
NOTIFY pgrst, 'reload schema';

-- 3. Create the auction_images storage bucket (public, 5 MB limit)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'auction_images',
  'auction_images',
  true,
  5242880,
  ARRAY['image/jpeg','image/png','image/webp','image/gif']
)
ON CONFLICT (id) DO UPDATE
  SET public              = true,
      file_size_limit     = 5242880,
      allowed_mime_types  = ARRAY['image/jpeg','image/png','image/webp','image/gif'];

-- 4. Storage RLS policies (guarded with existence checks)
DO $$
BEGIN
  -- Public SELECT (anyone can view uploaded images)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Public read auction images'
  ) THEN
    CREATE POLICY "Public read auction images"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'auction_images');
  END IF;

  -- Authenticated INSERT
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Authenticated users can upload auction images'
  ) THEN
    CREATE POLICY "Authenticated users can upload auction images"
      ON storage.objects FOR INSERT
      WITH CHECK (
        bucket_id = 'auction_images'
        AND auth.role() = 'authenticated'
      );
  END IF;

  -- Owner UPDATE
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Users can update own auction images'
  ) THEN
    CREATE POLICY "Users can update own auction images"
      ON storage.objects FOR UPDATE
      USING (
        bucket_id = 'auction_images'
        AND auth.uid()::text = owner::text
      );
  END IF;

  -- Owner DELETE
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Users can delete own auction images'
  ) THEN
    CREATE POLICY "Users can delete own auction images"
      ON storage.objects FOR DELETE
      USING (
        bucket_id = 'auction_images'
        AND auth.uid()::text = owner::text
      );
  END IF;
END
$$;
