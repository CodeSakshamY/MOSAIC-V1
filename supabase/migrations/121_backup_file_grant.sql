-- Allow the daily backup to write its file when this role is permitted to grant that.

do $$
begin
  execute 'grant pg_write_server_files to postgres';
exception
  when insufficient_privilege then
    raise notice 'A superuser must grant pg_write_server_files to postgres before the backup file can be written.';
end $$;
