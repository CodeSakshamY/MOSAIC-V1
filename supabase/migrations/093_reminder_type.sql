-- Deadline reminders need their own notification kind.
-- The value is added alone so the next migration can use it.

alter type public.notification_type add value 'reminder';
