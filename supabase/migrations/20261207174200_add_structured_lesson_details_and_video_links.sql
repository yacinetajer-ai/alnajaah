ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS detailed_content text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS examples jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS exercises jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS youtube_url text;

ALTER TABLE public.lessons
  ADD CONSTRAINT lessons_youtube_url_valid
  CHECK (youtube_url IS NULL OR youtube_url ~ '^https://(www\\.)?(youtube\\.com|youtu\\.be)/');

COMMENT ON COLUMN public.lessons.detailed_content IS 'Expanded lesson explanation shown in the lesson detail view';
COMMENT ON COLUMN public.lessons.examples IS 'JSON array of worked examples with title, prompt, solution';
COMMENT ON COLUMN public.lessons.exercises IS 'JSON array of exercises with prompt and optional solution';
COMMENT ON COLUMN public.lessons.youtube_url IS 'Verified lesson-specific YouTube video URL';
