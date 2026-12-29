-- Run this SQL once in your Supabase Project -> SQL Editor
CREATE TABLE IF NOT EXISTS public.clinic_store (
  key TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Optional: enable Row Level Security (Service Role Key bypasses RLS automatically)
ALTER TABLE public.clinic_store ENABLE ROW LEVEL SECURITY;
