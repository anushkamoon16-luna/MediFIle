
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "access_logs": {
                  Row: {
                    "action": string,"actor_profile_id": string | null,"created_at": string,"hospital_id": string | null,"id": string,"ip": unknown,"metadata": NonNullable<Json>,"patient_profile_id": string | null,"record_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_profile_id"?: string | null,"created_at"?: string,"hospital_id"?: string | null,"id"?: string,"ip"?: unknown,"metadata"?: NonNullable<Json>,"patient_profile_id"?: string | null,"record_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_profile_id"?: string | null,"created_at"?: string,"hospital_id"?: string | null,"id"?: string,"ip"?: unknown,"metadata"?: NonNullable<Json>,"patient_profile_id"?: string | null,"record_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "access_logs_actor_profile_id_fkey"
      columns: ["actor_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "access_logs_patient_profile_id_fkey"
      columns: ["patient_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "access_logs_record_id_fkey"
      columns: ["record_id"]
isOneToOne: false
      referencedRelation: "medical_records"
      referencedColumns: ["id"]
    }
                  ]
                },"access_permissions": {
                  Row: {
                    "categories": (Database["public"]['Enums']["record_category"])[],"created_at": string,"expires_at": string,"family_member_id": string | null,"hospital_id": string,"id": string,"patient_profile_id": string,"record_ids": (string)[] | null,"request_id": string,"revoked_at": string | null,"starts_at": string,"status": Database["public"]['Enums']["permission_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "categories"?: (Database["public"]['Enums']["record_category"])[],"created_at"?: string,"expires_at": string,"family_member_id"?: string | null,"hospital_id": string,"id"?: string,"patient_profile_id": string,"record_ids"?: (string)[] | null,"request_id": string,"revoked_at"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["permission_status"],"updated_at"?: string
                  }
                  Update: {
                    "categories"?: (Database["public"]['Enums']["record_category"])[],"created_at"?: string,"expires_at"?: string,"family_member_id"?: string | null,"hospital_id"?: string,"id"?: string,"patient_profile_id"?: string,"record_ids"?: (string)[] | null,"request_id"?: string,"revoked_at"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["permission_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "access_permissions_family_member_id_fkey"
      columns: ["family_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "access_permissions_hospital_fk"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "access_permissions_patient_profile_id_fkey"
      columns: ["patient_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "access_permissions_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "access_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"access_requests": {
                  Row: {
                    "categories": (Database["public"]['Enums']["record_category"])[],"created_at": string,"family_member_id": string | null,"hospital_id": string,"id": string,"is_emergency": boolean,"patient_profile_id": string,"purpose": string,"requested_by_staff_id": string,"requested_duration_hours": number,"responded_at": string | null,"status": Database["public"]['Enums']["request_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "categories"?: (Database["public"]['Enums']["record_category"])[],"created_at"?: string,"family_member_id"?: string | null,"hospital_id": string,"id"?: string,"is_emergency"?: boolean,"patient_profile_id": string,"purpose": string,"requested_by_staff_id": string,"requested_duration_hours": number,"responded_at"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Update: {
                    "categories"?: (Database["public"]['Enums']["record_category"])[],"created_at"?: string,"family_member_id"?: string | null,"hospital_id"?: string,"id"?: string,"is_emergency"?: boolean,"patient_profile_id"?: string,"purpose"?: string,"requested_by_staff_id"?: string,"requested_duration_hours"?: number,"responded_at"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "access_requests_family_member_id_fkey"
      columns: ["family_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "access_requests_hospital_fk"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "access_requests_patient_profile_id_fkey"
      columns: ["patient_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"allergies": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"owner_profile_id": string,"reaction": string | null,"severity": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"owner_profile_id": string,"reaction"?: string | null,"severity"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"owner_profile_id"?: string,"reaction"?: string | null,"severity"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "allergies_owner_profile_id_fkey"
      columns: ["owner_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"appointments": {
                  Row: {
                    "created_at": string,"doctor_name": string | null,"family_member_id": string | null,"hospital_name": string | null,"id": string,"notes": string | null,"owner_profile_id": string,"scheduled_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"doctor_name"?: string | null,"family_member_id"?: string | null,"hospital_name"?: string | null,"id"?: string,"notes"?: string | null,"owner_profile_id": string,"scheduled_at": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"doctor_name"?: string | null,"family_member_id"?: string | null,"hospital_name"?: string | null,"id"?: string,"notes"?: string | null,"owner_profile_id"?: string,"scheduled_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_family_member_id_fkey"
      columns: ["family_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_owner_profile_id_fkey"
      columns: ["owner_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"conditions": {
                  Row: {
                    "created_at": string,"diagnosed": string | null,"id": string,"name": string,"notes": string | null,"owner_profile_id": string,"status": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"diagnosed"?: string | null,"id"?: string,"name": string,"notes"?: string | null,"owner_profile_id": string,"status"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"diagnosed"?: string | null,"id"?: string,"name"?: string,"notes"?: string | null,"owner_profile_id"?: string,"status"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conditions_owner_profile_id_fkey"
      columns: ["owner_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"family_members": {
                  Row: {
                    "created_at": string,"dob": string,"full_name": string,"gender": Database["public"]['Enums']["gender"] | null,"guardian_id": string,"id": string,"is_minor": boolean,"own_profile_id": string | null,"relationship": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dob": string,"full_name": string,"gender"?: Database["public"]['Enums']["gender"] | null,"guardian_id": string,"id"?: string,"is_minor"?: boolean,"own_profile_id"?: string | null,"relationship": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"dob"?: string,"full_name"?: string,"gender"?: Database["public"]['Enums']["gender"] | null,"guardian_id"?: string,"id"?: string,"is_minor"?: boolean,"own_profile_id"?: string | null,"relationship"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "family_members_guardian_id_fkey"
      columns: ["guardian_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "family_members_own_profile_id_fkey"
      columns: ["own_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"health_profile": {
                  Row: {
                    "blood_group": string | null,"created_at": string,"emergency_contact_name": string | null,"emergency_contact_phone": string | null,"family_member_id": string | null,"height_cm": number | null,"id": string,"profile_id": string | null,"updated_at": string,"weight_kg": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "blood_group"?: string | null,"created_at"?: string,"emergency_contact_name"?: string | null,"emergency_contact_phone"?: string | null,"family_member_id"?: string | null,"height_cm"?: number | null,"id"?: string,"profile_id"?: string | null,"updated_at"?: string,"weight_kg"?: number | null
                  }
                  Update: {
                    "blood_group"?: string | null,"created_at"?: string,"emergency_contact_name"?: string | null,"emergency_contact_phone"?: string | null,"family_member_id"?: string | null,"height_cm"?: number | null,"id"?: string,"profile_id"?: string | null,"updated_at"?: string,"weight_kg"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "health_profile_family_member_id_fkey"
      columns: ["family_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "health_profile_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"hospital_staff": {
                  Row: {
                    "can_request_access": boolean,"can_upload_records": boolean,"can_view_records": boolean,"created_at": string,"hospital_id": string,"id": string,"is_active": boolean,"profile_id": string,"staff_role": Database["public"]['Enums']["staff_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "can_request_access"?: boolean,"can_upload_records"?: boolean,"can_view_records"?: boolean,"created_at"?: string,"hospital_id": string,"id"?: string,"is_active"?: boolean,"profile_id": string,"staff_role": Database["public"]['Enums']["staff_role"],"updated_at"?: string
                  }
                  Update: {
                    "can_request_access"?: boolean,"can_upload_records"?: boolean,"can_view_records"?: boolean,"created_at"?: string,"hospital_id"?: string,"id"?: string,"is_active"?: boolean,"profile_id"?: string,"staff_role"?: Database["public"]['Enums']["staff_role"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hospital_staff_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hospital_staff_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"hospital_verifications": {
                  Row: {
                    "created_at": string,"decision": string | null,"document_paths": (string)[],"hospital_id": string,"id": string,"notes": string | null,"reviewed_by": string | null,"submitted_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decision"?: string | null,"document_paths"?: (string)[],"hospital_id": string,"id"?: string,"notes"?: string | null,"reviewed_by"?: string | null,"submitted_at"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"decision"?: string | null,"document_paths"?: (string)[],"hospital_id"?: string,"id"?: string,"notes"?: string | null,"reviewed_by"?: string | null,"submitted_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hospital_verifications_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hospital_verifications_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"hospital_appointments": {
                  Row: {
                    "accepted_by": string | null,"concern": string,"created_at": string,"created_by": string,"department": string,"doctor_name": string,"doctor_profile_id": string | null,"family_member_id": string | null,"hospital_id": string,"id": string,"notes": string | null,"patient_name": string,"patient_profile_id": string | null,"priority": string,"requested_by": string,"scheduled_date": string,"scheduled_time": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_by"?: string | null,"concern": string,"created_at"?: string,"created_by"?: string,"department": string,"doctor_name"?: string,"doctor_profile_id"?: string | null,"family_member_id"?: string | null,"hospital_id": string,"id"?: string,"notes"?: string | null,"patient_name": string,"patient_profile_id"?: string | null,"priority"?: string,"requested_by"?: string,"scheduled_date": string,"scheduled_time": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "accepted_by"?: string | null,"concern"?: string,"created_at"?: string,"created_by"?: string,"department"?: string,"doctor_name"?: string,"doctor_profile_id"?: string | null,"family_member_id"?: string | null,"hospital_id"?: string,"id"?: string,"notes"?: string | null,"patient_name"?: string,"patient_profile_id"?: string | null,"priority"?: string,"requested_by"?: string,"scheduled_date"?: string,"scheduled_time"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hospital_appointments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hospital_appointments_doctor_profile_id_fkey"
      columns: ["doctor_profile_id"]
isOneToOne: false
      referencedRelation: "doctor_profiles"
      referencedColumns: ["profile_id"]
    },{
      foreignKeyName: "hospital_appointments_family_member_id_fkey"
      columns: ["family_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hospital_appointments_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hospital_appointments_patient_profile_id_fkey"
      columns: ["patient_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"hospitals": {
                  Row: {
                    "address": string | null,"created_at": string,"email": string | null,"id": string,"name": string,"phone": string | null,"registration_number": string,"status": Database["public"]['Enums']["hospital_status"],"updated_at": string,"verified_at": string | null,"verified_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"name": string,"phone"?: string | null,"registration_number": string,"status"?: Database["public"]['Enums']["hospital_status"],"updated_at"?: string,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"name"?: string,"phone"?: string | null,"registration_number"?: string,"status"?: Database["public"]['Enums']["hospital_status"],"updated_at"?: string,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "hospitals_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"identity_verifications": {
                  Row: {
                    "created_at": string,"document_path": string | null,"id": string,"method": string,"notes": string | null,"profile_id": string,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["identity_verification_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"document_path"?: string | null,"id"?: string,"method": string,"notes"?: string | null,"profile_id": string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["identity_verification_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"document_path"?: string | null,"id"?: string,"method"?: string,"notes"?: string | null,"profile_id"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["identity_verification_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "identity_verifications_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "identity_verifications_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"medical_history": {
                  Row: {
                    "created_at": string,"details": string | null,"end_date": string | null,"family_member_id": string | null,"id": string,"owner_profile_id": string,"start_date": string | null,"title": string,"type": Database["public"]['Enums']["history_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"details"?: string | null,"end_date"?: string | null,"family_member_id"?: string | null,"id"?: string,"owner_profile_id": string,"start_date"?: string | null,"title": string,"type": Database["public"]['Enums']["history_type"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"details"?: string | null,"end_date"?: string | null,"family_member_id"?: string | null,"id"?: string,"owner_profile_id"?: string,"start_date"?: string | null,"title"?: string,"type"?: Database["public"]['Enums']["history_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "medical_history_family_member_id_fkey"
      columns: ["family_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "medical_history_owner_profile_id_fkey"
      columns: ["owner_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"medical_records": {
                  Row: {
                    "category": Database["public"]['Enums']["record_category"],"created_at": string,"deleted_at": string | null,"description": string | null,"family_member_id": string | null,"file_path": string | null,"id": string,"mime_type": string | null,"owner_profile_id": string,"record_date": string,"sha256": string | null,"size_bytes": number | null,"title": string,"updated_at": string,"uploaded_by": string | null,"uploaded_by_hospital_id": string | null,"uploaded_by_staff_id": string | null,"verification_status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": Database["public"]['Enums']["record_category"],"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"family_member_id"?: string | null,"file_path"?: string | null,"id"?: string,"mime_type"?: string | null,"owner_profile_id": string,"record_date": string,"sha256"?: string | null,"size_bytes"?: number | null,"title": string,"updated_at"?: string,"uploaded_by"?: string | null,"uploaded_by_hospital_id"?: string | null,"uploaded_by_staff_id"?: string | null,"verification_status"?: string
                  }
                  Update: {
                    "category"?: Database["public"]['Enums']["record_category"],"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"family_member_id"?: string | null,"file_path"?: string | null,"id"?: string,"mime_type"?: string | null,"owner_profile_id"?: string,"record_date"?: string,"sha256"?: string | null,"size_bytes"?: number | null,"title"?: string,"updated_at"?: string,"uploaded_by"?: string | null,"uploaded_by_hospital_id"?: string | null,"uploaded_by_staff_id"?: string | null,"verification_status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "medical_records_family_member_id_fkey"
      columns: ["family_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "medical_records_owner_profile_id_fkey"
      columns: ["owner_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "medical_records_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "medical_records_uploaded_by_hospital_id_fkey"
      columns: ["uploaded_by_hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "medical_records_uploaded_by_staff_id_fkey"
      columns: ["uploaded_by_staff_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"medications": {
                  Row: {
                    "active": boolean,"created_at": string,"dosage": string | null,"end_date": string | null,"family_member_id": string | null,"frequency": string | null,"id": string,"name": string,"owner_profile_id": string,"quantity": string | null,"start_date": string | null,"times": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"dosage"?: string | null,"end_date"?: string | null,"family_member_id"?: string | null,"frequency"?: string | null,"id"?: string,"name": string,"owner_profile_id": string,"quantity"?: string | null,"start_date"?: string | null,"times"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"dosage"?: string | null,"end_date"?: string | null,"family_member_id"?: string | null,"frequency"?: string | null,"id"?: string,"name"?: string,"owner_profile_id"?: string,"quantity"?: string | null,"start_date"?: string | null,"times"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "medications_family_member_id_fkey"
      columns: ["family_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "medications_owner_profile_id_fkey"
      columns: ["owner_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"link": string | null,"read_at": string | null,"recipient_profile_id": string,"title": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"link"?: string | null,"read_at"?: string | null,"recipient_profile_id": string,"title": string,"type": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"link"?: string | null,"read_at"?: string | null,"recipient_profile_id"?: string,"title"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_recipient_profile_id_fkey"
      columns: ["recipient_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_admins": {
                  Row: {
                    "created_at": string,"profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"profile_id": string
                  }
                  Update: {
                    "created_at"?: string,"profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_admins_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"prescriptions": {
                  Row: {
                    "created_at": string,"hospital_id": string | null,"id": string,"items": NonNullable<Json>,"prescribed_by_staff_id": string | null,"record_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"hospital_id"?: string | null,"id"?: string,"items"?: NonNullable<Json>,"prescribed_by_staff_id"?: string | null,"record_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"hospital_id"?: string | null,"id"?: string,"items"?: NonNullable<Json>,"prescribed_by_staff_id"?: string | null,"record_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "prescriptions_hospital_id_fkey"
      columns: ["hospital_id"]
isOneToOne: false
      referencedRelation: "hospitals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescriptions_prescribed_by_staff_id_fkey"
      columns: ["prescribed_by_staff_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prescriptions_record_id_fkey"
      columns: ["record_id"]
isOneToOne: false
      referencedRelation: "medical_records"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "aadhaar_last4": string | null,"avatar_path": string | null,"created_at": string,"dob": string | null,"email": string | null,"full_name": string,"gender": Database["public"]['Enums']["gender"] | null,"id": string,"identity_status": Database["public"]['Enums']["identity_status"],"phone": string | null,"role": Database["public"]['Enums']["app_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aadhaar_last4"?: string | null,"avatar_path"?: string | null,"created_at"?: string,"dob"?: string | null,"email"?: string | null,"full_name": string,"gender"?: Database["public"]['Enums']["gender"] | null,"id": string,"identity_status"?: Database["public"]['Enums']["identity_status"],"phone"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Update: {
                    "aadhaar_last4"?: string | null,"avatar_path"?: string | null,"created_at"?: string,"dob"?: string | null,"email"?: string | null,"full_name"?: string,"gender"?: Database["public"]['Enums']["gender"] | null,"id"?: string,"identity_status"?: Database["public"]['Enums']["identity_status"],"phone"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"record_disputes": {
                  Row: {
                    "created_at": string,"id": string,"raised_by": string,"reason": string,"record_id": string,"resolution": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"raised_by": string,"reason": string,"record_id": string,"resolution"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"raised_by"?: string,"reason"?: string,"record_id"?: string,"resolution"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "record_disputes_raised_by_fkey"
      columns: ["raised_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "record_disputes_record_id_fkey"
      columns: ["record_id"]
isOneToOne: false
      referencedRelation: "medical_records"
      referencedColumns: ["id"]
    }
                  ]
                },"symptoms": {
                  Row: {
                    "activity": string | null,"created_at": string,"genital_health": string | null,"id": string,"mood": string | null,"notes": string | null,"owner_profile_id": string,"recorded_at": string,"severity": string | null,"sleep_hours": number | null,"symptom": string | null,"updated_at": string,"water_ml": number | null,"weight_kg": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "activity"?: string | null,"created_at"?: string,"genital_health"?: string | null,"id"?: string,"mood"?: string | null,"notes"?: string | null,"owner_profile_id": string,"recorded_at": string,"severity"?: string | null,"sleep_hours"?: number | null,"symptom"?: string | null,"updated_at"?: string,"water_ml"?: number | null,"weight_kg"?: number | null
                  }
                  Update: {
                    "activity"?: string | null,"created_at"?: string,"genital_health"?: string | null,"id"?: string,"mood"?: string | null,"notes"?: string | null,"owner_profile_id"?: string,"recorded_at"?: string,"severity"?: string | null,"sleep_hours"?: number | null,"symptom"?: string | null,"updated_at"?: string,"water_ml"?: number | null,"weight_kg"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "symptoms_owner_profile_id_fkey"
      columns: ["owner_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"timeline_events": {
                  Row: {
                    "created_at": string,"event_type": string,"family_member_id": string | null,"id": string,"occurred_at": string,"owner_profile_id": string,"ref_id": string | null,"ref_table": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_type": string,"family_member_id"?: string | null,"id"?: string,"occurred_at"?: string,"owner_profile_id": string,"ref_id"?: string | null,"ref_table"?: string | null,"title": string
                  }
                  Update: {
                    "created_at"?: string,"event_type"?: string,"family_member_id"?: string | null,"id"?: string,"occurred_at"?: string,"owner_profile_id"?: string,"ref_id"?: string | null,"ref_table"?: string | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "timeline_events_family_member_id_fkey"
      columns: ["family_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "timeline_events_owner_profile_id_fkey"
      columns: ["owner_profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"username_change_requests": {
                  Row: {
                    "created_at": string,"id": string,"new_username": string,"old_username": string | null,"profile_id": string,"reason": string | null,"status": Database["public"]['Enums']["request_resolution_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"new_username": string,"old_username"?: string | null,"profile_id": string,"reason"?: string | null,"status"?: Database["public"]['Enums']["request_resolution_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"new_username"?: string,"old_username"?: string | null,"profile_id"?: string,"reason"?: string | null,"status"?: Database["public"]['Enums']["request_resolution_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "username_change_requests_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"usernames": {
                  Row: {
                    "change_count": number,"changed_at": string | null,"id": string,"profile_id": string,"username": string
                  }
                  ComputedFields: never
                  Insert: {
                    "change_count"?: number,"changed_at"?: string | null,"id"?: string,"profile_id": string,"username": string
                  }
                  Update: {
                    "change_count"?: number,"changed_at"?: string | null,"id"?: string,"profile_id"?: string,"username"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "usernames_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "check_username_available":
{ Args: { "candidate": string }; Returns: boolean
                           },
"claim_username":
{ Args: { "candidate": string }; Returns: {
              "change_count": number,
"changed_at": string | null,
"id": string,
"profile_id": string,
"username": string
            }
                          SetofOptions: {
        from: "*"
        to: "usernames"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_access_request":
{ Args: { "categories": (Database["public"]['Enums']["record_category"])[],"family_member_id"?: string,"hours": number,"patient": string,"purpose": string }; Returns: {
              "categories": (Database["public"]['Enums']["record_category"])[],
"created_at": string,
"family_member_id": string | null,
"hospital_id": string,
"id": string,
"is_emergency": boolean,
"patient_profile_id": string,
"purpose": string,
"requested_by_staff_id": string,
"requested_duration_hours": number,
"responded_at": string | null,
"status": Database["public"]['Enums']["request_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "access_requests"
        isOneToOne: true
        isSetofReturn: false
      } },
"current_staff_hospital_ids":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"expire_access_permissions":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"has_staff_permission":
{ Args: { "hospital_id": string,"perm": string }; Returns: boolean
                           },
"hospital_can_view_record":
{ Args: { "record_id": string }; Returns: boolean
                           },
"is_platform_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"register_hospital":
{ Args: { "document_paths"?: string[],"hospital_address"?: string | null,"hospital_email"?: string | null,"hospital_name": string,"hospital_phone"?: string | null,"registration_number": string }; Returns: Database["public"]["Tables"]["hospitals"]["Row"]
                           },
"resubmit_hospital_verification":
{ Args: { "document_paths": string[],"target_hospital": string }; Returns: Database["public"]["Tables"]["hospitals"]["Row"]
                           },
"request_username_change":
{ Args: { "new_username": string,"reason"?: string }; Returns: string
                           },
"decide_hospital_verification":
{ Args: { "decision": string,"review_notes"?: string | null,"target_hospital": string }; Returns: Database["public"]["Tables"]["hospitals"]["Row"]
                           },
"respond_to_hospital_appointment":
{ Args: { "appointment_id": string,"response": string }; Returns: Database["public"]["Tables"]["hospital_appointments"]["Row"]
                           },
"reschedule_hospital_appointment":
{ Args: { "appointment_id": string,"scheduled_date": string,"scheduled_time": string }; Returns: Database["public"]["Tables"]["hospital_appointments"]["Row"]
                           },
"respond_access_request":
{ Args: { "approve": boolean,"categories"?: (Database["public"]['Enums']["record_category"])[],"hours": number,"record_ids"?: (string)[],"request_id": string }; Returns: {
              "categories": (Database["public"]['Enums']["record_category"])[],
"created_at": string,
"family_member_id": string | null,
"hospital_id": string,
"id": string,
"is_emergency": boolean,
"patient_profile_id": string,
"purpose": string,
"requested_by_staff_id": string,
"requested_duration_hours": number,
"responded_at": string | null,
"status": Database["public"]['Enums']["request_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "access_requests"
        isOneToOne: true
        isSetofReturn: false
      } },
"revoke_access":
{ Args: { "permission_id": string }; Returns: undefined
                           },
"save_profile":
{ Args: { "blood_group"?: string,"dob"?: string,"email"?: string,"full_name": string,"gender"?: Database["public"]['Enums']["gender"],"height_cm"?: number,"phone"?: string,"weight_kg"?: number }; Returns: {
              "aadhaar_last4": string | null,
"avatar_path": string | null,
"created_at": string,
"dob": string | null,
"email": string | null,
"full_name": string,
"gender": Database["public"]['Enums']["gender"] | null,
"id": string,
"identity_status": Database["public"]['Enums']["identity_status"],
"phone": string | null,
"role": Database["public"]['Enums']["app_role"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: true
        isSetofReturn: false
      } },
"save_symptom":
{ Args: { "activity"?: string,"genital_health"?: string,"mood"?: string,"notes"?: string,"recorded_at": string,"severity"?: string,"sleep_hours"?: number,"symptom"?: string,"water_ml"?: number,"weight_kg"?: number }; Returns: {
              "activity": string | null,
"created_at": string,
"genital_health": string | null,
"id": string,
"mood": string | null,
"notes": string | null,
"owner_profile_id": string,
"recorded_at": string,
"severity": string | null,
"sleep_hours": number | null,
"symptom": string | null,
"updated_at": string,
"water_ml": number | null,
"weight_kg": number | null
            }
                          SetofOptions: {
        from: "*"
        to: "symptoms"
        isOneToOne: true
        isSetofReturn: false
      } },
"search_patient":
{ Args: { "search_username": string }; Returns: {
              "birth_year": number,"gender": Database["public"]['Enums']["gender"],"masked_name": string,"profile_id": string,"username": string
            }[]
                           }
          }
          Enums: {
            "app_role": "patient"|"hospital_staff"|"doctor"|"platform_admin","gender": "male"|"female"|"other"|"prefer_not_to_say","history_type": "illness"|"condition"|"allergy"|"surgery"|"medication"|"family_history","hospital_status": "pending"|"verified"|"rejected"|"suspended","identity_status": "unverified"|"pending_review"|"verified","identity_verification_status": "unverified"|"pending_review"|"verified","permission_status": "active"|"revoked"|"expired","record_category": "blood_test"|"prescription"|"xray"|"mri"|"ct_scan"|"ultrasound"|"discharge_summary"|"vaccination"|"medical_certificate"|"other","request_resolution_status": "pending"|"approved"|"rejected"|"cancelled","request_status": "pending"|"approved"|"rejected"|"cancelled"|"expired","staff_role": "hospital_admin"|"manager"|"receptionist"|"doctor"|"nurse"|"paramedical"|"lab_technician"|"records_officer","verification_status": "self_uploaded"|"hospital_verified"|"disputed"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_role": ["patient", "hospital_staff", "doctor", "platform_admin"],"gender": ["male", "female", "other", "prefer_not_to_say"],"history_type": ["illness", "condition", "allergy", "surgery", "medication", "family_history"],"hospital_status": ["pending", "verified", "rejected", "suspended"],"identity_status": ["unverified", "pending_review", "verified"],"identity_verification_status": ["unverified", "pending_review", "verified"],"permission_status": ["active", "revoked", "expired"],"record_category": ["blood_test", "prescription", "xray", "mri", "ct_scan", "ultrasound", "discharge_summary", "vaccination", "medical_certificate", "other"],"request_resolution_status": ["pending", "approved", "rejected", "cancelled"],"request_status": ["pending", "approved", "rejected", "cancelled", "expired"],"staff_role": ["hospital_admin", "manager", "receptionist", "doctor", "nurse", "paramedical", "lab_technician", "records_officer"],"verification_status": ["self_uploaded", "hospital_verified", "disputed"]
          }
        }
} as const
