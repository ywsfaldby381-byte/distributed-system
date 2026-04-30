-- =============================================================================
-- Migration 00002: Add image support to auctions + Supabase Storage setup
-- =============================================================================

-- 1. Add image_url column to the auctions table (nullable, no backfill needed)
ALTER TABLE public.auctions
  ADD COLUMN IF NOT EXISTS image_url TEXT;

-- 2. Create the auction_images storage bucket (public read)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'auction_images',
  'auction_images',
  true,
  5242880,  -- 5 MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

-- 3. RLS Policy: Allow anyone (including anonymous) to read objects
CREATE POLICY "Public read auction images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'auction_images');

-- 4. RLS Policy: Allow authenticated users to upload images
CREATE POLICY "Authenticated users can upload auction images"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'auction_images'
    AND auth.role() = 'authenticated'
  );

-- 5. RLS Policy: Allow users to update/replace their own images
CREATE POLICY "Users can update own auction images"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'auction_images'
    AND auth.uid() = owner
  );

-- 6. RLS Policy: Allow users to delete their own images
CREATE POLICY "Users can delete own auction images"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'auction_images'
    AND auth.uid() = owner
  );
