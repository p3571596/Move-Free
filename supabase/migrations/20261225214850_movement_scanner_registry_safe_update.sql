begin;
-- Supabase safeupdate requires an explicit singleton predicate.
create or replace function movement_machine.register_scanner(p_secret text,p_snapshot text,p_built_at timestamptz) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from private.movement_worker_credentials where secret_hash=encode(sha256(convert_to(p_secret,'UTF8')),'hex')) then raise exception 'Machine access denied';end if;
 if p_snapshot is null or p_snapshot !~ '^snap[a-zA-Z0-9_-]{10,100}$' or p_built_at is null or p_built_at<now()-interval '5 minutes' or p_built_at>now()+interval '1 minute' then raise exception 'Fresh scanner snapshot required';end if;
 update private.movement_worker_credentials set snapshot_id=p_snapshot,snapshot_built_at=p_built_at,snapshot_expires_at=p_built_at+interval '30 hours' where id=true;
 insert into private.movement_access_audit(event,detail) values('scanner_refreshed',jsonb_build_object('snapshot',p_snapshot,'built_at',p_built_at));
end $$;
commit;
