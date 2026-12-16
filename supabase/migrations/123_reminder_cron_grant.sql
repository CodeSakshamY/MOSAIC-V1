-- The Vercel cron calls this with the server secret key.

grant execute on function public.record_due_reminders() to service_role;
