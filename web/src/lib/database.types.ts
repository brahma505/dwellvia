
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
        },"ledger": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "approve_opening_balances":
{ Args: { "p_actor": string,"p_as_of": string,"p_balances": Json,"p_hoa": string,"p_import": string }; Returns: number
                           },
"assert_actor":
{ Args: { "p_actor": string,"p_hoa": string }; Returns: undefined
                           },
"assert_unit":
{ Args: { "p_hoa": string,"p_unit": string }; Returns: undefined
                           },
"can_transition":
{ Args: { "p_from": Database["public"]['Enums']["payment_status"],"p_to": Database["public"]['Enums']["payment_status"] }; Returns: boolean
                           },
"confirm_check_deposits":
{ Args: { "p_actor": string,"p_hoa": string,"p_payment_ids": (string)[] }; Returns: number
                           },
"current_owner":
{ Args: { "p_unit": string }; Returns: string
                           },
"post_entry":
{ Args: { "p_actor": string,"p_amount_cents": number,"p_cycle_key": string,"p_effective_date": string,"p_hoa": string,"p_kind": Database["public"]['Enums']["entry_kind"],"p_memo": string,"p_unit": string }; Returns: string
                           },
"record_check":
{ Args: { "p_actor": string,"p_amount_cents": number,"p_check_number": string,"p_hoa": string,"p_received_on": string,"p_unit": string }; Returns: string
                           },
"record_payment_event":
{ Args: { "p_amount_cents": number,"p_failure_reason": string,"p_hoa": string,"p_method": Database["public"]['Enums']["payment_method"],"p_payment_intent_id": string,"p_status": Database["public"]['Enums']["payment_status"],"p_unit": string }; Returns: {
              "applied": boolean,"payment_id": string,"previous_status": Database["public"]['Enums']["payment_status"]
            }[]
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
            "audit_log": {
                  Row: {
                    "action": string,"actor_user_id": string | null,"at": string,"details": NonNullable<Json>,"entity": string,"entity_id": string | null,"hoa_id": string | null,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_user_id"?: string | null,"at"?: string,"details"?: NonNullable<Json>,"entity": string,"entity_id"?: string | null,"hoa_id"?: string | null,"id"?: never
                  }
                  Update: {
                    "action"?: string,"actor_user_id"?: string | null,"at"?: string,"details"?: NonNullable<Json>,"entity"?: string,"entity_id"?: string | null,"hoa_id"?: string | null,"id"?: never
                  }
                  Relationships: [
                    
                  ]
                },"balance_link_tokens": {
                  Row: {
                    "created_at": string,"expires_at": string,"hoa_id": string,"id": string,"last_used_at": string | null,"revoked_at": string | null,"token_hash": string,"unit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at": string,"hoa_id": string,"id"?: string,"last_used_at"?: string | null,"revoked_at"?: string | null,"token_hash": string,"unit_id": string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string,"hoa_id"?: string,"id"?: string,"last_used_at"?: string | null,"revoked_at"?: string | null,"token_hash"?: string,"unit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "balance_link_tokens_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "balance_link_tokens_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "unit_balances"
      referencedColumns: ["unit_id"]
    },{
      foreignKeyName: "balance_link_tokens_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"dues_schedules": {
                  Row: {
                    "active": boolean,"amount_cents": number,"created_at": string,"first_due_date": string,"frequency": Database["public"]['Enums']["dues_frequency"],"hoa_id": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"amount_cents": number,"created_at"?: string,"first_due_date": string,"frequency": Database["public"]['Enums']["dues_frequency"],"hoa_id": string,"id"?: string
                  }
                  Update: {
                    "active"?: boolean,"amount_cents"?: number,"created_at"?: string,"first_due_date"?: string,"frequency"?: Database["public"]['Enums']["dues_frequency"],"hoa_id"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dues_schedules_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    }
                  ]
                },"exceptions": {
                  Row: {
                    "hoa_id": string,"id": string,"kind": Database["public"]['Enums']["exception_kind"],"opened_at": string,"ref_id": string,"resolved_at": string | null,"resolved_by": string | null,"status": Database["public"]['Enums']["exception_status"],"summary": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hoa_id": string,"id"?: string,"kind": Database["public"]['Enums']["exception_kind"],"opened_at"?: string,"ref_id": string,"resolved_at"?: string | null,"resolved_by"?: string | null,"status"?: Database["public"]['Enums']["exception_status"],"summary": string
                  }
                  Update: {
                    "hoa_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["exception_kind"],"opened_at"?: string,"ref_id"?: string,"resolved_at"?: string | null,"resolved_by"?: string | null,"status"?: Database["public"]['Enums']["exception_status"],"summary"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exceptions_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    }
                  ]
                },"hoas": {
                  Row: {
                    "charges_enabled": boolean,"created_at": string,"id": string,"name": string,"sends_paused": boolean,"state": string,"stripe_account_id": string | null,"timezone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "charges_enabled"?: boolean,"created_at"?: string,"id"?: string,"name": string,"sends_paused"?: boolean,"state": string,"stripe_account_id"?: string | null,"timezone"?: string
                  }
                  Update: {
                    "charges_enabled"?: boolean,"created_at"?: string,"id"?: string,"name"?: string,"sends_paused"?: boolean,"state"?: string,"stripe_account_id"?: string | null,"timezone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"cancelled_at": string | null,"created_at": string,"email": string,"handover_from_membership_id": string | null,"hoa_id": string,"id": string,"invited_by": string,"outgoing_after": Database["public"]['Enums']["after_handover"] | null,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"cancelled_at"?: string | null,"created_at"?: string,"email": string,"handover_from_membership_id"?: string | null,"hoa_id": string,"id"?: string,"invited_by": string,"outgoing_after"?: Database["public"]['Enums']["after_handover"] | null,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"cancelled_at"?: string | null,"created_at"?: string,"email"?: string,"handover_from_membership_id"?: string | null,"hoa_id"?: string,"id"?: string,"invited_by"?: string,"outgoing_after"?: Database["public"]['Enums']["after_handover"] | null,"role"?: Database["public"]['Enums']["member_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_handover_from_membership_id_fkey"
      columns: ["handover_from_membership_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    }
                  ]
                },"late_fee_policies": {
                  Row: {
                    "adopted_on": string,"approved_at": string,"approved_by_user_id": string,"effective_from": string,"fee_bps": number | null,"fee_cents": number | null,"fee_type": Database["public"]['Enums']["fee_type"],"grace_days": number,"hoa_id": string,"id": string,"max_fee_cents": number | null,"notice_wording": string,"only_after_notice_delivered": boolean,"source_document_name": string,"superseded_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "adopted_on": string,"approved_at"?: string,"approved_by_user_id": string,"effective_from"?: string,"fee_bps"?: number | null,"fee_cents"?: number | null,"fee_type": Database["public"]['Enums']["fee_type"],"grace_days": number,"hoa_id": string,"id"?: string,"max_fee_cents"?: number | null,"notice_wording": string,"only_after_notice_delivered"?: boolean,"source_document_name": string,"superseded_at"?: string | null
                  }
                  Update: {
                    "adopted_on"?: string,"approved_at"?: string,"approved_by_user_id"?: string,"effective_from"?: string,"fee_bps"?: number | null,"fee_cents"?: number | null,"fee_type"?: Database["public"]['Enums']["fee_type"],"grace_days"?: number,"hoa_id"?: string,"id"?: string,"max_fee_cents"?: number | null,"notice_wording"?: string,"only_after_notice_delivered"?: boolean,"source_document_name"?: string,"superseded_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "late_fee_policies_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    }
                  ]
                },"ledger_entries": {
                  Row: {
                    "amount_cents": number,"created_at": string,"created_by": string | null,"cycle_key": string | null,"effective_date": string,"hoa_id": string,"id": string,"kind": Database["public"]['Enums']["entry_kind"],"memo": string,"owner_id": string | null,"payment_id": string | null,"refund_id": string | null,"reverses_entry_id": string | null,"unit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"created_by"?: string | null,"cycle_key"?: string | null,"effective_date": string,"hoa_id": string,"id"?: string,"kind": Database["public"]['Enums']["entry_kind"],"memo"?: string,"owner_id"?: string | null,"payment_id"?: string | null,"refund_id"?: string | null,"reverses_entry_id"?: string | null,"unit_id": string
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"created_by"?: string | null,"cycle_key"?: string | null,"effective_date"?: string,"hoa_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["entry_kind"],"memo"?: string,"owner_id"?: string | null,"payment_id"?: string | null,"refund_id"?: string | null,"reverses_entry_id"?: string | null,"unit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ledger_entries_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ledger_entries_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "owners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ledger_entries_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ledger_entries_refund_id_fkey"
      columns: ["refund_id"]
isOneToOne: false
      referencedRelation: "refunds"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ledger_entries_reverses_entry_id_fkey"
      columns: ["reverses_entry_id"]
isOneToOne: true
      referencedRelation: "ledger_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ledger_entries_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "unit_balances"
      referencedColumns: ["unit_id"]
    },{
      foreignKeyName: "ledger_entries_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "created_at": string,"hoa_id": string,"id": string,"invited_by": string | null,"revoked_at": string | null,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"hoa_id": string,"id"?: string,"invited_by"?: string | null,"revoked_at"?: string | null,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"hoa_id"?: string,"id"?: string,"invited_by"?: string | null,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    }
                  ]
                },"notices": {
                  Row: {
                    "created_at": string,"cycle_key": string,"hoa_id": string,"id": string,"kind": Database["public"]['Enums']["notice_kind"],"owner_id": string | null,"provider_message_id": string | null,"sent_at": string | null,"status": Database["public"]['Enums']["notice_status"],"step": number,"subject": string,"to_email": string,"unit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"cycle_key": string,"hoa_id": string,"id"?: string,"kind": Database["public"]['Enums']["notice_kind"],"owner_id"?: string | null,"provider_message_id"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["notice_status"],"step"?: number,"subject": string,"to_email": string,"unit_id": string
                  }
                  Update: {
                    "created_at"?: string,"cycle_key"?: string,"hoa_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["notice_kind"],"owner_id"?: string | null,"provider_message_id"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["notice_status"],"step"?: number,"subject"?: string,"to_email"?: string,"unit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notices_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notices_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "owners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notices_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "unit_balances"
      referencedColumns: ["unit_id"]
    },{
      foreignKeyName: "notices_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"opening_balance_approvals": {
                  Row: {
                    "approved_at": string,"approved_by_user_id": string,"hoa_id": string,"id": string,"roster_import_id": string,"source_file_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string,"approved_by_user_id": string,"hoa_id": string,"id"?: string,"roster_import_id": string,"source_file_hash": string
                  }
                  Update: {
                    "approved_at"?: string,"approved_by_user_id"?: string,"hoa_id"?: string,"id"?: string,"roster_import_id"?: string,"source_file_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "opening_balance_approvals_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: true
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opening_balance_approvals_roster_import_id_fkey"
      columns: ["roster_import_id"]
isOneToOne: false
      referencedRelation: "roster_imports"
      referencedColumns: ["id"]
    }
                  ]
                },"operators": {
                  Row: {
                    "user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "user_id": string
                  }
                  Update: {
                    "user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"owners": {
                  Row: {
                    "created_at": string,"email": string,"hoa_id": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"hoa_id": string,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"hoa_id"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "owners_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_cents": number,"check_number": string | null,"created_at": string,"deposit_confirmed_at": string | null,"failure_reason": string | null,"hoa_id": string,"id": string,"match_status": Database["public"]['Enums']["match_status"],"method": Database["public"]['Enums']["payment_method"],"owner_id": string | null,"settled_at": string | null,"status": Database["public"]['Enums']["payment_status"],"stripe_payment_intent_id": string | null,"unit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"check_number"?: string | null,"created_at"?: string,"deposit_confirmed_at"?: string | null,"failure_reason"?: string | null,"hoa_id": string,"id"?: string,"match_status"?: Database["public"]['Enums']["match_status"],"method": Database["public"]['Enums']["payment_method"],"owner_id"?: string | null,"settled_at"?: string | null,"status": Database["public"]['Enums']["payment_status"],"stripe_payment_intent_id"?: string | null,"unit_id"?: string | null
                  }
                  Update: {
                    "amount_cents"?: number,"check_number"?: string | null,"created_at"?: string,"deposit_confirmed_at"?: string | null,"failure_reason"?: string | null,"hoa_id"?: string,"id"?: string,"match_status"?: Database["public"]['Enums']["match_status"],"method"?: Database["public"]['Enums']["payment_method"],"owner_id"?: string | null,"settled_at"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"stripe_payment_intent_id"?: string | null,"unit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "owners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "unit_balances"
      referencedColumns: ["unit_id"]
    },{
      foreignKeyName: "payments_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"refunds": {
                  Row: {
                    "amount_cents": number,"created_at": string,"hoa_id": string,"id": string,"payment_id": string,"stripe_refund_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"hoa_id": string,"id"?: string,"payment_id": string,"stripe_refund_id"?: string | null
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"hoa_id"?: string,"id"?: string,"payment_id"?: string,"stripe_refund_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "refunds_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refunds_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"roster_imports": {
                  Row: {
                    "committed_at": string | null,"created_at": string,"file_hash": string,"file_name": string,"hoa_id": string,"id": string,"rows": NonNullable<Json>,"uploaded_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "committed_at"?: string | null,"created_at"?: string,"file_hash": string,"file_name": string,"hoa_id": string,"id"?: string,"rows": NonNullable<Json>,"uploaded_by": string
                  }
                  Update: {
                    "committed_at"?: string | null,"created_at"?: string,"file_hash"?: string,"file_name"?: string,"hoa_id"?: string,"id"?: string,"rows"?: NonNullable<Json>,"uploaded_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "roster_imports_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    }
                  ]
                },"stripe_events": {
                  Row: {
                    "account_id": string | null,"error": string | null,"id": string,"payload": NonNullable<Json>,"processed_at": string | null,"received_at": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id"?: string | null,"error"?: string | null,"id": string,"payload": NonNullable<Json>,"processed_at"?: string | null,"received_at"?: string,"type": string
                  }
                  Update: {
                    "account_id"?: string | null,"error"?: string | null,"id"?: string,"payload"?: NonNullable<Json>,"processed_at"?: string | null,"received_at"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"time_logs": {
                  Row: {
                    "activity": string,"hoa_id": string,"id": string,"logged_at": string,"minutes": number,"operator_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activity": string,"hoa_id": string,"id"?: string,"logged_at"?: string,"minutes": number,"operator_id": string
                  }
                  Update: {
                    "activity"?: string,"hoa_id"?: string,"id"?: string,"logged_at"?: string,"minutes"?: number,"operator_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "time_logs_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    }
                  ]
                },"unit_ownerships": {
                  Row: {
                    "end_date": string | null,"hoa_id": string,"id": string,"owner_id": string,"start_date": string,"unit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "end_date"?: string | null,"hoa_id": string,"id"?: string,"owner_id": string,"start_date"?: string,"unit_id": string
                  }
                  Update: {
                    "end_date"?: string | null,"hoa_id"?: string,"id"?: string,"owner_id"?: string,"start_date"?: string,"unit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "unit_ownerships_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "unit_ownerships_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "owners"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "unit_ownerships_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "unit_balances"
      referencedColumns: ["unit_id"]
    },{
      foreignKeyName: "unit_ownerships_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"units": {
                  Row: {
                    "address": string,"hoa_id": string,"id": string,"label": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string,"hoa_id": string,"id"?: string,"label": string
                  }
                  Update: {
                    "address"?: string,"hoa_id"?: string,"id"?: string,"label"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "units_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "unit_balances": {
                  Row: {
                    "balance_cents": number | null,"hoa_id": string,"label": string,"pending_cents": number | null,"unit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                           "balance_cents"?: never,"hoa_id"?: string | null,"label"?: string | null,"pending_cents"?: never,"unit_id"?: string | null
                         }
                        Update: {
                           "balance_cents"?: never,"hoa_id"?: string | null,"label"?: string | null,"pending_cents"?: never,"unit_id"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "units_hoa_id_fkey"
      columns: ["hoa_id"]
isOneToOne: false
      referencedRelation: "hoas"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_invitation": string,"p_user": string }; Returns: string
                           },
"has_hoa_role":
{ Args: { "p_hoa": string,"p_roles": (Database["public"]['Enums']["member_role"])[] }; Returns: boolean
                           },
"is_operator":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           }
          }
          Enums: {
            "after_handover": "stay_board_viewer"|"leave","dues_frequency": "monthly"|"quarterly"|"annual","entry_kind": "charge"|"late_fee"|"payment"|"payment_reversal"|"credit"|"adjustment","exception_kind": "unmatched_payment"|"bounce"|"payment_failed"|"dispute"|"balance_mismatch"|"unconfirmed_check","exception_status": "open"|"resolved","fee_type": "flat"|"percent","match_status": "matched"|"unmatched","member_role": "treasurer"|"board_viewer","notice_kind": "dues"|"reminder"|"late_fee"|"payment_failed"|"receipt"|"balance_link","notice_status": "queued"|"sent"|"bounced"|"failed","payment_method": "card"|"ach"|"check","payment_status": "processing"|"succeeded"|"failed"|"disputed"|"dispute_won"|"refunded"|"partially_refunded"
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
        },"ledger": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "after_handover": ["stay_board_viewer", "leave"],"dues_frequency": ["monthly", "quarterly", "annual"],"entry_kind": ["charge", "late_fee", "payment", "payment_reversal", "credit", "adjustment"],"exception_kind": ["unmatched_payment", "bounce", "payment_failed", "dispute", "balance_mismatch", "unconfirmed_check"],"exception_status": ["open", "resolved"],"fee_type": ["flat", "percent"],"match_status": ["matched", "unmatched"],"member_role": ["treasurer", "board_viewer"],"notice_kind": ["dues", "reminder", "late_fee", "payment_failed", "receipt", "balance_link"],"notice_status": ["queued", "sent", "bounced", "failed"],"payment_method": ["card", "ach", "check"],"payment_status": ["processing", "succeeded", "failed", "disputed", "dispute_won", "refunded", "partially_refunded"]
          }
        }
} as const
