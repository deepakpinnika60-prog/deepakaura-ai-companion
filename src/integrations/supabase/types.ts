export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      app_user_connections: {
        Row: {
          connection_key_ciphertext: string
          connector_id: string
          created_at: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connection_key_ciphertext: string
          connector_id: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          connection_key_ciphertext?: string
          connector_id?: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      aura_answer_quality: {
        Row: {
          created_at: string
          duration_ms: number
          first_token_ms: number | null
          id: string
          message_key: string
          model: string | null
          outcome: string
          provider: string | null
          rating: string | null
          tier: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_ms?: number
          first_token_ms?: number | null
          id?: string
          message_key: string
          model?: string | null
          outcome?: string
          provider?: string | null
          rating?: string | null
          tier?: string
          user_id: string
        }
        Update: {
          created_at?: string
          duration_ms?: number
          first_token_ms?: number | null
          id?: string
          message_key?: string
          model?: string | null
          outcome?: string
          provider?: string | null
          rating?: string | null
          tier?: string
          user_id?: string
        }
        Relationships: []
      }
      aura_app_builds: {
        Row: {
          app_chars: number
          created_at: string
          duration_ms: number
          error: string | null
          id: string
          issues: number
          kind: string
          outcome: string
          prompt_chars: number
          repaired: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_chars?: number
          created_at?: string
          duration_ms?: number
          error?: string | null
          id?: string
          issues?: number
          kind: string
          outcome: string
          prompt_chars?: number
          repaired?: boolean
          user_id: string
        }
        Update: {
          app_chars?: number
          created_at?: string
          duration_ms?: number
          error?: string | null
          id?: string
          issues?: number
          kind?: string
          outcome?: string
          prompt_chars?: number
          repaired?: boolean
          user_id?: string
        }
        Relationships: []
      }
      aura_app_data: {
        Row: {
          app_id: string
          key: string
          updated_at: string
          user_id: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          app_id: string
          key: string
          updated_at?: string
          user_id: string
          value: NonNullable<Json>
        }
        Update: {
          app_id?: string
          key?: string
          updated_at?: string
          user_id?: string
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "aura_app_data_app_id_fkey"
            columns: ["app_id"]
            isOneToOne: false
            referencedRelation: "aura_canvases"
            referencedColumns: ["id"]
          },
        ]
      }
      aura_bug_issues: {
        Row: {
          ai_diagnosis: Json | null
          category: string
          diagnosed_at: string | null
          fingerprint: string
          first_seen: string
          id: string
          last_alerted_at: string | null
          last_route: string | null
          last_seen: string
          occurrences: number
          resolved_at: string | null
          sample_message: string | null
          sample_stack: string | null
          sample_users: string[]
          severity: string
          source: string | null
          status: string
          title: string
          user_count: number
        }
        ComputedFields: never
        Insert: {
          ai_diagnosis?: Json | null
          category?: string
          diagnosed_at?: string | null
          fingerprint: string
          first_seen?: string
          id?: string
          last_alerted_at?: string | null
          last_route?: string | null
          last_seen?: string
          occurrences?: number
          resolved_at?: string | null
          sample_message?: string | null
          sample_stack?: string | null
          sample_users?: string[]
          severity?: string
          source?: string | null
          status?: string
          title: string
          user_count?: number
        }
        Update: {
          ai_diagnosis?: Json | null
          category?: string
          diagnosed_at?: string | null
          fingerprint?: string
          first_seen?: string
          id?: string
          last_alerted_at?: string | null
          last_route?: string | null
          last_seen?: string
          occurrences?: number
          resolved_at?: string | null
          sample_message?: string | null
          sample_stack?: string | null
          sample_users?: string[]
          severity?: string
          source?: string | null
          status?: string
          title?: string
          user_count?: number
        }
        Relationships: []
      }
      aura_canvas_versions: {
        Row: {
          canvas_id: string
          content: string
          created_at: string
          id: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          canvas_id: string
          content: string
          created_at?: string
          id?: string
          title: string
          user_id: string
        }
        Update: {
          canvas_id?: string
          content?: string
          created_at?: string
          id?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aura_canvas_versions_canvas_id_fkey"
            columns: ["canvas_id"]
            isOneToOne: false
            referencedRelation: "aura_canvases"
            referencedColumns: ["id"]
          },
        ]
      }
      aura_canvases: {
        Row: {
          content: string
          id: string
          project_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          id?: string
          project_id?: string | null
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          id?: string
          project_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aura_canvases_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "aura_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      aura_error_logs: {
        Row: {
          created_at: string
          fingerprint: string | null
          id: string
          message: string
          resolved: boolean
          route: string | null
          source: string
          stack: string | null
          user_email: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fingerprint?: string | null
          id?: string
          message: string
          resolved?: boolean
          route?: string | null
          source?: string
          stack?: string | null
          user_email?: string | null
        }
        Update: {
          created_at?: string
          fingerprint?: string | null
          id?: string
          message?: string
          resolved?: boolean
          route?: string | null
          source?: string
          stack?: string | null
          user_email?: string | null
        }
        Relationships: []
      }
      aura_google_accounts: {
        Row: {
          email: string
          refresh_token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          email: string
          refresh_token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          email?: string
          refresh_token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      aura_health_checks: {
        Row: {
          check_id: string
          created_at: string
          detail: string | null
          id: string
          label: string
          latency_ms: number | null
          ok: boolean
          run_id: string
        }
        ComputedFields: never
        Insert: {
          check_id: string
          created_at?: string
          detail?: string | null
          id?: string
          label: string
          latency_ms?: number | null
          ok: boolean
          run_id: string
        }
        Update: {
          check_id?: string
          created_at?: string
          detail?: string | null
          id?: string
          label?: string
          latency_ms?: number | null
          ok?: boolean
          run_id?: string
        }
        Relationships: []
      }
      aura_learning_consents: {
        Row: {
          granted_at: string
          id: string
          policy_version: string
          purpose: string
          revoked_at: string | null
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          id?: string
          policy_version: string
          purpose?: string
          revoked_at?: string | null
          source?: string
          user_id: string
        }
        Update: {
          granted_at?: string
          id?: string
          policy_version?: string
          purpose?: string
          revoked_at?: string | null
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      aura_learning_examples: {
        Row: {
          answer: string
          brain: NonNullable<Json>
          consent_id: string | null
          created_at: string
          dataset_version: string | null
          id: string
          message_key: string
          model: string | null
          prompt: string
          provider: string | null
          rating: string
          status: string
          turn_issued_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          brain?: NonNullable<Json>
          consent_id?: string | null
          created_at?: string
          dataset_version?: string | null
          id?: string
          message_key: string
          model?: string | null
          prompt: string
          provider?: string | null
          rating: string
          status?: string
          turn_issued_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          answer?: string
          brain?: NonNullable<Json>
          consent_id?: string | null
          created_at?: string
          dataset_version?: string | null
          id?: string
          message_key?: string
          model?: string | null
          prompt?: string
          provider?: string | null
          rating?: string
          status?: string
          turn_issued_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aura_learning_examples_consent_id_fkey"
            columns: ["consent_id"]
            isOneToOne: false
            referencedRelation: "aura_learning_consents"
            referencedColumns: ["id"]
          },
        ]
      }
      aura_live_sessions: {
        Row: {
          expires_at: string
          id: string
          revision: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          id: string
          revision?: number
          user_id: string
        }
        Update: {
          expires_at?: string
          id?: string
          revision?: number
          user_id?: string
        }
        Relationships: []
      }
      aura_meetings: {
        Row: {
          data: NonNullable<Json>
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          data?: NonNullable<Json>
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      aura_otp_challenges: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          created_at: string
          email_hash: string
          expires_at: string
          id: string
          kind: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          email_hash: string
          expires_at: string
          id: string
          kind: string
          verified_at?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          email_hash?: string
          expires_at?: string
          id?: string
          kind?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      aura_payment_requests: {
        Row: {
          amount: number
          created_at: string
          email: string | null
          id: string
          plan: string
          reviewed_at: string | null
          status: string
          user_id: string
          utr_number: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          email?: string | null
          id?: string
          plan: string
          reviewed_at?: string | null
          status?: string
          user_id: string
          utr_number: string
        }
        Update: {
          amount?: number
          created_at?: string
          email?: string | null
          id?: string
          plan?: string
          reviewed_at?: string | null
          status?: string
          user_id?: string
          utr_number?: string
        }
        Relationships: []
      }
      aura_project_items: {
        Row: {
          content: string
          conversation_id: string | null
          created_at: string
          id: string
          kind: string
          name: string
          project_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          conversation_id?: string | null
          created_at?: string
          id?: string
          kind: string
          name: string
          project_id: string
          user_id: string
        }
        Update: {
          content?: string
          conversation_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          name?: string
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aura_project_items_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aura_project_items_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "aura_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      aura_projects: {
        Row: {
          created_at: string
          id: string
          instructions: string
          memory: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          instructions?: string
          memory?: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          instructions?: string
          memory?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      aura_provider_events: {
        Row: {
          continuations: number
          created_at: string
          first_ms: number | null
          id: string
          model: string
          outcome: string
          provider: string
          status: number | null
          task: string
          tier: string
          total_ms: number | null
        }
        ComputedFields: never
        Insert: {
          continuations?: number
          created_at?: string
          first_ms?: number | null
          id?: string
          model: string
          outcome: string
          provider: string
          status?: number | null
          task: string
          tier: string
          total_ms?: number | null
        }
        Update: {
          continuations?: number
          created_at?: string
          first_ms?: number | null
          id?: string
          model?: string
          outcome?: string
          provider?: string
          status?: number | null
          task?: string
          tier?: string
          total_ms?: number | null
        }
        Relationships: []
      }
      aura_research_tasks: {
        Row: {
          checkpoint: Json | null
          created_at: string
          deep: boolean
          id: string
          lease_token: string | null
          lease_until: string | null
          query: string
          query_hash: string
          revision: number
          skill_version: string
          status: string
          tier: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          checkpoint?: Json | null
          created_at?: string
          deep?: boolean
          id?: string
          lease_token?: string | null
          lease_until?: string | null
          query: string
          query_hash: string
          revision?: number
          skill_version?: string
          status?: string
          tier: string
          updated_at?: string
          user_id: string
        }
        Update: {
          checkpoint?: Json | null
          created_at?: string
          deep?: boolean
          id?: string
          lease_token?: string | null
          lease_until?: string | null
          query?: string
          query_hash?: string
          revision?: number
          skill_version?: string
          status?: string
          tier?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      aura_scheduled_tasks: {
        Row: {
          body: string
          created_at: string
          error: string | null
          id: string
          kind: string
          run_at: string
          sent_at: string | null
          status: string
          subject: string
          to_email: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          run_at: string
          sent_at?: string | null
          status?: string
          subject?: string
          to_email: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          run_at?: string
          sent_at?: string | null
          status?: string
          subject?: string
          to_email?: string
          user_id?: string
        }
        Relationships: []
      }
      aura_settings: {
        Row: {
          data: NonNullable<Json>
          id: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          id?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          data?: NonNullable<Json>
          id?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      aura_subscriptions: {
        Row: {
          created_at: string
          current_period_end: string
          id: string
          plan: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_period_end: string
          id?: string
          plan: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          current_period_end?: string
          id?: string
          plan?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      aura_task_events: {
        Row: {
          created_at: string
          event: NonNullable<Json>
          id: number
          revision: number
          task_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event: NonNullable<Json>
          id?: never
          revision: number
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          event?: NonNullable<Json>
          id?: never
          revision?: number
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aura_task_events_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "aura_research_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      knowledge_chunks: {
        Row: {
          chunk_index: number
          content: string
          created_at: string
          embedding: string | null
          embedding_version: string | null
          file_id: string | null
          id: string
          source_name: string
          tsv: unknown
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chunk_index?: number
          content: string
          created_at?: string
          embedding?: string | null
          embedding_version?: string | null
          file_id?: string | null
          id?: string
          source_name: string
          tsv?: never
          user_id: string
        }
        Update: {
          chunk_index?: number
          content?: string
          created_at?: string
          embedding?: string | null
          embedding_version?: string | null
          file_id?: string | null
          id?: string
          source_name?: string
          tsv?: never
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_chunks_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "user_files"
            referencedColumns: ["id"]
          },
        ]
      }
      max_push_tokens: {
        Row: {
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          platform?: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      max_sent_mail: {
        Row: {
          created_at: string
          id: string
          subject: string
          task_id: string
          to_addr: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          subject?: string
          task_id: string
          to_addr: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          subject?: string
          task_id?: string
          to_addr?: string
          user_id?: string
        }
        Relationships: []
      }
      max_tasks: {
        Row: {
          artifacts: NonNullable<Json>
          created_at: string
          error: string | null
          goal: string
          id: string
          inputs: NonNullable<Json>
          lease_until: string | null
          log: NonNullable<Json>
          next_run_at: string | null
          notes: NonNullable<Json>
          parent_id: string | null
          plan: NonNullable<Json>
          repeat: string | null
          result: string | null
          share_id: string | null
          status: string
          steps_done: number
          suggestions: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          artifacts?: NonNullable<Json>
          created_at?: string
          error?: string | null
          goal: string
          id?: string
          inputs?: NonNullable<Json>
          lease_until?: string | null
          log?: NonNullable<Json>
          next_run_at?: string | null
          notes?: NonNullable<Json>
          parent_id?: string | null
          plan?: NonNullable<Json>
          repeat?: string | null
          result?: string | null
          share_id?: string | null
          status?: string
          steps_done?: number
          suggestions?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          artifacts?: NonNullable<Json>
          created_at?: string
          error?: string | null
          goal?: string
          id?: string
          inputs?: NonNullable<Json>
          lease_until?: string | null
          log?: NonNullable<Json>
          next_run_at?: string | null
          notes?: NonNullable<Json>
          parent_id?: string | null
          plan?: NonNullable<Json>
          repeat?: string | null
          result?: string | null
          share_id?: string | null
          status?: string
          steps_done?: number
          suggestions?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      max_telegram_links: {
        Row: {
          chat_id: string
          linked_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          linked_at?: string
          user_id: string
        }
        Update: {
          chat_id?: string
          linked_at?: string
          user_id?: string
        }
        Relationships: []
      }
      mcp_connections: {
        Row: {
          auth_meta: NonNullable<Json>
          created_at: string
          id: string
          name: string
          oauth_state: string | null
          secret_ciphertext: string | null
          status: string
          tools: NonNullable<Json>
          updated_at: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth_meta?: NonNullable<Json>
          created_at?: string
          id?: string
          name: string
          oauth_state?: string | null
          secret_ciphertext?: string | null
          status?: string
          tools?: NonNullable<Json>
          updated_at?: string
          url: string
          user_id: string
        }
        Update: {
          auth_meta?: NonNullable<Json>
          created_at?: string
          id?: string
          name?: string
          oauth_state?: string | null
          secret_ciphertext?: string | null
          status?: string
          tools?: NonNullable<Json>
          updated_at?: string
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      memories: {
        Row: {
          content: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          image_url: string | null
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          image_url?: string | null
          role: string
          user_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          image_url?: string | null
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      operator_routines: {
        Row: {
          active: boolean
          created_at: string
          days: number[]
          goal: string
          hour: number
          id: string
          last_error: string | null
          last_result: string | null
          last_run: string | null
          next_run: string
          seen: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          days?: number[]
          goal: string
          hour?: number
          id?: string
          last_error?: string | null
          last_result?: string | null
          last_run?: string | null
          next_run: string
          seen?: boolean
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          days?: number[]
          goal?: string
          hour?: number
          id?: string
          last_error?: string | null
          last_result?: string | null
          last_run?: string | null
          next_run?: string
          seen?: boolean
          user_id?: string
        }
        Relationships: []
      }
      operator_watches: {
        Row: {
          active: boolean
          alert: string | null
          alert_at: string | null
          condition: string
          created_at: string
          id: string
          last_checked: string | null
          last_number: number | null
          last_value: string | null
          seen: boolean
          target: number | null
          url: string
          user_id: string
          what: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          alert?: string | null
          alert_at?: string | null
          condition?: string
          created_at?: string
          id?: string
          last_checked?: string | null
          last_number?: number | null
          last_value?: string | null
          seen?: boolean
          target?: number | null
          url: string
          user_id?: string
          what: string
        }
        Update: {
          active?: boolean
          alert?: string | null
          alert_at?: string | null
          condition?: string
          created_at?: string
          id?: string
          last_checked?: string | null
          last_number?: number | null
          last_value?: string | null
          seen?: boolean
          target?: number | null
          url?: string
          user_id?: string
          what?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          persona: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          persona?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          persona?: string
          updated_at?: string
        }
        Relationships: []
      }
      published_sites: {
        Row: {
          created_at: string
          html: string
          id: string
          title: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          html: string
          id: string
          title?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          html?: string
          id?: string
          title?: string | null
          user_id?: string
        }
        Relationships: []
      }
      sky_tasks: {
        Row: {
          checked: string
          ended_at: string | null
          goal: string
          id: string
          started_at: string
          status: string
          steps: NonNullable<Json>
          summary: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          checked?: string
          ended_at?: string | null
          goal: string
          id?: string
          started_at?: string
          status: string
          steps?: NonNullable<Json>
          summary?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          checked?: string
          ended_at?: string | null
          goal?: string
          id?: string
          started_at?: string
          status?: string
          steps?: NonNullable<Json>
          summary?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      studio_app_records: {
        Row: {
          collection: string
          created_at: string
          data: NonNullable<Json>
          id: string
          site_id: string
        }
        ComputedFields: never
        Insert: {
          collection: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          site_id: string
        }
        Update: {
          collection?: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          site_id?: string
        }
        Relationships: []
      }
      studio_app_roles: {
        Row: {
          app_user_id: string
          id: string
          role: string
          site_id: string
        }
        ComputedFields: never
        Insert: {
          app_user_id: string
          id?: string
          role: string
          site_id: string
        }
        Update: {
          app_user_id?: string
          id?: string
          role?: string
          site_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "studio_app_roles_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: false
            referencedRelation: "studio_app_users"
            referencedColumns: ["id"]
          },
        ]
      }
      studio_app_users: {
        Row: {
          created_at: string
          email: string
          id: string
          name: string
          password_hash: string
          salt: string
          site_id: string
          token_hash: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          name?: string
          password_hash: string
          salt: string
          site_id: string
          token_hash?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          name?: string
          password_hash?: string
          salt?: string
          site_id?: string
          token_hash?: string | null
        }
        Relationships: []
      }
      studio_site_settings: {
        Row: {
          custom_domain: string | null
          razorpay_key_id: string | null
          razorpay_key_secret: string | null
          site_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          custom_domain?: string | null
          razorpay_key_id?: string | null
          razorpay_key_secret?: string | null
          site_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          custom_domain?: string | null
          razorpay_key_id?: string | null
          razorpay_key_secret?: string | null
          site_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "studio_site_settings_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: true
            referencedRelation: "published_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      studio_site_views: {
        Row: {
          created_at: string
          device: string
          id: string
          referrer: string
          site_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device?: string
          id?: string
          referrer?: string
          site_id: string
        }
        Update: {
          created_at?: string
          device?: string
          id?: string
          referrer?: string
          site_id?: string
        }
        Relationships: []
      }
      usage_daily: {
        Row: {
          count: number
          day: string
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          day?: string
          kind: string
          user_id: string
        }
        Update: {
          count?: number
          day?: string
          kind?: string
          user_id?: string
        }
        Relationships: []
      }
      user_files: {
        Row: {
          created_at: string
          id: string
          kind: string
          mime_type: string | null
          name: string
          path: string
          size: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          mime_type?: string | null
          name: string
          path: string
          size?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          mime_type?: string | null
          name?: string
          path?: string
          size?: number | null
          user_id?: string
        }
        Relationships: []
      }
      user_plans: {
        Row: {
          expires_at: string | null
          plan: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at?: string | null
          plan?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          expires_at?: string | null
          plan?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      aura_otp_check: {
        Args: {
          p_code_hash: string
          p_email_hash: string
          p_id: string
          p_kind: string
          p_max_attempts?: number
        }
        Returns: string
      }
      aura_otp_finish: {
        Args: { p_email_hash: string; p_id: string }
        Returns: boolean
      }
      aura_otp_start: {
        Args: {
          p_code_hash: string
          p_email_hash: string
          p_id: string
          p_kind: string
          p_max_recent?: number
          p_ttl_seconds: number
          p_window_seconds?: number
        }
        Returns: boolean
      }
      checkpoint_aura_research: {
        Args: {
          p_checkpoint: Json
          p_event: Json
          p_id: string
          p_revision: number
          p_status: string
          p_token: string
          p_user: string
        }
        Returns: number
      }
      claim_aura_live_recovery: {
        Args: { _revision: number; _session: string }
        Returns: boolean
      }
      claim_aura_research: {
        Args: { p_id: string; p_token: string; p_user: string }
        Returns: {
          checkpoint: Json | null
          created_at: string
          deep: boolean
          id: string
          lease_token: string | null
          lease_until: string | null
          query: string
          query_hash: string
          revision: number
          skill_version: string
          status: string
          tier: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "aura_research_tasks"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      consume_usage: {
        Args: { _kind: string; _limit: number; _user: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      match_aura_knowledge: {
        Args: {
          p_count?: number
          p_embedding: string
          p_user: string
          p_version: string
        }
        Returns: {
          chunk_index: number
          content: string
          id: string
          similarity: number
          source_name: string
        }[]
      }
      match_knowledge_chunks: {
        Args: {
          match_count?: number
          query_embedding: string
          similarity_threshold?: number
        }
        Returns: {
          content: string
          id: string
          similarity: number
          source_name: string
        }[]
      }
      match_knowledge_chunks_for: {
        Args: {
          match_count?: number
          p_user: string
          query_embedding: string
          similarity_threshold?: number
        }
        Returns: {
          chunk_index: number
          content: string
          id: string
          similarity: number
          source_name: string
        }[]
      }
      record_bug_issue: {
        Args: {
          _alert_gap_minutes?: number
          _category: string
          _fingerprint: string
          _message: string
          _route: string
          _severity: string
          _source: string
          _stack: string
          _title: string
          _user: string
        }
        Returns: Json
      }
      release_usage: {
        Args: { _kind: string; _user: string }
        Returns: undefined
      }
      replace_aura_knowledge: {
        Args: { p_chunks?: Json; p_file?: string; p_name?: string }
        Returns: number
      }
      review_payment: {
        Args: { _approve: boolean; _id: string }
        Returns: undefined
      }
      search_knowledge_text: {
        Args: { match_count?: number; p_user: string; q: string }
        Returns: {
          chunk_index: number
          content: string
          id: string
          rank: number
          source_name: string
        }[]
      }
      start_aura_research: {
        Args: {
          p_deep: boolean
          p_hash: string
          p_query: string
          p_tier: string
          p_user: string
        }
        Returns: {
          checkpoint: Json | null
          created_at: string
          deep: boolean
          id: string
          lease_token: string | null
          lease_until: string | null
          query: string
          query_hash: string
          revision: number
          skill_version: string
          status: string
          tier: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "aura_research_tasks"
          isOneToOne: false
          isSetofReturn: true
        }
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
