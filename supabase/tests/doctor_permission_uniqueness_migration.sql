BEGIN;

SELECT plan(12);

CREATE TEMP TABLE doctor_patient_permissions (
  id integer PRIMARY KEY,
  patient_profile_id uuid NOT NULL,
  doctor_profile_id uuid NOT NULL,
  family_member_id uuid,
  unrelated_code text UNIQUE
);

INSERT INTO pg_temp.doctor_patient_permissions(
  id, patient_profile_id, doctor_profile_id, family_member_id, unrelated_code
)
VALUES
  (1, '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', NULL, 'existing-self'),
  (2, '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'existing-family');

ALTER TABLE pg_temp.doctor_patient_permissions
  ADD CONSTRAINT legacy_patient_doctor_unique_a
    UNIQUE (patient_profile_id, doctor_profile_id),
  ADD CONSTRAINT legacy_patient_doctor_unique_b
    UNIQUE (patient_profile_id, doctor_profile_id);

SELECT lives_ok(
  'SELECT supabase_migrations.ensure_doctor_permission_uniqueness(''pg_temp.doctor_patient_permissions''::regclass)',
  'reconciliation removes all matching legacy unique constraints'
);
SELECT ok(
  NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    WHERE c.conrelid = 'pg_temp.doctor_patient_permissions'::regclass
      AND c.contype = 'u'
      AND pg_get_constraintdef(c.oid) =
        'UNIQUE (patient_profile_id, doctor_profile_id)'
  ),
  'no matching legacy full unique constraints remain'
);
SELECT ok(
  (SELECT count(*) = 2 FROM pg_temp.doctor_patient_permissions),
  'existing permission rows are preserved'
);
SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_constraint c
    WHERE c.conrelid = 'pg_temp.doctor_patient_permissions'::regclass
      AND c.conname = 'doctor_patient_permissions_unrelated_code_key'
      AND c.contype = 'u'
  ),
  'unrelated unique constraints are preserved'
);

SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_index i
    JOIN pg_class idx ON idx.oid = i.indexrelid
    WHERE i.indrelid = 'pg_temp.doctor_patient_permissions'::regclass
      AND idx.relname = 'doctor_patient_permissions_self_unique'
      AND i.indisunique AND i.indisvalid AND i.indisready AND i.indislive
      AND i.indnatts = 2 AND i.indnkeyatts = 2
      AND pg_get_expr(i.indpred, i.indrelid) = '(family_member_id IS NULL)'
      AND pg_get_indexdef(i.indexrelid, 1, true) = 'patient_profile_id'
      AND pg_get_indexdef(i.indexrelid, 2, true) = 'doctor_profile_id'
  ),
  'patient partial unique index has its exact definition'
);
SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_index i
    JOIN pg_class idx ON idx.oid = i.indexrelid
    WHERE i.indrelid = 'pg_temp.doctor_patient_permissions'::regclass
      AND idx.relname = 'doctor_patient_permissions_family_unique'
      AND i.indisunique AND i.indisvalid AND i.indisready AND i.indislive
      AND i.indnatts = 3 AND i.indnkeyatts = 3
      AND pg_get_expr(i.indpred, i.indrelid) = '(family_member_id IS NOT NULL)'
      AND pg_get_indexdef(i.indexrelid, 1, true) = 'patient_profile_id'
      AND pg_get_indexdef(i.indexrelid, 2, true) = 'doctor_profile_id'
      AND pg_get_indexdef(i.indexrelid, 3, true) = 'family_member_id'
  ),
  'family partial unique index has its exact definition'
);

SELECT lives_ok($test$
  INSERT INTO pg_temp.doctor_patient_permissions(
    id, patient_profile_id, doctor_profile_id, family_member_id, unrelated_code
  )
  VALUES
    (3, '10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003', NULL, 'scoped-self'),
    (4, '10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000004', 'scoped-family-a'),
    (5, '10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000005', 'scoped-family-b')
$test$, 'patient and multiple family permissions can coexist for the same doctor');

SELECT lives_ok($test$
DO $body$
BEGIN
  BEGIN
    INSERT INTO pg_temp.doctor_patient_permissions(
      id, patient_profile_id, doctor_profile_id, family_member_id, unrelated_code
    )
    VALUES (
      6, '10000000-0000-0000-0000-000000000003',
      '20000000-0000-0000-0000-000000000003', NULL, 'duplicate-self'
    );
    RAISE EXCEPTION 'duplicate patient grant was unexpectedly accepted';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
END
$body$;
$test$, 'duplicate patient grants remain rejected');

SELECT lives_ok($test$
DO $body$
BEGIN
  BEGIN
    INSERT INTO pg_temp.doctor_patient_permissions(
      id, patient_profile_id, doctor_profile_id, family_member_id, unrelated_code
    )
    VALUES (
      7, '10000000-0000-0000-0000-000000000003',
      '20000000-0000-0000-0000-000000000003',
      '30000000-0000-0000-0000-000000000004', 'duplicate-family'
    );
    RAISE EXCEPTION 'duplicate family grant was unexpectedly accepted';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
END
$body$;
$test$, 'duplicate grants for the same family member remain rejected');

DROP INDEX pg_temp.doctor_patient_permissions_self_unique;
CREATE TEMP TABLE permission_index_conflict_fixture(family_member_id uuid);
CREATE INDEX doctor_patient_permissions_self_unique
  ON pg_temp.permission_index_conflict_fixture(family_member_id);

SELECT lives_ok($test$
DO $body$
BEGIN
  BEGIN
    PERFORM supabase_migrations.ensure_doctor_permission_uniqueness(
      'pg_temp.doctor_patient_permissions'::regclass
    );
    RAISE EXCEPTION 'test expected a same-name index conflict';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'test expected a same-name index conflict'
      OR SQLERRM NOT LIKE 'Index name conflict for doctor_patient_permissions_self_unique%' THEN
      RAISE;
    END IF;
  END;
END
$body$;
$test$, 'incorrect same-named indexes fail with a clear conflict error');

DROP INDEX pg_temp.doctor_patient_permissions_self_unique;
DROP TABLE pg_temp.permission_index_conflict_fixture;
SELECT lives_ok(
  'SELECT supabase_migrations.ensure_doctor_permission_uniqueness(''pg_temp.doctor_patient_permissions''::regclass)',
  'reconciliation succeeds after the conflicting index is removed'
);
SELECT ok(
  EXISTS (
    SELECT 1
    FROM pg_index i
    JOIN pg_class idx ON idx.oid = i.indexrelid
    WHERE i.indrelid = 'pg_temp.doctor_patient_permissions'::regclass
      AND idx.relname = 'doctor_patient_permissions_self_unique'
      AND i.indisunique AND i.indisvalid AND i.indisready AND i.indislive
      AND i.indnatts = 2 AND i.indnkeyatts = 2
      AND pg_get_expr(i.indpred, i.indrelid) = '(family_member_id IS NULL)'
      AND pg_get_indexdef(i.indexrelid, 1, true) = 'patient_profile_id'
      AND pg_get_indexdef(i.indexrelid, 2, true) = 'doctor_profile_id'
  ),
  'expected patient index is recreated after conflict removal'
);

SELECT * FROM finish();

ROLLBACK;
