-- Keep audit history authoritative: clients may read it only through
-- the existing super-admin RLS policy. Administrative RPCs run as SECURITY
-- DEFINER and remain able to append audit records.
REVOKE ALL ON public.audit_logs FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.audit_logs FROM authenticated;
DROP POLICY IF EXISTS "authenticated append audit" ON public.audit_logs;

-- Rollback guidance:
-- Do not restore direct client INSERT privileges. If a future workflow needs
-- a new audit event, add a narrowly scoped SECURITY DEFINER RPC that validates
-- the caller and writes a fixed, server-defined action.
