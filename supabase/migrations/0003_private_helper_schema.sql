-- mi_empresa() out of the exposed API schema: policies and column defaults keep using it (they point
-- at the function, not its name), but it is no longer callable at /rest/v1/rpc/mi_empresa.
create schema if not exists privado;
grant usage on schema privado to authenticated;
alter function public.mi_empresa() set schema privado;
