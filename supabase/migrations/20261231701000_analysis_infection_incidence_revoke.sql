-- To be run by the owner in the SQL Editor (the agent does not run revoke): the incidence RPC is for signed-in users only.
revoke all on function public.analysis_infection_incidence(uuid, date, date, uuid) from public, anon;
grant execute on function public.analysis_infection_incidence(uuid, date, date, uuid) to authenticated;
