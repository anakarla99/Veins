begin;
revoke select on public.notifications from authenticated;
grant select (id, request_id, type, sent_at, status)
  on public.notifications to authenticated;
commit;
