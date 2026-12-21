-- =============================================================================
-- Fruit Archive: Switch Active Automation Cadence to 1-Day Interval
-- - Updates fruit_price_tracker & fruit_discovery interval_days to 1
-- - Keeps official_cultivar_registry at 30 days
-- - Recomputes next_due_at from last_success_at + 1 day (idempotent)
-- =============================================================================

UPDATE public.collection_job_state
SET interval_days = 1,
    next_due_at = CASE
      WHEN last_success_at IS NOT NULL THEN last_success_at + interval '1 day'
      ELSE NOW()
    END,
    updated_at = NOW()
WHERE job_code IN ('fruit_price_tracker', 'fruit_discovery');
