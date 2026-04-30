-- =============================================================================
-- Migration: 00004_categories_and_subscriptions.sql
--
-- DISTRIBUTED SYSTEMS: Topic-Based Publish-Subscribe
-- ─────────────────────────────────────────────────────────────────────────────
-- This migration introduces the concept of TOPICS into the auction system.
--
-- In the Pub-Sub (Indirect Communication) model:
--   • A TOPIC is a named channel of interest (e.g., "Cars", "Electronics").
--   • Publishers (sellers) tag auctions with a topic (category).
--   • Subscribers (buyers) register interest in one or more topics.
--   • The BROKER (Supabase Realtime) routes events ONLY to subscribers of the
--     relevant topic — this is "Content-based / Topic-based routing".
--
-- This achieves:
--   • SPACE UNCOUPLING  — publisher and subscriber do not know each other.
--   • TIME UNCOUPLING   — subscription persists even when subscriber is offline.
--   • EVENT ROUTING     — only relevant events reach each subscriber.
-- =============================================================================

-- ── 1. CATEGORIES TABLE (Topics) ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.categories (
  id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  icon TEXT NOT NULL DEFAULT '🏷️'
);

-- ── 2. SEED DEFAULT CATEGORIES (Topics) ──────────────────────────────────────
INSERT INTO public.categories (name, slug, icon) VALUES
  ('سيارات',        'cars',           '🚗'),
  ('ساعات',         'watches',        '⌚'),
  ('إلكترونيات',   'electronics',    '💻'),
  ('عقارات',        'real-estate',    '🏠'),
  ('فنون وتحف',    'art',            '🎨')
ON CONFLICT (slug) DO NOTHING;

-- ── 3. ADD category_id TO AUCTIONS ───────────────────────────────────────────
ALTER TABLE public.auctions
  ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL;

-- ── 4. USER_SUBSCRIPTIONS TABLE ──────────────────────────────────────────────
-- Each row represents a user subscribing to a topic (category).
-- In Pub-Sub terminology: subscribe(topic) → INSERT a row.
--                         unsubscribe(topic) → DELETE the row.
CREATE TABLE IF NOT EXISTS public.user_subscriptions (
  user_id     UUID REFERENCES auth.users(id)        ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, category_id)
);

-- ── 5. ROW LEVEL SECURITY ─────────────────────────────────────────────────────

-- categories: publicly readable, no write access from clients
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "categories_public_read" ON public.categories;
CREATE POLICY "categories_public_read"
  ON public.categories FOR SELECT
  USING (true);

-- user_subscriptions: users can only see and manage their own subscriptions
ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "subscriptions_own_read" ON public.user_subscriptions;
CREATE POLICY "subscriptions_own_read"
  ON public.user_subscriptions FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "subscriptions_own_insert" ON public.user_subscriptions;
CREATE POLICY "subscriptions_own_insert"
  ON public.user_subscriptions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "subscriptions_own_delete" ON public.user_subscriptions;
CREATE POLICY "subscriptions_own_delete"
  ON public.user_subscriptions FOR DELETE
  USING (auth.uid() = user_id);

-- ── 6. REALTIME: Add user_subscriptions to publication ───────────────────────
-- Allows the GlobalNotificationListener to watch for subscription changes.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
    AND tablename = 'user_subscriptions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_subscriptions;
  END IF;
END;
$$;
