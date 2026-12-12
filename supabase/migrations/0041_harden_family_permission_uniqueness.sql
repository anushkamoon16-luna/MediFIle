CREATE OR REPLACE FUNCTION supabase_migrations.ensure_doctor_permission_uniqueness(
  target_table regclass
)
RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  target_table_oid oid := target_table;
  target_schema name;
  definition_schema name;
  target_name name;
  legacy_constraint record;
  expected_index record;
  existing_relation_oid oid;
  existing_index_oid oid;
  actual_definition text;
  index_is_valid boolean;
  has_duplicates boolean;
BEGIN
  SELECT n.nspname, c.relname
  INTO target_schema, target_name
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.oid = target_table_oid
    AND c.relkind IN ('r', 'p');

  IF target_name IS DISTINCT FROM 'doctor_patient_permissions'::name THEN
    RAISE EXCEPTION 'Expected doctor_patient_permissions table, received %', target_table;
  END IF;

  definition_schema := CASE
    WHEN target_schema LIKE 'pg_temp_%' THEN 'pg_temp'::name
    ELSE target_schema
  END;

  FOR legacy_constraint IN
    SELECT c.conname
    FROM pg_constraint c
    WHERE c.conrelid = target_table_oid
      AND c.contype = 'u'
      AND pg_get_constraintdef(c.oid) =
        'UNIQUE (patient_profile_id, doctor_profile_id)'
    ORDER BY c.conname
  LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I DROP CONSTRAINT %I',
      target_schema,
      target_name,
      legacy_constraint.conname
    );
  END LOOP;

  FOR expected_index IN
    SELECT *
    FROM (
      VALUES
        (
          'doctor_patient_permissions_self_unique'::text,
          format(
            'CREATE UNIQUE INDEX doctor_patient_permissions_self_unique ON %I.%I USING btree (patient_profile_id, doctor_profile_id) WHERE (family_member_id IS NULL)',
            definition_schema,
            target_name
          ),
          format(
            'CREATE UNIQUE INDEX doctor_patient_permissions_self_unique ON %I.%I USING btree (patient_profile_id, doctor_profile_id) WHERE (family_member_id IS NULL)',
            target_schema,
            target_name
          ),
          'patient'::text
        ),
        (
          'doctor_patient_permissions_family_unique'::text,
          format(
            'CREATE UNIQUE INDEX doctor_patient_permissions_family_unique ON %I.%I USING btree (patient_profile_id, doctor_profile_id, family_member_id) WHERE (family_member_id IS NOT NULL)',
            definition_schema,
            target_name
          ),
          format(
            'CREATE UNIQUE INDEX doctor_patient_permissions_family_unique ON %I.%I USING btree (patient_profile_id, doctor_profile_id, family_member_id) WHERE (family_member_id IS NOT NULL)',
            target_schema,
            target_name
          ),
          'family'::text
        )
    ) AS index_definitions(index_name, expected_definition, create_statement, grant_scope)
  LOOP
    existing_relation_oid := NULL;
    existing_index_oid := NULL;
    actual_definition := NULL;
    index_is_valid := false;

    SELECT
      relation.oid,
      index.indexrelid,
      pg_get_indexdef(index.indexrelid),
      coalesce(
        index.indrelid = target_table_oid
        AND index.indisunique
        AND index.indisvalid
        AND index.indisready
        AND index.indislive,
        false
      )
    INTO
      existing_relation_oid,
      existing_index_oid,
      actual_definition,
      index_is_valid
    FROM pg_class relation
    JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
    LEFT JOIN pg_index index ON index.indexrelid = relation.oid
    WHERE namespace.oid = (
        SELECT c.relnamespace FROM pg_class c WHERE c.oid = target_table_oid
      )
      AND relation.relname = expected_index.index_name;

    IF existing_relation_oid IS NULL THEN
      IF expected_index.grant_scope = 'patient' THEN
        EXECUTE format(
          'SELECT EXISTS (SELECT 1 FROM %I.%I WHERE family_member_id IS NULL GROUP BY patient_profile_id, doctor_profile_id HAVING count(*) > 1)',
          target_schema,
          target_name
        ) INTO has_duplicates;
      ELSE
        EXECUTE format(
          'SELECT EXISTS (SELECT 1 FROM %I.%I WHERE family_member_id IS NOT NULL GROUP BY patient_profile_id, doctor_profile_id, family_member_id HAVING count(*) > 1)',
          target_schema,
          target_name
        ) INTO has_duplicates;
      END IF;

      IF has_duplicates THEN
        RAISE EXCEPTION
          'Cannot create index %: duplicate % permission rows exist; no rows were modified',
          expected_index.index_name,
          expected_index.grant_scope
          USING ERRCODE = '23505';
      END IF;

      EXECUTE expected_index.create_statement;
    ELSIF existing_index_oid IS NULL
      OR NOT index_is_valid
      OR actual_definition IS DISTINCT FROM expected_index.expected_definition THEN
      RAISE EXCEPTION
        'Index name conflict for % on %.%: expected definition %, found %',
        expected_index.index_name,
        target_schema,
        target_name,
        expected_index.expected_definition,
        coalesce(actual_definition, '<relation is not an index>')
        USING ERRCODE = '42710';
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION supabase_migrations.ensure_doctor_permission_uniqueness(regclass)
FROM PUBLIC, anon, authenticated, service_role;

SELECT supabase_migrations.ensure_doctor_permission_uniqueness(
  'public.doctor_patient_permissions'::regclass
);
