-- Client portal M2.2: reorder a project's milestones in one statement.
-- (project_id, position) is unique but deferred, so a swap only works inside one transaction.
-- A function call is one transaction. The caller passes every milestone id of the project in the new order.

create function reorder_milestones(p_project_id uuid, p_ids uuid[])
returns void
language plpgsql
as $$
begin
  if (select count(*) from milestones where project_id = p_project_id) <> coalesce(array_length(p_ids, 1), 0)
     or (select count(distinct id) from milestones where project_id = p_project_id and id = any (p_ids))
        <> coalesce(array_length(p_ids, 1), 0) then
    raise exception 'The list must hold each milestone of the project exactly once.' using errcode = '22023';
  end if;

  update milestones m
     set position = o.pos - 1
    from unnest(p_ids) with ordinality as o(id, pos)
   where m.id = o.id and m.project_id = p_project_id;
end;
$$;

revoke all on function reorder_milestones(uuid, uuid[]) from public, anon, authenticated;
grant execute on function reorder_milestones(uuid, uuid[]) to service_role;
