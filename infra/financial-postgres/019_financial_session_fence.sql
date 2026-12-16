-- CORE-12B.1: sesión financiera ligada a la generación persistente del principal.
-- Instalación fuera de servicio. No cambia mandatos económicos ni recibos.
BEGIN;
SET LOCAL ROLE gf_fin_owner;
SET LOCAL search_path=pg_catalog,pg_temp;
CREATE SEQUENCE gf_fin.principal_session_epoch AS bigint NO CYCLE;
REVOKE ALL ON SEQUENCE gf_fin.principal_session_epoch FROM PUBLIC;
ALTER TABLE gf_fin.institutional_principal ADD COLUMN session_epoch bigint NOT NULL DEFAULT nextval('gf_fin.principal_session_epoch'::regclass);
CREATE FUNCTION gf_fin.rotate_principal_session_epoch() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 NEW.session_epoch:=nextval('gf_fin.principal_session_epoch'::regclass);
 RETURN NEW;
END $$;
CREATE TRIGGER principal_session_epoch BEFORE UPDATE ON gf_fin.institutional_principal FOR EACH ROW EXECUTE FUNCTION gf_fin.rotate_principal_session_epoch();
-- Excepción estrecha a la política privada de 018: únicamente la propia fila,
-- sólo para el propietario de las funciones. FOR SHARE necesita política UPDATE;
-- WITH CHECK false impide una actualización desde runtime.
CREATE POLICY financial_session_self_read ON gf_fin.institutional_principal FOR SELECT TO gf_fin_owner
 USING ((SELECT gf_fin.is_runtime()) AND principal_id=(SELECT current_setting('gf.fin_principal',true)));
CREATE POLICY financial_session_self_lock ON gf_fin.institutional_principal FOR UPDATE TO gf_fin_owner
 USING ((SELECT gf_fin.is_runtime()) AND principal_id=(SELECT current_setting('gf.fin_principal',true))) WITH CHECK (false);
CREATE FUNCTION gf_fin.read_session_epoch() RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE e bigint;
BEGIN
 IF NOT gf_fin.is_runtime() THEN RAISE EXCEPTION 'session_authority' USING ERRCODE='42501'; END IF;
 SELECT p.session_epoch INTO e FROM gf_fin.institutional_principal p WHERE p.principal_id=current_setting('gf.fin_principal',true) AND p.active;
 IF NOT FOUND THEN RAISE EXCEPTION 'session_authority' USING ERRCODE='42501'; END IF;
 RETURN e::text;
END $$;
CREATE FUNCTION gf_fin.lock_session_epoch(expected text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF NOT pg_has_role(session_user,'gf_fin_runtime_writer','MEMBER') THEN RAISE EXCEPTION 'session_authority' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM gf_fin.institutional_principal p WHERE p.principal_id=current_setting('gf.fin_principal',true) AND p.active AND p.session_epoch::text=expected FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'session_authority' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION gf_fin.rotate_principal_session_epoch(),gf_fin.read_session_epoch(),gf_fin.lock_session_epoch(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gf_fin.read_session_epoch() TO gf_fin_runtime_reader,gf_fin_runtime_writer;
GRANT EXECUTE ON FUNCTION gf_fin.lock_session_epoch(text) TO gf_fin_runtime_writer;
COMMIT;
