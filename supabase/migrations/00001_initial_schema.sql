-- =============================================================================
-- Migration: 00001_initial_schema.sql
-- Real-Time Online Auction System — Initial Database Schema
--
-- Distributed Systems concepts applied:
--   • Separation of concerns: DB schema is decoupled from presentation layer.
--   • Remote Invocation (RPC): `place_bid` function acts as a remote procedure
--     call, encapsulating bid logic atomically on the server side.
--   • Security via Row Level Security (RLS): access control at the data layer.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. PROFILES TABLE
--    Extends Supabase auth.users with public profile data.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name   TEXT,
  avatar_url  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Automatically create a profile row when a new user registers.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'avatar_url'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 2. AUCTIONS TABLE
--    Core entity representing each auction listing.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.auctions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title         TEXT NOT NULL,
  description   TEXT,
  start_price   NUMERIC(12, 2) NOT NULL CHECK (start_price >= 0),
  current_price NUMERIC(12, 2) NOT NULL CHECK (current_price >= 0),
  end_time      TIMESTAMPTZ NOT NULL,
  status        TEXT NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active', 'ended', 'cancelled')),
  seller_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 3. BIDS TABLE
--    Records every bid placed against an auction.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bids (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auction_id  UUID NOT NULL REFERENCES public.auctions(id) ON DELETE CASCADE,
  bidder_id   UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount      NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS)
--    Enforces access control at the database layer — a key distributed
--    systems principle: keep security as close to the data as possible.
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auctions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bids      ENABLE ROW LEVEL SECURITY;

-- profiles: users can read all profiles; only update their own
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Public profiles are viewable by everyone"
  ON public.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- auctions: anyone can read; authenticated users can insert their own
DROP POLICY IF EXISTS "Auctions are viewable by everyone" ON public.auctions;
CREATE POLICY "Auctions are viewable by everyone"
  ON public.auctions FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can create auctions" ON public.auctions;
CREATE POLICY "Authenticated users can create auctions"
  ON public.auctions FOR INSERT WITH CHECK (auth.uid() = seller_id);

DROP POLICY IF EXISTS "Sellers can update their own auctions" ON public.auctions;
CREATE POLICY "Sellers can update their own auctions"
  ON public.auctions FOR UPDATE USING (auth.uid() = seller_id);

-- bids: anyone can read; authenticated users can insert their own
DROP POLICY IF EXISTS "Bids are viewable by everyone" ON public.bids;
CREATE POLICY "Bids are viewable by everyone"
  ON public.bids FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can place bids" ON public.bids;
CREATE POLICY "Authenticated users can place bids"
  ON public.bids FOR INSERT WITH CHECK (auth.uid() = bidder_id);

-- ---------------------------------------------------------------------------
-- 5. RPC: place_bid
--    Remote Procedure Call that atomically validates and records a bid.
--
--    Distributed Systems concept — Remote Invocation:
--      The client calls this function as if it were a local function, but
--      the logic executes on the remote PostgreSQL server inside a single
--      transaction, guaranteeing atomicity and consistency even under
--      concurrent distributed clients.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.place_bid(
  p_auction_id  UUID,
  p_bidder_id   UUID,
  p_amount      NUMERIC
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_auction     public.auctions%ROWTYPE;
  v_bid_id      UUID;
BEGIN
  -- 1. Fetch the auction with a row-level lock to prevent race conditions
  --    (a classic distributed concurrency control technique).
  SELECT * INTO v_auction
  FROM public.auctions
  WHERE id = p_auction_id
  FOR UPDATE;

  -- 2. Guard: auction must exist
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Auction not found.');
  END IF;

  -- 3. Guard: auction must be active
  IF v_auction.status <> 'active' THEN
    RETURN json_build_object('success', false, 'error', 'Auction is not active.');
  END IF;

  -- 4. Guard: auction must not have expired
  IF v_auction.end_time <= NOW() THEN
    -- Automatically mark the auction as ended
    UPDATE public.auctions SET status = 'ended' WHERE id = p_auction_id;
    RETURN json_build_object('success', false, 'error', 'Auction has already ended.');
  END IF;

  -- 5. Guard: bid amount must strictly exceed the current price
  IF p_amount <= v_auction.current_price THEN
    RETURN json_build_object(
      'success', false,
      'error', format(
        'Bid must be greater than the current price of %s.',
        v_auction.current_price
      )
    );
  END IF;

  -- 6. Insert the new bid record
  INSERT INTO public.bids (auction_id, bidder_id, amount)
  VALUES (p_auction_id, p_bidder_id, p_amount)
  RETURNING id INTO v_bid_id;

  -- 7. Update the auction's current price atomically
  UPDATE public.auctions
  SET current_price = p_amount
  WHERE id = p_auction_id;

  -- 8. Return success payload
  RETURN json_build_object(
    'success',  true,
    'bid_id',   v_bid_id,
    'new_price', p_amount
  );
END;
$$;
