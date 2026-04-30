-- =============================================================================
-- seed.sql — Sample data for local development and testing
-- =============================================================================

-- NOTE: Run this AFTER pushing migrations.
-- These inserts use hardcoded UUIDs so re-running is idempotent.

-- Sample auctions (seller_id must match a real profile; update after seeding users)
-- INSERT INTO public.auctions (id, title, description, start_price, current_price, end_time, seller_id)
-- VALUES (
--   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
--   'Vintage Mechanical Watch',
--   'A rare 1960s Swiss mechanical watch in excellent condition.',
--   100.00,
--   100.00,
--   NOW() + INTERVAL '3 days',
--   '<seller-profile-uuid>'
-- );
