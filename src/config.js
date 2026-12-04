// Public client configuration. Supabase anon keys are designed for the browser;
// row-level security must remain enabled. NEVER put a service-role or DeFlow key here.
export const SUPABASE_URL = "https://quqzejuvaufurlibtdqf.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF1cXplanV2YXVmdXJsaWJ0ZHFmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUxNTAzNzEsImV4cCI6MjExMDcyNjM3MX0.bId5moz7IJDnFokjmTTltGzNcZca5EZEwhBcCPO9vME";
export const DEMO_MODE = SUPABASE_URL.includes("YOUR-PROJECT") || SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_ANON_KEY");
