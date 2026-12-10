-- Accepting an invitation, including a treasurer handover (J6, HYGIENE-4), in one transaction.
-- Callable only by the server's service role.

create function public.accept_invitation(p_invitation uuid, p_user uuid) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_inv public.invitations%rowtype;
  v_old public.memberships%rowtype;
  v_new uuid;
begin
  select * into v_inv from public.invitations where id = p_invitation for update;
  if not found or v_inv.user_id <> p_user then
    raise exception 'invitation not found' using errcode = '42501';
  end if;
  if v_inv.accepted_at is not null or v_inv.cancelled_at is not null then
    raise exception 'this invitation was already used or cancelled' using errcode = '22023';
  end if;

  if v_inv.handover_from_membership_id is not null then
    select * into v_old from public.memberships where id = v_inv.handover_from_membership_id for update;
    if v_old.revoked_at is not null or v_old.role <> 'treasurer' then
      raise exception 'the treasurer who started this handover no longer holds the role' using errcode = '22023';
    end if;
    update public.memberships set revoked_at = now() where id = v_old.id;
    if v_inv.outgoing_after = 'stay_board_viewer' then
      insert into public.memberships (hoa_id, user_id, role, invited_by)
      values (v_old.hoa_id, v_old.user_id, 'board_viewer', p_user);
    end if;
  end if;

  -- The invitee may already sit on the board; their new role replaces the old one.
  update public.memberships set revoked_at = now()
  where hoa_id = v_inv.hoa_id and user_id = p_user and revoked_at is null;

  insert into public.memberships (hoa_id, user_id, role, invited_by)
  values (v_inv.hoa_id, p_user, v_inv.role, v_inv.invited_by)
  returning id into v_new;

  update public.invitations set accepted_at = now() where id = v_inv.id;

  insert into public.audit_log (actor_user_id, hoa_id, action, entity, entity_id, details)
  values (p_user, v_inv.hoa_id,
          case when v_inv.handover_from_membership_id is null then 'access.accept_invitation' else 'access.accept_handover' end,
          'memberships', v_new::text,
          jsonb_build_object('role', v_inv.role, 'from_user', v_old.user_id, 'outgoing_after', v_inv.outgoing_after));
  return v_new;
end $$;

revoke execute on function public.accept_invitation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.accept_invitation(uuid, uuid) to service_role;
