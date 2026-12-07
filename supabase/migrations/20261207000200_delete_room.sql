-- SOSMIN - Hapus room (Super Admin)
-- Menambah RPC delete_room (satu room) dan delete_finished_rooms (bersihkan room selesai).
-- Semua data anak (peserta, tim, ronde, jawaban, skor, event) ikut terhapus lewat on delete cascade.

create or replace function public.delete_room(p_room_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_room public.rooms%rowtype;
begin
  if not public.is_super_admin() then raise exception 'FORBIDDEN'; end if;

  select * into v_room
    from public.rooms
   where id = p_room_id
   for update;

  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  if v_room.status in ('active', 'paused') then
    raise exception 'ROOM_IN_PROGRESS';
  end if;

  delete from public.rooms where id = p_room_id;

  return jsonb_build_object('ok', true, 'room_code', v_room.room_code);
end;
$$;

create or replace function public.delete_finished_rooms()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_codes text[];
begin
  if not public.is_super_admin() then raise exception 'FORBIDDEN'; end if;

  with gone as (
    delete from public.rooms
     where status = 'finished'
     returning room_code
  )
  select coalesce(array_agg(room_code), '{}') into v_codes from gone;

  return jsonb_build_object(
    'ok', true,
    'deleted', coalesce(array_length(v_codes, 1), 0),
    'room_codes', v_codes
  );
end;
$$;

revoke all on function public.delete_room(uuid) from public, anon;
revoke all on function public.delete_finished_rooms() from public, anon;
grant execute on function public.delete_room(uuid) to authenticated;
grant execute on function public.delete_finished_rooms() to authenticated;
