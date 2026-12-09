


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE TYPE "public"."app_role" AS ENUM (
    'patient',
    'hospital_staff',
    'platform_admin'
);


ALTER TYPE "public"."app_role" OWNER TO "postgres";


CREATE TYPE "public"."gender" AS ENUM (
    'male',
    'female',
    'other',
    'prefer_not_to_say'
);


ALTER TYPE "public"."gender" OWNER TO "postgres";


CREATE TYPE "public"."history_type" AS ENUM (
    'illness',
    'condition',
    'allergy',
    'surgery',
    'medication',
    'family_history'
);


ALTER TYPE "public"."history_type" OWNER TO "postgres";


CREATE TYPE "public"."hospital_status" AS ENUM (
    'pending',
    'verified',
    'rejected',
    'suspended'
);


ALTER TYPE "public"."hospital_status" OWNER TO "postgres";


CREATE TYPE "public"."identity_status" AS ENUM (
    'unverified',
    'pending_review',
    'verified'
);


ALTER TYPE "public"."identity_status" OWNER TO "postgres";


CREATE TYPE "public"."identity_verification_status" AS ENUM (
    'unverified',
    'pending_review',
    'verified'
);


ALTER TYPE "public"."identity_verification_status" OWNER TO "postgres";


CREATE TYPE "public"."permission_status" AS ENUM (
    'active',
    'revoked',
    'expired'
);


ALTER TYPE "public"."permission_status" OWNER TO "postgres";


CREATE TYPE "public"."record_category" AS ENUM (
    'blood_test',
    'prescription',
    'xray',
    'mri',
    'ct_scan',
    'ultrasound',
    'discharge_summary',
    'vaccination',
    'medical_certificate',
    'other'
);


ALTER TYPE "public"."record_category" OWNER TO "postgres";


CREATE TYPE "public"."request_resolution_status" AS ENUM (
    'pending',
    'approved',
    'rejected',
    'cancelled'
);


ALTER TYPE "public"."request_resolution_status" OWNER TO "postgres";


CREATE TYPE "public"."request_status" AS ENUM (
    'pending',
    'approved',
    'rejected',
    'cancelled',
    'expired'
);


ALTER TYPE "public"."request_status" OWNER TO "postgres";


CREATE TYPE "public"."staff_role" AS ENUM (
    'hospital_admin',
    'doctor',
    'nurse',
    'lab_technician',
    'records_officer'
);


ALTER TYPE "public"."staff_role" OWNER TO "postgres";


CREATE TYPE "public"."verification_status" AS ENUM (
    'self_uploaded',
    'hospital_verified',
    'disputed'
);


ALTER TYPE "public"."verification_status" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."block_access_log_mutation"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  raise exception 'access_logs are append-only';
end;
$$;


ALTER FUNCTION "public"."block_access_log_mutation"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_username_available"("candidate" "text") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $_$
  select candidate ~ '^[a-z0-9_.]{3,30}$'
    and not exists (select 1 from public.usernames where username = lower(candidate));
$_$;


ALTER FUNCTION "public"."check_username_available"("candidate" "text") OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."usernames" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "username" "public"."citext" NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "changed_at" timestamp with time zone,
    "change_count" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "username_format" CHECK ((("username")::"text" ~ '^[a-z0-9_.]{3,30}$'::"text"))
);


ALTER TABLE "public"."usernames" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."claim_username"("candidate" "text") RETURNS "public"."usernames"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare result public.usernames;
begin
  if not public.check_username_available(candidate) then raise exception 'Username is unavailable'; end if;
  insert into public.usernames(username, profile_id) values (lower(candidate), auth.uid()) returning * into result;
  return result;
end;
$$;


ALTER FUNCTION "public"."claim_username"("candidate" "text") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."access_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "hospital_id" "uuid" NOT NULL,
    "requested_by_staff_id" "uuid" NOT NULL,
    "patient_profile_id" "uuid" NOT NULL,
    "family_member_id" "uuid",
    "purpose" "text" NOT NULL,
    "categories" "public"."record_category"[] DEFAULT '{}'::"public"."record_category"[] NOT NULL,
    "requested_duration_hours" integer NOT NULL,
    "status" "public"."request_status" DEFAULT 'pending'::"public"."request_status" NOT NULL,
    "responded_at" timestamp with time zone,
    "is_emergency" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "access_requests_requested_duration_hours_check" CHECK (("requested_duration_hours" > 0))
);


ALTER TABLE "public"."access_requests" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_access_request"("patient" "uuid", "purpose" "text", "categories" "public"."record_category"[], "hours" integer, "family_member_id" "uuid" DEFAULT NULL::"uuid") RETURNS "public"."access_requests"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  request_hospital uuid;
  result public.access_requests;
begin
  select hs.hospital_id into request_hospital
  from public.hospital_staff hs
  join public.hospitals h on h.id = hs.hospital_id
  where hs.profile_id = auth.uid()
    and hs.is_active
    and hs.can_request_access
    and h.status = 'verified'
  limit 1;

  if request_hospital is null then
    raise exception 'Not authorized to request patient access';
  end if;
  if hours < 1 or hours > 720 then
    raise exception 'Invalid access duration';
  end if;

  insert into public.access_requests(
    hospital_id, requested_by_staff_id, patient_profile_id,
    family_member_id, purpose, categories, requested_duration_hours
  ) values (
    request_hospital, auth.uid(), patient, family_member_id,
    purpose, coalesce(categories, '{}'), hours
  ) returning * into result;

  insert into public.notifications(recipient_profile_id, type, title, body, link)
  values (patient, 'access_request', 'Hospital access request', 'A hospital has requested access to your medical records.', '/app/shared-access');

  insert into public.access_logs(actor_profile_id, hospital_id, patient_profile_id, action, metadata)
  values (auth.uid(), request_hospital, patient, 'access_requested', jsonb_build_object('request_id', result.id));

  return result;
end;
$$;


ALTER FUNCTION "public"."create_access_request"("patient" "uuid", "purpose" "text", "categories" "public"."record_category"[], "hours" integer, "family_member_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_staff_hospital_ids"() RETURNS SETOF "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select hs.hospital_id
  from public.hospital_staff hs
  join public.hospitals h on h.id = hs.hospital_id
  where hs.profile_id = auth.uid() and hs.is_active and h.status = 'verified';
$$;


ALTER FUNCTION "public"."current_staff_hospital_ids"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."expire_access_permissions"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  changed integer;
begin
  update public.access_permissions
  set status = 'expired'
  where status = 'active' and expires_at <= now();

  get diagnostics changed = row_count;
  return changed;
end;
$$;


ALTER FUNCTION "public"."expire_access_permissions"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)), new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."has_staff_permission"("hospital_id" "uuid", "perm" "text") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $_$
  select exists (
    select 1 from public.hospital_staff hs
    join public.hospitals h on h.id = hs.hospital_id
    where hs.profile_id = auth.uid() and hs.hospital_id = $1 and hs.is_active
      and h.status = 'verified'
      and (perm = 'request' and hs.can_request_access
        or perm = 'upload' and hs.can_upload_records
        or perm = 'view' and hs.can_view_records)
  );
$_$;


ALTER FUNCTION "public"."has_staff_permission"("hospital_id" "uuid", "perm" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."hospital_can_view_record"("record_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $_$
  select exists (
    select 1
    from public.medical_records r
    join public.access_permissions p on p.patient_profile_id = r.owner_profile_id
      and p.status = 'active'
      and now() between p.starts_at and p.expires_at
      and (p.record_ids is null or r.id = any(p.record_ids))
      and r.category = any(p.categories)
    join public.hospital_staff hs on hs.hospital_id = p.hospital_id
      and hs.profile_id = auth.uid() and hs.is_active and hs.can_view_records
    join public.hospitals h on h.id = hs.hospital_id and h.status = 'verified'
    where r.id = $1
  );
$_$;


ALTER FUNCTION "public"."hospital_can_view_record"("record_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_platform_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'platform_admin');
$$;


ALTER FUNCTION "public"."is_platform_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."request_username_change"("new_username" "text", "reason" "text" DEFAULT NULL::"text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  current_username text;
  request_id uuid;
begin
  if not public.check_username_available(new_username) then
    raise exception 'Username is unavailable';
  end if;

  select u.username::text into current_username
  from public.usernames u
  where u.profile_id = auth.uid();

  if current_username is not null and exists (
    select 1 from public.usernames u
    where u.profile_id = auth.uid()
      and u.changed_at is not null
      and u.changed_at > now() - interval '30 days'
  ) then
    raise exception 'Username change cooldown is active';
  end if;

  insert into public.username_change_requests(profile_id, old_username, new_username, status, reason)
  values (auth.uid(), current_username, lower(new_username), 'pending', reason)
  returning id into request_id;

  return request_id;
end;
$$;


ALTER FUNCTION "public"."request_username_change"("new_username" "text", "reason" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."respond_access_request"("request_id" "uuid", "approve" boolean, "hours" integer, "categories" "public"."record_category"[] DEFAULT NULL::"public"."record_category"[], "record_ids" "uuid"[] DEFAULT NULL::"uuid"[]) RETURNS "public"."access_requests"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  request public.access_requests;
  permission public.access_permissions;
begin
  select * into request
  from public.access_requests
  where id = request_id and patient_profile_id = auth.uid();

  if request.id is null then raise exception 'Access request not found'; end if;
  if request.status <> 'pending' then raise exception 'Access request already resolved'; end if;

  if approve then
    if hours < 1 or hours > 720 then raise exception 'Invalid access duration'; end if;

    insert into public.access_permissions(
      request_id, hospital_id, patient_profile_id, family_member_id,
      categories, record_ids, expires_at
    ) values (
      request.id, request.hospital_id, request.patient_profile_id, request.family_member_id,
      coalesce(categories, request.categories), record_ids, now() + make_interval(hours => hours)
    ) returning * into permission;

    update public.access_requests set status = 'approved', responded_at = now() where id = request.id;
    insert into public.access_logs(actor_profile_id, hospital_id, patient_profile_id, action, metadata)
    values (auth.uid(), request.hospital_id, auth.uid(), 'access_approved', jsonb_build_object('request_id', request.id, 'permission_id', permission.id));
  else
    update public.access_requests set status = 'rejected', responded_at = now() where id = request.id;
    insert into public.access_logs(actor_profile_id, hospital_id, patient_profile_id, action, metadata)
    values (auth.uid(), request.hospital_id, auth.uid(), 'access_rejected', jsonb_build_object('request_id', request.id));
  end if;

  select * into request from public.access_requests where id = request_id;
  return request;
end;
$$;


ALTER FUNCTION "public"."respond_access_request"("request_id" "uuid", "approve" boolean, "hours" integer, "categories" "public"."record_category"[], "record_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."revoke_access"("permission_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  update public.access_permissions set status = 'revoked', revoked_at = now()
  where id = permission_id and patient_profile_id = auth.uid();
  if not found then raise exception 'Permission not found or not owned'; end if;
  insert into public.access_logs(actor_profile_id, patient_profile_id, action, metadata)
  values (auth.uid(), auth.uid(), 'access_revoked', jsonb_build_object('permission_id', permission_id));
end;
$$;


ALTER FUNCTION "public"."revoke_access"("permission_id" "uuid") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "full_name" "text" NOT NULL,
    "dob" "date",
    "gender" "public"."gender",
    "phone" "text",
    "email" "text",
    "role" "public"."app_role" DEFAULT 'patient'::"public"."app_role" NOT NULL,
    "identity_status" "public"."identity_status" DEFAULT 'unverified'::"public"."identity_status" NOT NULL,
    "aadhaar_last4" character(4),
    "avatar_path" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "aadhaar_last4_digits" CHECK ((("aadhaar_last4" IS NULL) OR ("aadhaar_last4" ~ '^\d{4}$'::"text")))
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_profile"("full_name" "text", "dob" "date" DEFAULT NULL::"date", "gender" "public"."gender" DEFAULT NULL::"public"."gender", "phone" "text" DEFAULT NULL::"text", "email" "text" DEFAULT NULL::"text", "blood_group" "text" DEFAULT NULL::"text", "height_cm" numeric DEFAULT NULL::numeric, "weight_kg" numeric DEFAULT NULL::numeric) RETURNS "public"."profiles"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  result public.profiles;
begin
  update public.profiles
  set full_name = nullif(save_profile.full_name, ''), dob = save_profile.dob,
      gender = save_profile.gender, phone = save_profile.phone, email = save_profile.email
  where id = auth.uid()
  returning * into result;

  insert into public.health_profile(profile_id, blood_group, height_cm, weight_kg)
  values (auth.uid(), blood_group, height_cm, weight_kg)
  on conflict (profile_id) do update
  set blood_group = excluded.blood_group,
      height_cm = excluded.height_cm,
      weight_kg = excluded.weight_kg;

  return result;
end;
$$;


ALTER FUNCTION "public"."save_profile"("full_name" "text", "dob" "date", "gender" "public"."gender", "phone" "text", "email" "text", "blood_group" "text", "height_cm" numeric, "weight_kg" numeric) OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."symptoms" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_profile_id" "uuid" NOT NULL,
    "recorded_at" "date" NOT NULL,
    "mood" "text",
    "symptom" "text",
    "severity" "text",
    "weight_kg" numeric,
    "sleep_hours" numeric,
    "water_ml" integer,
    "activity" "text",
    "genital_health" "text",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."symptoms" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_symptom"("recorded_at" "date", "mood" "text" DEFAULT NULL::"text", "symptom" "text" DEFAULT NULL::"text", "severity" "text" DEFAULT NULL::"text", "weight_kg" numeric DEFAULT NULL::numeric, "sleep_hours" numeric DEFAULT NULL::numeric, "water_ml" integer DEFAULT NULL::integer, "activity" "text" DEFAULT NULL::"text", "genital_health" "text" DEFAULT NULL::"text", "notes" "text" DEFAULT NULL::"text") RETURNS "public"."symptoms"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  result public.symptoms;
begin
  insert into public.symptoms(
    owner_profile_id, recorded_at, mood, symptom, severity,
    weight_kg, sleep_hours, water_ml, activity, genital_health, notes
  ) values (
    auth.uid(), recorded_at, mood, symptom, severity,
    weight_kg, sleep_hours, water_ml, activity, genital_health, notes
  )
  on conflict (owner_profile_id, recorded_at) do update
  set mood = excluded.mood,
      symptom = excluded.symptom,
      severity = excluded.severity,
      weight_kg = excluded.weight_kg,
      sleep_hours = excluded.sleep_hours,
      water_ml = excluded.water_ml,
      activity = excluded.activity,
      genital_health = excluded.genital_health,
      notes = excluded.notes
  returning * into result;

  return result;
end;
$$;


ALTER FUNCTION "public"."save_symptom"("recorded_at" "date", "mood" "text", "symptom" "text", "severity" "text", "weight_kg" numeric, "sleep_hours" numeric, "water_ml" integer, "activity" "text", "genital_health" "text", "notes" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."search_patient"("search_username" "text") RETURNS TABLE("profile_id" "uuid", "masked_name" "text", "username" "text", "birth_year" integer, "gender" "public"."gender")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not exists (
    select 1
    from public.hospital_staff hs
    join public.hospitals h on h.id = hs.hospital_id
    where hs.profile_id = auth.uid()
      and hs.is_active
      and hs.can_request_access
      and h.status = 'verified'
  ) then
    raise exception 'Not authorized to search patients';
  end if;

  insert into public.access_logs(actor_profile_id, action, metadata)
  values (auth.uid(), 'patient_search', jsonb_build_object('username', lower(search_username)));

  return query
  select p.id,
         split_part(p.full_name, ' ', 1) || ' ' || left(coalesce(split_part(p.full_name, ' ', 2), ''), 1) || '.',
         u.username::text,
         extract(year from p.dob)::integer,
         p.gender
  from public.usernames u
  join public.profiles p on p.id = u.profile_id
  where u.username = lower(search_username);
end;
$$;


ALTER FUNCTION "public"."search_patient"("search_username" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."access_logs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "actor_profile_id" "uuid",
    "hospital_id" "uuid",
    "patient_profile_id" "uuid",
    "record_id" "uuid",
    "action" "text" NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "ip" "inet",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."access_logs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."access_permissions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "request_id" "uuid" NOT NULL,
    "hospital_id" "uuid" NOT NULL,
    "patient_profile_id" "uuid" NOT NULL,
    "family_member_id" "uuid",
    "categories" "public"."record_category"[] DEFAULT '{}'::"public"."record_category"[] NOT NULL,
    "record_ids" "uuid"[],
    "starts_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "status" "public"."permission_status" DEFAULT 'active'::"public"."permission_status" NOT NULL,
    "revoked_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."access_permissions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."allergies" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_profile_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "reaction" "text",
    "severity" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."allergies" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."appointments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_profile_id" "uuid" NOT NULL,
    "family_member_id" "uuid",
    "hospital_name" "text",
    "doctor_name" "text",
    "scheduled_at" timestamp with time zone NOT NULL,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."appointments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."conditions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_profile_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "diagnosed" "date",
    "status" "text",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."conditions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."family_members" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "guardian_id" "uuid" NOT NULL,
    "full_name" "text" NOT NULL,
    "dob" "date" NOT NULL,
    "gender" "public"."gender",
    "relationship" "text" NOT NULL,
    "is_minor" boolean DEFAULT false NOT NULL,
    "own_profile_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."family_members" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."health_profile" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "profile_id" "uuid",
    "family_member_id" "uuid",
    "blood_group" "text",
    "emergency_contact_name" "text",
    "emergency_contact_phone" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "height_cm" numeric,
    "weight_kg" numeric,
    CONSTRAINT "health_profile_check" CHECK (("num_nonnulls"("profile_id", "family_member_id") = 1))
);


ALTER TABLE "public"."health_profile" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."hospital_staff" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "hospital_id" "uuid" NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "staff_role" "public"."staff_role" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "can_request_access" boolean DEFAULT false NOT NULL,
    "can_upload_records" boolean DEFAULT false NOT NULL,
    "can_view_records" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."hospital_staff" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."hospital_verifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "hospital_id" "uuid" NOT NULL,
    "document_paths" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "submitted_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "reviewed_by" "uuid",
    "decision" "text",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."hospital_verifications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."hospitals" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "registration_number" "text" NOT NULL,
    "address" "text",
    "phone" "text",
    "email" "text",
    "status" "public"."hospital_status" DEFAULT 'pending'::"public"."hospital_status" NOT NULL,
    "verified_at" timestamp with time zone,
    "verified_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."hospitals" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."identity_verifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "method" "text" NOT NULL,
    "document_path" "text",
    "status" "public"."identity_verification_status" DEFAULT 'pending_review'::"public"."identity_verification_status" NOT NULL,
    "reviewed_by" "uuid",
    "reviewed_at" timestamp with time zone,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."identity_verifications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."medical_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_profile_id" "uuid" NOT NULL,
    "family_member_id" "uuid",
    "type" "public"."history_type" NOT NULL,
    "title" "text" NOT NULL,
    "details" "text",
    "start_date" "date",
    "end_date" "date",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."medical_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."medical_records" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_profile_id" "uuid" NOT NULL,
    "family_member_id" "uuid",
    "category" "public"."record_category" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "file_path" "text",
    "mime_type" "text",
    "size_bytes" bigint,
    "sha256" "text",
    "record_date" "date" NOT NULL,
    "uploaded_by" "uuid",
    "verification_status" "text" DEFAULT 'self_uploaded'::"text" NOT NULL,
    "deleted_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "uploaded_by_hospital_id" "uuid",
    "uploaded_by_staff_id" "uuid"
);


ALTER TABLE "public"."medical_records" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."medications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_profile_id" "uuid" NOT NULL,
    "family_member_id" "uuid",
    "name" "text" NOT NULL,
    "dosage" "text",
    "frequency" "text",
    "times" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "quantity" "text",
    "start_date" "date",
    "end_date" "date",
    "active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."medications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "recipient_profile_id" "uuid" NOT NULL,
    "type" "text" NOT NULL,
    "title" "text" NOT NULL,
    "body" "text" NOT NULL,
    "link" "text",
    "read_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."notifications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."platform_admins" (
    "profile_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."platform_admins" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."prescriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "record_id" "uuid" NOT NULL,
    "hospital_id" "uuid",
    "prescribed_by_staff_id" "uuid",
    "items" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."prescriptions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."record_disputes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "record_id" "uuid" NOT NULL,
    "raised_by" "uuid" NOT NULL,
    "reason" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "resolution" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."record_disputes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."timeline_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_profile_id" "uuid" NOT NULL,
    "family_member_id" "uuid",
    "event_type" "text" NOT NULL,
    "title" "text" NOT NULL,
    "ref_table" "text",
    "ref_id" "uuid",
    "occurred_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."timeline_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."username_change_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "old_username" "text",
    "new_username" "text" NOT NULL,
    "status" "public"."request_resolution_status" DEFAULT 'pending'::"public"."request_resolution_status" NOT NULL,
    "reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."username_change_requests" OWNER TO "postgres";


ALTER TABLE ONLY "public"."access_logs"
    ADD CONSTRAINT "access_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."access_permissions"
    ADD CONSTRAINT "access_permissions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."access_requests"
    ADD CONSTRAINT "access_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."allergies"
    ADD CONSTRAINT "allergies_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."appointments"
    ADD CONSTRAINT "appointments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."conditions"
    ADD CONSTRAINT "conditions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."family_members"
    ADD CONSTRAINT "family_members_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."health_profile"
    ADD CONSTRAINT "health_profile_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."hospital_staff"
    ADD CONSTRAINT "hospital_staff_hospital_id_profile_id_key" UNIQUE ("hospital_id", "profile_id");



ALTER TABLE ONLY "public"."hospital_staff"
    ADD CONSTRAINT "hospital_staff_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."hospital_verifications"
    ADD CONSTRAINT "hospital_verifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."hospitals"
    ADD CONSTRAINT "hospitals_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."hospitals"
    ADD CONSTRAINT "hospitals_registration_number_key" UNIQUE ("registration_number");



ALTER TABLE ONLY "public"."identity_verifications"
    ADD CONSTRAINT "identity_verifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."medical_history"
    ADD CONSTRAINT "medical_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."medical_records"
    ADD CONSTRAINT "medical_records_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."medications"
    ADD CONSTRAINT "medications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_admins"
    ADD CONSTRAINT "platform_admins_pkey" PRIMARY KEY ("profile_id");



ALTER TABLE ONLY "public"."prescriptions"
    ADD CONSTRAINT "prescriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."record_disputes"
    ADD CONSTRAINT "record_disputes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."symptoms"
    ADD CONSTRAINT "symptoms_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."timeline_events"
    ADD CONSTRAINT "timeline_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."username_change_requests"
    ADD CONSTRAINT "username_change_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."usernames"
    ADD CONSTRAINT "usernames_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."usernames"
    ADD CONSTRAINT "usernames_profile_id_key" UNIQUE ("profile_id");



ALTER TABLE ONLY "public"."usernames"
    ADD CONSTRAINT "usernames_username_key" UNIQUE ("username");



CREATE INDEX "access_logs_patient_created_idx" ON "public"."access_logs" USING "btree" ("patient_profile_id", "created_at" DESC);



CREATE INDEX "access_requests_patient_status_idx" ON "public"."access_requests" USING "btree" ("patient_profile_id", "status");



CREATE UNIQUE INDEX "health_profile_profile_unique" ON "public"."health_profile" USING "btree" ("profile_id") WHERE ("profile_id" IS NOT NULL);



CREATE INDEX "medical_records_owner_category_created_idx" ON "public"."medical_records" USING "btree" ("owner_profile_id", "category", "created_at" DESC);



CREATE INDEX "medical_records_owner_sha_idx" ON "public"."medical_records" USING "btree" ("owner_profile_id", "sha256");



CREATE INDEX "notifications_recipient_read_idx" ON "public"."notifications" USING "btree" ("recipient_profile_id", "read_at");



CREATE UNIQUE INDEX "symptoms_owner_recorded_at_unique" ON "public"."symptoms" USING "btree" ("owner_profile_id", "recorded_at");



CREATE INDEX "usernames_username_idx" ON "public"."usernames" USING "btree" ("username");



CREATE OR REPLACE TRIGGER "access_logs_block_delete" BEFORE DELETE ON "public"."access_logs" FOR EACH ROW EXECUTE FUNCTION "public"."block_access_log_mutation"();



CREATE OR REPLACE TRIGGER "access_logs_block_update" BEFORE UPDATE ON "public"."access_logs" FOR EACH ROW EXECUTE FUNCTION "public"."block_access_log_mutation"();



CREATE OR REPLACE TRIGGER "access_permissions_updated_at" BEFORE UPDATE ON "public"."access_permissions" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "access_requests_updated_at" BEFORE UPDATE ON "public"."access_requests" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "allergies_updated_at" BEFORE UPDATE ON "public"."allergies" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "appointments_updated_at" BEFORE UPDATE ON "public"."appointments" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "conditions_updated_at" BEFORE UPDATE ON "public"."conditions" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "family_members_updated_at" BEFORE UPDATE ON "public"."family_members" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "health_profile_updated_at" BEFORE UPDATE ON "public"."health_profile" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "hospital_staff_updated_at" BEFORE UPDATE ON "public"."hospital_staff" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "hospital_verifications_updated_at" BEFORE UPDATE ON "public"."hospital_verifications" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "hospitals_updated_at" BEFORE UPDATE ON "public"."hospitals" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "identity_verifications_updated_at" BEFORE UPDATE ON "public"."identity_verifications" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "medical_history_updated_at" BEFORE UPDATE ON "public"."medical_history" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "medical_records_updated_at" BEFORE UPDATE ON "public"."medical_records" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "medications_updated_at" BEFORE UPDATE ON "public"."medications" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "prescriptions_updated_at" BEFORE UPDATE ON "public"."prescriptions" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "profiles_updated_at" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "record_disputes_updated_at" BEFORE UPDATE ON "public"."record_disputes" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "symptoms_updated_at" BEFORE UPDATE ON "public"."symptoms" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "username_change_requests_updated_at" BEFORE UPDATE ON "public"."username_change_requests" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



ALTER TABLE ONLY "public"."access_logs"
    ADD CONSTRAINT "access_logs_actor_profile_id_fkey" FOREIGN KEY ("actor_profile_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."access_logs"
    ADD CONSTRAINT "access_logs_patient_profile_id_fkey" FOREIGN KEY ("patient_profile_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."access_logs"
    ADD CONSTRAINT "access_logs_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "public"."medical_records"("id");



ALTER TABLE ONLY "public"."access_permissions"
    ADD CONSTRAINT "access_permissions_family_member_id_fkey" FOREIGN KEY ("family_member_id") REFERENCES "public"."family_members"("id");



ALTER TABLE ONLY "public"."access_permissions"
    ADD CONSTRAINT "access_permissions_hospital_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id");



ALTER TABLE ONLY "public"."access_permissions"
    ADD CONSTRAINT "access_permissions_patient_profile_id_fkey" FOREIGN KEY ("patient_profile_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."access_permissions"
    ADD CONSTRAINT "access_permissions_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "public"."access_requests"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."access_requests"
    ADD CONSTRAINT "access_requests_family_member_id_fkey" FOREIGN KEY ("family_member_id") REFERENCES "public"."family_members"("id");



ALTER TABLE ONLY "public"."access_requests"
    ADD CONSTRAINT "access_requests_hospital_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id");



ALTER TABLE ONLY "public"."access_requests"
    ADD CONSTRAINT "access_requests_patient_profile_id_fkey" FOREIGN KEY ("patient_profile_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."allergies"
    ADD CONSTRAINT "allergies_owner_profile_id_fkey" FOREIGN KEY ("owner_profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."appointments"
    ADD CONSTRAINT "appointments_family_member_id_fkey" FOREIGN KEY ("family_member_id") REFERENCES "public"."family_members"("id");



ALTER TABLE ONLY "public"."appointments"
    ADD CONSTRAINT "appointments_owner_profile_id_fkey" FOREIGN KEY ("owner_profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."conditions"
    ADD CONSTRAINT "conditions_owner_profile_id_fkey" FOREIGN KEY ("owner_profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."family_members"
    ADD CONSTRAINT "family_members_guardian_id_fkey" FOREIGN KEY ("guardian_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."family_members"
    ADD CONSTRAINT "family_members_own_profile_id_fkey" FOREIGN KEY ("own_profile_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."health_profile"
    ADD CONSTRAINT "health_profile_family_member_id_fkey" FOREIGN KEY ("family_member_id") REFERENCES "public"."family_members"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."health_profile"
    ADD CONSTRAINT "health_profile_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."hospital_staff"
    ADD CONSTRAINT "hospital_staff_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."hospital_staff"
    ADD CONSTRAINT "hospital_staff_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."hospital_verifications"
    ADD CONSTRAINT "hospital_verifications_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."hospital_verifications"
    ADD CONSTRAINT "hospital_verifications_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."hospitals"
    ADD CONSTRAINT "hospitals_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."identity_verifications"
    ADD CONSTRAINT "identity_verifications_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."identity_verifications"
    ADD CONSTRAINT "identity_verifications_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."medical_history"
    ADD CONSTRAINT "medical_history_family_member_id_fkey" FOREIGN KEY ("family_member_id") REFERENCES "public"."family_members"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."medical_history"
    ADD CONSTRAINT "medical_history_owner_profile_id_fkey" FOREIGN KEY ("owner_profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."medical_records"
    ADD CONSTRAINT "medical_records_family_member_id_fkey" FOREIGN KEY ("family_member_id") REFERENCES "public"."family_members"("id");



ALTER TABLE ONLY "public"."medical_records"
    ADD CONSTRAINT "medical_records_owner_profile_id_fkey" FOREIGN KEY ("owner_profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."medical_records"
    ADD CONSTRAINT "medical_records_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."medical_records"
    ADD CONSTRAINT "medical_records_uploaded_by_hospital_id_fkey" FOREIGN KEY ("uploaded_by_hospital_id") REFERENCES "public"."hospitals"("id");



ALTER TABLE ONLY "public"."medical_records"
    ADD CONSTRAINT "medical_records_uploaded_by_staff_id_fkey" FOREIGN KEY ("uploaded_by_staff_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."medications"
    ADD CONSTRAINT "medications_family_member_id_fkey" FOREIGN KEY ("family_member_id") REFERENCES "public"."family_members"("id");



ALTER TABLE ONLY "public"."medications"
    ADD CONSTRAINT "medications_owner_profile_id_fkey" FOREIGN KEY ("owner_profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_recipient_profile_id_fkey" FOREIGN KEY ("recipient_profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."platform_admins"
    ADD CONSTRAINT "platform_admins_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."prescriptions"
    ADD CONSTRAINT "prescriptions_hospital_id_fkey" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id");



ALTER TABLE ONLY "public"."prescriptions"
    ADD CONSTRAINT "prescriptions_prescribed_by_staff_id_fkey" FOREIGN KEY ("prescribed_by_staff_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."prescriptions"
    ADD CONSTRAINT "prescriptions_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "public"."medical_records"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."record_disputes"
    ADD CONSTRAINT "record_disputes_raised_by_fkey" FOREIGN KEY ("raised_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."record_disputes"
    ADD CONSTRAINT "record_disputes_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "public"."medical_records"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."symptoms"
    ADD CONSTRAINT "symptoms_owner_profile_id_fkey" FOREIGN KEY ("owner_profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."timeline_events"
    ADD CONSTRAINT "timeline_events_family_member_id_fkey" FOREIGN KEY ("family_member_id") REFERENCES "public"."family_members"("id");



ALTER TABLE ONLY "public"."timeline_events"
    ADD CONSTRAINT "timeline_events_owner_profile_id_fkey" FOREIGN KEY ("owner_profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."username_change_requests"
    ADD CONSTRAINT "username_change_requests_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."usernames"
    ADD CONSTRAINT "usernames_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE "public"."access_logs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."access_permissions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."access_requests" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "access_requests_hospital" ON "public"."access_requests" USING (("hospital_id" IN ( SELECT "public"."current_staff_hospital_ids"() AS "current_staff_hospital_ids")));



CREATE POLICY "access_requests_patient" ON "public"."access_requests" FOR SELECT USING (("patient_profile_id" = "auth"."uid"()));



ALTER TABLE "public"."allergies" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "allergies_owner" ON "public"."allergies" USING (("owner_profile_id" = "auth"."uid"())) WITH CHECK (("owner_profile_id" = "auth"."uid"()));



ALTER TABLE "public"."appointments" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "appointments_owner" ON "public"."appointments" USING (("owner_profile_id" = "auth"."uid"())) WITH CHECK (("owner_profile_id" = "auth"."uid"()));



ALTER TABLE "public"."conditions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "conditions_owner" ON "public"."conditions" USING (("owner_profile_id" = "auth"."uid"())) WITH CHECK (("owner_profile_id" = "auth"."uid"()));



ALTER TABLE "public"."family_members" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "family_owner" ON "public"."family_members" USING (("guardian_id" = "auth"."uid"())) WITH CHECK (("guardian_id" = "auth"."uid"()));



CREATE POLICY "health_owner" ON "public"."health_profile" USING (("profile_id" = "auth"."uid"())) WITH CHECK (("profile_id" = "auth"."uid"()));



ALTER TABLE "public"."health_profile" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "history_owner" ON "public"."medical_history" USING (("owner_profile_id" = "auth"."uid"())) WITH CHECK (("owner_profile_id" = "auth"."uid"()));



ALTER TABLE "public"."hospital_staff" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "hospital_verification_admin" ON "public"."hospital_verifications" USING ("public"."is_platform_admin"()) WITH CHECK ("public"."is_platform_admin"());



ALTER TABLE "public"."hospital_verifications" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."hospitals" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "hospitals_platform_all" ON "public"."hospitals" USING ("public"."is_platform_admin"()) WITH CHECK ("public"."is_platform_admin"());



CREATE POLICY "hospitals_verified_read" ON "public"."hospitals" FOR SELECT USING (("status" = 'verified'::"public"."hospital_status"));



CREATE POLICY "identity_owner" ON "public"."identity_verifications" USING (("profile_id" = "auth"."uid"())) WITH CHECK (("profile_id" = "auth"."uid"()));



ALTER TABLE "public"."identity_verifications" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "logs_hospital" ON "public"."access_logs" FOR SELECT USING (("hospital_id" IN ( SELECT "public"."current_staff_hospital_ids"() AS "current_staff_hospital_ids")));



CREATE POLICY "logs_owner" ON "public"."access_logs" FOR SELECT USING ((("actor_profile_id" = "auth"."uid"()) OR ("patient_profile_id" = "auth"."uid"())));



ALTER TABLE "public"."medical_history" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."medical_records" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."medications" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "medications_owner" ON "public"."medications" USING (("owner_profile_id" = "auth"."uid"())) WITH CHECK (("owner_profile_id" = "auth"."uid"()));



ALTER TABLE "public"."notifications" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "notifications_owner" ON "public"."notifications" USING (("recipient_profile_id" = "auth"."uid"())) WITH CHECK (("recipient_profile_id" = "auth"."uid"()));



CREATE POLICY "permissions_hospital" ON "public"."access_permissions" FOR SELECT USING (("hospital_id" IN ( SELECT "public"."current_staff_hospital_ids"() AS "current_staff_hospital_ids")));



CREATE POLICY "permissions_patient" ON "public"."access_permissions" FOR SELECT USING (("patient_profile_id" = "auth"."uid"()));



CREATE POLICY "platform_admin_read" ON "public"."platform_admins" FOR SELECT USING (("profile_id" = "auth"."uid"()));



ALTER TABLE "public"."platform_admins" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."prescriptions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "prescriptions_owner" ON "public"."prescriptions" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."medical_records" "r"
  WHERE (("r"."id" = "prescriptions"."record_id") AND ("r"."owner_profile_id" = "auth"."uid"())))));



ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profiles_admin_read" ON "public"."profiles" FOR SELECT USING ("public"."is_platform_admin"());



CREATE POLICY "profiles_own" ON "public"."profiles" USING (("id" = "auth"."uid"())) WITH CHECK (("id" = "auth"."uid"()));



CREATE POLICY "record_dispute_owner" ON "public"."record_disputes" USING (("raised_by" = "auth"."uid"())) WITH CHECK (("raised_by" = "auth"."uid"()));



ALTER TABLE "public"."record_disputes" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "records_hospital_view" ON "public"."medical_records" FOR SELECT USING ("public"."hospital_can_view_record"("id"));



CREATE POLICY "records_owner" ON "public"."medical_records" USING (("owner_profile_id" = "auth"."uid"())) WITH CHECK (("owner_profile_id" = "auth"."uid"()));



CREATE POLICY "staff_admin_write" ON "public"."hospital_staff" USING ((EXISTS ( SELECT 1
   FROM ("public"."hospital_staff" "admin_staff"
     JOIN "public"."hospitals" "h" ON (("h"."id" = "admin_staff"."hospital_id")))
  WHERE (("admin_staff"."profile_id" = "auth"."uid"()) AND ("admin_staff"."hospital_id" = "hospital_staff"."hospital_id") AND "admin_staff"."is_active" AND ("admin_staff"."staff_role" = 'hospital_admin'::"public"."staff_role") AND ("h"."status" = 'verified'::"public"."hospital_status"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."hospital_staff" "admin_staff"
     JOIN "public"."hospitals" "h" ON (("h"."id" = "admin_staff"."hospital_id")))
  WHERE (("admin_staff"."profile_id" = "auth"."uid"()) AND ("admin_staff"."hospital_id" = "hospital_staff"."hospital_id") AND "admin_staff"."is_active" AND ("admin_staff"."staff_role" = 'hospital_admin'::"public"."staff_role") AND ("h"."status" = 'verified'::"public"."hospital_status")))));



CREATE POLICY "staff_same_hospital" ON "public"."hospital_staff" FOR SELECT USING (("hospital_id" IN ( SELECT "public"."current_staff_hospital_ids"() AS "current_staff_hospital_ids")));



ALTER TABLE "public"."symptoms" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "symptoms_owner" ON "public"."symptoms" USING (("owner_profile_id" = "auth"."uid"())) WITH CHECK (("owner_profile_id" = "auth"."uid"()));



ALTER TABLE "public"."timeline_events" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "timeline_owner" ON "public"."timeline_events" USING (("owner_profile_id" = "auth"."uid"())) WITH CHECK (("owner_profile_id" = "auth"."uid"()));



CREATE POLICY "username_change_owner" ON "public"."username_change_requests" USING (("profile_id" = "auth"."uid"())) WITH CHECK (("profile_id" = "auth"."uid"()));



ALTER TABLE "public"."username_change_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."usernames" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "usernames_admin_read" ON "public"."usernames" FOR SELECT USING ("public"."is_platform_admin"());



CREATE POLICY "usernames_own" ON "public"."usernames" USING (("profile_id" = "auth"."uid"())) WITH CHECK (("profile_id" = "auth"."uid"()));



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON FUNCTION "public"."block_access_log_mutation"() TO "anon";
GRANT ALL ON FUNCTION "public"."block_access_log_mutation"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."block_access_log_mutation"() TO "service_role";



GRANT ALL ON FUNCTION "public"."check_username_available"("candidate" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."check_username_available"("candidate" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_username_available"("candidate" "text") TO "service_role";



GRANT ALL ON TABLE "public"."usernames" TO "anon";
GRANT ALL ON TABLE "public"."usernames" TO "authenticated";
GRANT ALL ON TABLE "public"."usernames" TO "service_role";



GRANT ALL ON FUNCTION "public"."claim_username"("candidate" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."claim_username"("candidate" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."claim_username"("candidate" "text") TO "service_role";



GRANT ALL ON TABLE "public"."access_requests" TO "anon";
GRANT ALL ON TABLE "public"."access_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."access_requests" TO "service_role";



GRANT ALL ON FUNCTION "public"."create_access_request"("patient" "uuid", "purpose" "text", "categories" "public"."record_category"[], "hours" integer, "family_member_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."create_access_request"("patient" "uuid", "purpose" "text", "categories" "public"."record_category"[], "hours" integer, "family_member_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_access_request"("patient" "uuid", "purpose" "text", "categories" "public"."record_category"[], "hours" integer, "family_member_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."current_staff_hospital_ids"() TO "anon";
GRANT ALL ON FUNCTION "public"."current_staff_hospital_ids"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_staff_hospital_ids"() TO "service_role";



GRANT ALL ON FUNCTION "public"."expire_access_permissions"() TO "anon";
GRANT ALL ON FUNCTION "public"."expire_access_permissions"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."expire_access_permissions"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



GRANT ALL ON FUNCTION "public"."has_staff_permission"("hospital_id" "uuid", "perm" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."has_staff_permission"("hospital_id" "uuid", "perm" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."has_staff_permission"("hospital_id" "uuid", "perm" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."hospital_can_view_record"("record_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."hospital_can_view_record"("record_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."hospital_can_view_record"("record_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_platform_admin"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_platform_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_platform_admin"() TO "service_role";



GRANT ALL ON FUNCTION "public"."request_username_change"("new_username" "text", "reason" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."request_username_change"("new_username" "text", "reason" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."request_username_change"("new_username" "text", "reason" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."respond_access_request"("request_id" "uuid", "approve" boolean, "hours" integer, "categories" "public"."record_category"[], "record_ids" "uuid"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."respond_access_request"("request_id" "uuid", "approve" boolean, "hours" integer, "categories" "public"."record_category"[], "record_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."respond_access_request"("request_id" "uuid", "approve" boolean, "hours" integer, "categories" "public"."record_category"[], "record_ids" "uuid"[]) TO "service_role";



GRANT ALL ON FUNCTION "public"."revoke_access"("permission_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."revoke_access"("permission_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."revoke_access"("permission_id" "uuid") TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON FUNCTION "public"."save_profile"("full_name" "text", "dob" "date", "gender" "public"."gender", "phone" "text", "email" "text", "blood_group" "text", "height_cm" numeric, "weight_kg" numeric) TO "anon";
GRANT ALL ON FUNCTION "public"."save_profile"("full_name" "text", "dob" "date", "gender" "public"."gender", "phone" "text", "email" "text", "blood_group" "text", "height_cm" numeric, "weight_kg" numeric) TO "authenticated";
GRANT ALL ON FUNCTION "public"."save_profile"("full_name" "text", "dob" "date", "gender" "public"."gender", "phone" "text", "email" "text", "blood_group" "text", "height_cm" numeric, "weight_kg" numeric) TO "service_role";



GRANT ALL ON TABLE "public"."symptoms" TO "anon";
GRANT ALL ON TABLE "public"."symptoms" TO "authenticated";
GRANT ALL ON TABLE "public"."symptoms" TO "service_role";



GRANT ALL ON FUNCTION "public"."save_symptom"("recorded_at" "date", "mood" "text", "symptom" "text", "severity" "text", "weight_kg" numeric, "sleep_hours" numeric, "water_ml" integer, "activity" "text", "genital_health" "text", "notes" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."save_symptom"("recorded_at" "date", "mood" "text", "symptom" "text", "severity" "text", "weight_kg" numeric, "sleep_hours" numeric, "water_ml" integer, "activity" "text", "genital_health" "text", "notes" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."save_symptom"("recorded_at" "date", "mood" "text", "symptom" "text", "severity" "text", "weight_kg" numeric, "sleep_hours" numeric, "water_ml" integer, "activity" "text", "genital_health" "text", "notes" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."search_patient"("search_username" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."search_patient"("search_username" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."search_patient"("search_username" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";



GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."access_logs" TO "anon";
GRANT SELECT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."access_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."access_logs" TO "service_role";



GRANT ALL ON TABLE "public"."access_permissions" TO "anon";
GRANT ALL ON TABLE "public"."access_permissions" TO "authenticated";
GRANT ALL ON TABLE "public"."access_permissions" TO "service_role";



GRANT ALL ON TABLE "public"."allergies" TO "anon";
GRANT ALL ON TABLE "public"."allergies" TO "authenticated";
GRANT ALL ON TABLE "public"."allergies" TO "service_role";



GRANT ALL ON TABLE "public"."appointments" TO "anon";
GRANT ALL ON TABLE "public"."appointments" TO "authenticated";
GRANT ALL ON TABLE "public"."appointments" TO "service_role";



GRANT ALL ON TABLE "public"."conditions" TO "anon";
GRANT ALL ON TABLE "public"."conditions" TO "authenticated";
GRANT ALL ON TABLE "public"."conditions" TO "service_role";



GRANT ALL ON TABLE "public"."family_members" TO "anon";
GRANT ALL ON TABLE "public"."family_members" TO "authenticated";
GRANT ALL ON TABLE "public"."family_members" TO "service_role";



GRANT ALL ON TABLE "public"."health_profile" TO "anon";
GRANT ALL ON TABLE "public"."health_profile" TO "authenticated";
GRANT ALL ON TABLE "public"."health_profile" TO "service_role";



GRANT ALL ON TABLE "public"."hospital_staff" TO "anon";
GRANT ALL ON TABLE "public"."hospital_staff" TO "authenticated";
GRANT ALL ON TABLE "public"."hospital_staff" TO "service_role";



GRANT ALL ON TABLE "public"."hospital_verifications" TO "anon";
GRANT ALL ON TABLE "public"."hospital_verifications" TO "authenticated";
GRANT ALL ON TABLE "public"."hospital_verifications" TO "service_role";



GRANT ALL ON TABLE "public"."hospitals" TO "anon";
GRANT ALL ON TABLE "public"."hospitals" TO "authenticated";
GRANT ALL ON TABLE "public"."hospitals" TO "service_role";



GRANT ALL ON TABLE "public"."identity_verifications" TO "anon";
GRANT ALL ON TABLE "public"."identity_verifications" TO "authenticated";
GRANT ALL ON TABLE "public"."identity_verifications" TO "service_role";



GRANT ALL ON TABLE "public"."medical_history" TO "anon";
GRANT ALL ON TABLE "public"."medical_history" TO "authenticated";
GRANT ALL ON TABLE "public"."medical_history" TO "service_role";



GRANT ALL ON TABLE "public"."medical_records" TO "anon";
GRANT ALL ON TABLE "public"."medical_records" TO "authenticated";
GRANT ALL ON TABLE "public"."medical_records" TO "service_role";



GRANT ALL ON TABLE "public"."medications" TO "anon";
GRANT ALL ON TABLE "public"."medications" TO "authenticated";
GRANT ALL ON TABLE "public"."medications" TO "service_role";



GRANT ALL ON TABLE "public"."notifications" TO "anon";
GRANT ALL ON TABLE "public"."notifications" TO "authenticated";
GRANT ALL ON TABLE "public"."notifications" TO "service_role";



GRANT ALL ON TABLE "public"."platform_admins" TO "anon";
GRANT ALL ON TABLE "public"."platform_admins" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_admins" TO "service_role";



GRANT ALL ON TABLE "public"."prescriptions" TO "anon";
GRANT ALL ON TABLE "public"."prescriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."prescriptions" TO "service_role";



GRANT ALL ON TABLE "public"."record_disputes" TO "anon";
GRANT ALL ON TABLE "public"."record_disputes" TO "authenticated";
GRANT ALL ON TABLE "public"."record_disputes" TO "service_role";



GRANT ALL ON TABLE "public"."timeline_events" TO "anon";
GRANT ALL ON TABLE "public"."timeline_events" TO "authenticated";
GRANT ALL ON TABLE "public"."timeline_events" TO "service_role";



GRANT ALL ON TABLE "public"."username_change_requests" TO "anon";
GRANT ALL ON TABLE "public"."username_change_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."username_change_requests" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";







