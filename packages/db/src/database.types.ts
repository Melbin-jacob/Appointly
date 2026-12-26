export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      appointments: {
        Row: {
          business_id: string;
          cancel_reason: string | null;
          cancelled_at: string | null;
          created_at: string;
          customer_id: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          ends_at: string;
          escalated_at: string | null;
          hold_expires_at: string | null;
          id: string;
          idempotency_key: string | null;
          late_cancel: boolean;
          manage_token_hash: string | null;
          note: string | null;
          owner_note: string | null;
          price: number | null;
          reminder_sent: boolean;
          service_id: string;
          show_up_at: string | null;
          show_up_by: string | null;
          showup_prompted_at: string | null;
          source: string;
          staff_id: string;
          starts_at: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          customer_id: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          ends_at: string;
          escalated_at?: string | null;
          hold_expires_at?: string | null;
          id?: string;
          idempotency_key?: string | null;
          late_cancel?: boolean;
          manage_token_hash?: string | null;
          note?: string | null;
          owner_note?: string | null;
          price?: number | null;
          reminder_sent?: boolean;
          service_id: string;
          show_up_at?: string | null;
          show_up_by?: string | null;
          showup_prompted_at?: string | null;
          source?: string;
          staff_id: string;
          starts_at: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          business_id?: string;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          customer_id?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          ends_at?: string;
          escalated_at?: string | null;
          hold_expires_at?: string | null;
          id?: string;
          idempotency_key?: string | null;
          late_cancel?: boolean;
          manage_token_hash?: string | null;
          note?: string | null;
          owner_note?: string | null;
          price?: number | null;
          reminder_sent?: boolean;
          service_id?: string;
          show_up_at?: string | null;
          show_up_by?: string | null;
          showup_prompted_at?: string | null;
          source?: string;
          staff_id?: string;
          starts_at?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'appointments_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_customer_id_business_id_fkey';
            columns: ['customer_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id', 'business_id'];
          },
          {
            foreignKeyName: 'appointments_service_id_business_id_fkey';
            columns: ['service_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id', 'business_id'];
          },
          {
            foreignKeyName: 'appointments_staff_id_business_id_fkey';
            columns: ['staff_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'staff';
            referencedColumns: ['id', 'business_id'];
          },
        ];
      };
      blocked_clients: {
        Row: {
          blocked_at: string;
          blocked_by: string | null;
          business_id: string;
          customer_id: string;
          reason: string | null;
        };
        ComputedFields: never;
        Insert: {
          blocked_at?: string;
          blocked_by?: string | null;
          business_id: string;
          customer_id: string;
          reason?: string | null;
        };
        Update: {
          blocked_at?: string;
          blocked_by?: string | null;
          business_id?: string;
          customer_id?: string;
          reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'blocked_clients_customer_id_business_id_fkey';
            columns: ['customer_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id', 'business_id'];
          },
        ];
      };
      business_hours: {
        Row: {
          business_id: string;
          close_min: number;
          is_open: boolean;
          open_min: number;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          close_min?: number;
          is_open: boolean;
          open_min?: number;
          weekday: number;
        };
        Update: {
          business_id?: string;
          close_min?: number;
          is_open?: boolean;
          open_min?: number;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'business_hours_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      businesses: {
        Row: {
          address: string;
          avg_rating: number;
          created_at: string;
          currency: string;
          description: string | null;
          email: string | null;
          google_maps_link: string | null;
          id: string;
          is_active: boolean;
          logo_url: string | null;
          name: string;
          owner_id: string;
          phone: string | null;
          pricing_info: string | null;
          show_pricing_tab: boolean;
          slot_minutes: number;
          slug: string;
          sms_enabled: boolean;
          sms_enabled_at: string | null;
          sms_enabled_by: string | null;
          stripe_customer_id: string | null;
          subscription_status: string;
          timezone: string;
          total_reviews: number;
          trial_ends_at: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address: string;
          avg_rating?: number;
          created_at?: string;
          currency?: string;
          description?: string | null;
          email?: string | null;
          google_maps_link?: string | null;
          id?: string;
          is_active?: boolean;
          logo_url?: string | null;
          name: string;
          owner_id: string;
          phone?: string | null;
          pricing_info?: string | null;
          show_pricing_tab?: boolean;
          slot_minutes?: number;
          slug: string;
          sms_enabled?: boolean;
          sms_enabled_at?: string | null;
          sms_enabled_by?: string | null;
          stripe_customer_id?: string | null;
          subscription_status?: string;
          timezone?: string;
          total_reviews?: number;
          trial_ends_at?: string;
          updated_at?: string;
        };
        Update: {
          address?: string;
          avg_rating?: number;
          created_at?: string;
          currency?: string;
          description?: string | null;
          email?: string | null;
          google_maps_link?: string | null;
          id?: string;
          is_active?: boolean;
          logo_url?: string | null;
          name?: string;
          owner_id?: string;
          phone?: string | null;
          pricing_info?: string | null;
          show_pricing_tab?: boolean;
          slot_minutes?: number;
          slug?: string;
          sms_enabled?: boolean;
          sms_enabled_at?: string | null;
          sms_enabled_by?: string | null;
          stripe_customer_id?: string | null;
          subscription_status?: string;
          timezone?: string;
          total_reviews?: number;
          trial_ends_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      cancellation_policies: {
        Row: {
          business_id: string;
          deposit_amount: number | null;
          deposit_required: boolean;
          deposit_type: string;
          fee_amount: number | null;
          fee_type: string;
          hours_notice: number;
          policy_text: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          deposit_amount?: number | null;
          deposit_required?: boolean;
          deposit_type?: string;
          fee_amount?: number | null;
          fee_type?: string;
          hours_notice?: number;
          policy_text?: string | null;
          updated_at?: string;
        };
        Update: {
          business_id?: string;
          deposit_amount?: number | null;
          deposit_required?: boolean;
          deposit_type?: string;
          fee_amount?: number | null;
          fee_type?: string;
          hours_notice?: number;
          policy_text?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'cancellation_policies_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: true;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      client_notes: {
        Row: {
          business_id: string;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          id: string;
          note: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          id?: string;
          note: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          id?: string;
          note?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'client_notes_customer_id_business_id_fkey';
            columns: ['customer_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id', 'business_id'];
          },
        ];
      };
      client_reliability: {
        Row: {
          business_id: string;
          customer_id: string;
          last_visit: string | null;
          late_cancels: number;
          no_shows: number;
          note: string | null;
          total: number;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          customer_id: string;
          last_visit?: string | null;
          late_cancels?: number;
          no_shows?: number;
          note?: string | null;
          total?: number;
        };
        Update: {
          business_id?: string;
          customer_id?: string;
          last_visit?: string | null;
          late_cancels?: number;
          no_shows?: number;
          note?: string | null;
          total?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'client_reliability_customer_id_business_id_fkey';
            columns: ['customer_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id', 'business_id'];
          },
        ];
      };
      client_tags: {
        Row: {
          business_id: string;
          customer_id: string;
          tag: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          customer_id: string;
          tag: string;
        };
        Update: {
          business_id?: string;
          customer_id?: string;
          tag?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'client_tags_customer_id_business_id_fkey';
            columns: ['customer_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id', 'business_id'];
          },
        ];
      };
      customers: {
        Row: {
          business_id: string;
          created_at: string;
          email: string | null;
          email_consent_at: string | null;
          id: string;
          locale: string | null;
          name: string;
          phone: string | null;
          sms_consent_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          email?: string | null;
          email_consent_at?: string | null;
          id?: string;
          locale?: string | null;
          name: string;
          phone?: string | null;
          sms_consent_at?: string | null;
          updated_at?: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          email?: string | null;
          email_consent_at?: string | null;
          id?: string;
          locale?: string | null;
          name?: string;
          phone?: string | null;
          sms_consent_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'customers_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      email_verifications: {
        Row: {
          attempts: number;
          business_id: string;
          code_hash: string;
          consumed_at: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          business_id: string;
          code_hash: string;
          consumed_at?: string | null;
          created_at?: string;
          email: string;
          expires_at: string;
          id?: string;
        };
        Update: {
          attempts?: number;
          business_id?: string;
          code_hash?: string;
          consumed_at?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'email_verifications_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      notification_events: {
        Row: {
          business_id: string;
          created_at: string;
          dedupe_key: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          dedupe_key: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          dedupe_key?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notification_events_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: {
          appointment_id: string | null;
          body: string;
          business_id: string;
          created_at: string;
          id: string;
          is_read: boolean;
          kind: string;
          recipient_user_id: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          appointment_id?: string | null;
          body: string;
          business_id: string;
          created_at?: string;
          id?: string;
          is_read?: boolean;
          kind: string;
          recipient_user_id: string;
          title: string;
        };
        Update: {
          appointment_id?: string | null;
          body?: string;
          business_id?: string;
          created_at?: string;
          id?: string;
          is_read?: boolean;
          kind?: string;
          recipient_user_id?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: false;
            referencedRelation: 'appointments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      push_tickets: {
        Row: {
          created_at: string;
          expo_token: string;
          ticket_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expo_token: string;
          ticket_id: string;
        };
        Update: {
          created_at?: string;
          expo_token?: string;
          ticket_id?: string;
        };
        Relationships: [];
      };
      push_tokens: {
        Row: {
          created_at: string;
          expo_token: string;
          id: string;
          last_seen_at: string;
          platform: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expo_token: string;
          id?: string;
          last_seen_at?: string;
          platform: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          expo_token?: string;
          id?: string;
          last_seen_at?: string;
          platform?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      reviews: {
        Row: {
          appointment_id: string;
          business_id: string;
          comment: string | null;
          created_at: string;
          customer_id: string;
          id: string;
          rating: number;
        };
        ComputedFields: never;
        Insert: {
          appointment_id: string;
          business_id: string;
          comment?: string | null;
          created_at?: string;
          customer_id: string;
          id?: string;
          rating: number;
        };
        Update: {
          appointment_id?: string;
          business_id?: string;
          comment?: string | null;
          created_at?: string;
          customer_id?: string;
          id?: string;
          rating?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'reviews_appointment_id_fkey';
            columns: ['appointment_id'];
            isOneToOne: true;
            referencedRelation: 'appointments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reviews_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'reviews_customer_id_business_id_fkey';
            columns: ['customer_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id', 'business_id'];
          },
        ];
      };
      services: {
        Row: {
          buffer_mins: number;
          business_id: string;
          category: string | null;
          created_at: string;
          currency: string;
          description: string | null;
          display_order: number;
          duration_mins: number;
          icon: string | null;
          id: string;
          is_active: boolean;
          name: string;
          price: number | null;
          staff_mode: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          buffer_mins?: number;
          business_id: string;
          category?: string | null;
          created_at?: string;
          currency?: string;
          description?: string | null;
          display_order?: number;
          duration_mins?: number;
          icon?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          price?: number | null;
          staff_mode?: string;
          updated_at?: string;
        };
        Update: {
          buffer_mins?: number;
          business_id?: string;
          category?: string | null;
          created_at?: string;
          currency?: string;
          description?: string | null;
          display_order?: number;
          duration_mins?: number;
          icon?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          price?: number | null;
          staff_mode?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'services_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      sms_audit: {
        Row: {
          business_id: string;
          changed_at: string;
          changed_by: string | null;
          enabled: boolean;
          id: string;
          note: string | null;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          changed_at?: string;
          changed_by?: string | null;
          enabled: boolean;
          id?: string;
          note?: string | null;
        };
        Update: {
          business_id?: string;
          changed_at?: string;
          changed_by?: string | null;
          enabled?: boolean;
          id?: string;
          note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'sms_audit_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      special_days: {
        Row: {
          business_id: string;
          close_min: number | null;
          day: string;
          is_closed: boolean;
          note: string | null;
          open_min: number | null;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          close_min?: number | null;
          day: string;
          is_closed?: boolean;
          note?: string | null;
          open_min?: number | null;
        };
        Update: {
          business_id?: string;
          close_min?: number | null;
          day?: string;
          is_closed?: boolean;
          note?: string | null;
          open_min?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'special_days_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      staff: {
        Row: {
          bio: string | null;
          business_id: string;
          color: string | null;
          created_at: string;
          display_name: string;
          email: string | null;
          id: string;
          is_active: boolean;
          joined_at: string | null;
          permission_level: number;
          phone: string | null;
          photo_url: string | null;
          role_title: string | null;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          bio?: string | null;
          business_id: string;
          color?: string | null;
          created_at?: string;
          display_name: string;
          email?: string | null;
          id?: string;
          is_active?: boolean;
          joined_at?: string | null;
          permission_level?: number;
          phone?: string | null;
          photo_url?: string | null;
          role_title?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          bio?: string | null;
          business_id?: string;
          color?: string | null;
          created_at?: string;
          display_name?: string;
          email?: string | null;
          id?: string;
          is_active?: boolean;
          joined_at?: string | null;
          permission_level?: number;
          phone?: string | null;
          photo_url?: string | null;
          role_title?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'staff_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      staff_hours: {
        Row: {
          business_id: string;
          end_min: number;
          is_working: boolean;
          staff_id: string;
          start_min: number;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          end_min?: number;
          is_working: boolean;
          staff_id: string;
          start_min?: number;
          weekday: number;
        };
        Update: {
          business_id?: string;
          end_min?: number;
          is_working?: boolean;
          staff_id?: string;
          start_min?: number;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'staff_hours_staff_id_business_id_fkey';
            columns: ['staff_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'staff';
            referencedColumns: ['id', 'business_id'];
          },
        ];
      };
      staff_invites: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          business_id: string;
          created_at: string;
          created_by: string | null;
          email: string;
          expires_at: string;
          id: string;
          name: string;
          role_title: string | null;
          status: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          email: string;
          expires_at?: string;
          id?: string;
          name: string;
          role_title?: string | null;
          status?: string;
          token_hash: string;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          email?: string;
          expires_at?: string;
          id?: string;
          name?: string;
          role_title?: string | null;
          status?: string;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'staff_invites_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      staff_services: {
        Row: {
          business_id: string;
          service_id: string;
          staff_id: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          service_id: string;
          staff_id: string;
        };
        Update: {
          business_id?: string;
          service_id?: string;
          staff_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'staff_services_service_id_business_id_fkey';
            columns: ['service_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id', 'business_id'];
          },
          {
            foreignKeyName: 'staff_services_staff_id_business_id_fkey';
            columns: ['staff_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'staff';
            referencedColumns: ['id', 'business_id'];
          },
        ];
      };
      staff_time_off: {
        Row: {
          business_id: string;
          created_at: string;
          from_day: string;
          id: string;
          reason: string | null;
          staff_id: string;
          to_day: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          from_day: string;
          id?: string;
          reason?: string | null;
          staff_id: string;
          to_day: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          from_day?: string;
          id?: string;
          reason?: string | null;
          staff_id?: string;
          to_day?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'staff_time_off_staff_id_business_id_fkey';
            columns: ['staff_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'staff';
            referencedColumns: ['id', 'business_id'];
          },
        ];
      };
      stripe_events: {
        Row: {
          id: string;
          processed_at: string | null;
          received_at: string;
          type: string;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          processed_at?: string | null;
          received_at?: string;
          type: string;
        };
        Update: {
          id?: string;
          processed_at?: string | null;
          received_at?: string;
          type?: string;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          business_id: string;
          cancel_at_period_end: boolean;
          created_at: string;
          current_period_end: string | null;
          current_period_start: string | null;
          id: string;
          staff_seats: number;
          status: string;
          stripe_subscription_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          cancel_at_period_end?: boolean;
          created_at?: string;
          current_period_end?: string | null;
          current_period_start?: string | null;
          id?: string;
          staff_seats?: number;
          status: string;
          stripe_subscription_id?: string | null;
          updated_at?: string;
        };
        Update: {
          business_id?: string;
          cancel_at_period_end?: boolean;
          created_at?: string;
          current_period_end?: string | null;
          current_period_start?: string | null;
          id?: string;
          staff_seats?: number;
          status?: string;
          stripe_subscription_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'subscriptions_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      waitlist: {
        Row: {
          business_id: string;
          created_at: string;
          customer_id: string;
          date_from: string;
          date_to: string | null;
          id: string;
          note: string | null;
          offered_at: string | null;
          preferred_time: string | null;
          service_id: string | null;
          staff_id: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          customer_id: string;
          date_from: string;
          date_to?: string | null;
          id?: string;
          note?: string | null;
          offered_at?: string | null;
          preferred_time?: string | null;
          service_id?: string | null;
          staff_id?: string | null;
          status?: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          customer_id?: string;
          date_from?: string;
          date_to?: string | null;
          id?: string;
          note?: string | null;
          offered_at?: string | null;
          preferred_time?: string | null;
          service_id?: string | null;
          staff_id?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'waitlist_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'waitlist_customer_id_business_id_fkey';
            columns: ['customer_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id', 'business_id'];
          },
          {
            foreignKeyName: 'waitlist_service_id_business_id_fkey';
            columns: ['service_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id', 'business_id'];
          },
          {
            foreignKeyName: 'waitlist_staff_id_business_id_fkey';
            columns: ['staff_id', 'business_id'];
            isOneToOne: false;
            referencedRelation: 'staff';
            referencedColumns: ['id', 'business_id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_staff_invite: {
        Args: { p_email: string; p_profile: Json; p_token_hash: string; p_user_id: string; p_weekdays: Json };
        Returns: {
          bio: string | null;
          business_id: string;
          color: string | null;
          created_at: string;
          display_name: string;
          email: string | null;
          id: string;
          is_active: boolean;
          joined_at: string | null;
          permission_level: number;
          phone: string | null;
          photo_url: string | null;
          role_title: string | null;
          updated_at: string;
          user_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'staff';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      analytics_summary: { Args: { p_business_id: string; p_from: string; p_to: string }; Returns: Json };
      cancel_appointment: {
        Args: { p_id: string; p_late_cancel?: boolean; p_reason?: string };
        Returns: {
          business_id: string;
          cancel_reason: string | null;
          cancelled_at: string | null;
          created_at: string;
          customer_id: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          ends_at: string;
          escalated_at: string | null;
          hold_expires_at: string | null;
          id: string;
          idempotency_key: string | null;
          late_cancel: boolean;
          manage_token_hash: string | null;
          note: string | null;
          owner_note: string | null;
          price: number | null;
          reminder_sent: boolean;
          service_id: string;
          show_up_at: string | null;
          show_up_by: string | null;
          showup_prompted_at: string | null;
          source: string;
          staff_id: string;
          starts_at: string;
          status: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'appointments';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      check_email_verification: {
        Args: { p_code_hash: string; p_email: string; p_slug: string };
        Returns: Json;
      };
      claim_due_reminders: {
        Args: { p_limit?: number };
        Returns: {
          appointment_id: string;
        }[];
      };
      claim_showup_prompts: {
        Args: { p_limit?: number };
        Returns: {
          appointment_id: string;
        }[];
      };
      claim_waitlist_offers: {
        Args: { p_appointment_id: string };
        Returns: {
          day: string;
          email: string;
          locale: string;
          name: string;
          service_id: string;
          staff_id: string;
          waitlist_id: string;
        }[];
      };
      create_appointment: {
        Args: {
          p_business_id: string;
          p_customer?: Json;
          p_customer_id?: string;
          p_ends_at: string;
          p_note?: string;
          p_service_id: string;
          p_staff_id: string;
          p_starts_at: string;
          p_status: string;
        };
        Returns: {
          business_id: string;
          cancel_reason: string | null;
          cancelled_at: string | null;
          created_at: string;
          customer_id: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          ends_at: string;
          escalated_at: string | null;
          hold_expires_at: string | null;
          id: string;
          idempotency_key: string | null;
          late_cancel: boolean;
          manage_token_hash: string | null;
          note: string | null;
          owner_note: string | null;
          price: number | null;
          reminder_sent: boolean;
          service_id: string;
          show_up_at: string | null;
          show_up_by: string | null;
          showup_prompted_at: string | null;
          source: string;
          staff_id: string;
          starts_at: string;
          status: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'appointments';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_staff: {
        Args: { p_business_id: string; p_color?: string; p_display_name: string; p_role_title?: string };
        Returns: {
          bio: string | null;
          business_id: string;
          color: string | null;
          created_at: string;
          display_name: string;
          email: string | null;
          id: string;
          is_active: boolean;
          joined_at: string | null;
          permission_level: number;
          phone: string | null;
          photo_url: string | null;
          role_title: string | null;
          updated_at: string;
          user_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'staff';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      deactivate_staff: { Args: { p_staff_id: string }; Returns: undefined };
      decide_appointment: {
        Args: { p_accepted: boolean; p_id: string; p_note?: string };
        Returns: {
          business_id: string;
          cancel_reason: string | null;
          cancelled_at: string | null;
          created_at: string;
          customer_id: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          ends_at: string;
          escalated_at: string | null;
          hold_expires_at: string | null;
          id: string;
          idempotency_key: string | null;
          late_cancel: boolean;
          manage_token_hash: string | null;
          note: string | null;
          owner_note: string | null;
          price: number | null;
          reminder_sent: boolean;
          service_id: string;
          show_up_at: string | null;
          show_up_by: string | null;
          showup_prompted_at: string | null;
          source: string;
          staff_id: string;
          starts_at: string;
          status: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'appointments';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      escalate_pending_holds: {
        Args: { p_limit?: number };
        Returns: {
          appointment_id: string;
          business_id: string;
          customer_id: string;
          staff_id: string;
          starts_at: string;
        }[];
      };
      expire_pending_holds: {
        Args: { p_limit?: number };
        Returns: {
          appointment_id: string;
          business_id: string;
          customer_id: string;
          staff_id: string;
          starts_at: string;
        }[];
      };
      expire_staff_invites: { Args: Record<PropertyKey, never>; Returns: number };
      expire_trials: {
        Args: { p_limit?: number };
        Returns: {
          business_id: string;
          name: string;
          owner_email: string;
          owner_id: string;
        }[];
      };
      my_memberships: {
        Args: Record<PropertyKey, never>;
        Returns: {
          business_id: string;
          business_name: string;
          role: string;
          slug: string;
          staff_id: string;
        }[];
      };
      owner_update_staff: {
        Args: { p_patch: Json; p_staff_id: string };
        Returns: {
          bio: string | null;
          business_id: string;
          color: string | null;
          created_at: string;
          display_name: string;
          email: string | null;
          id: string;
          is_active: boolean;
          joined_at: string | null;
          permission_level: number;
          phone: string | null;
          photo_url: string | null;
          role_title: string | null;
          updated_at: string;
          user_id: string | null;
        };
        SetofOptions: {
          from: '*';
          to: 'staff';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      public_availability_inputs: {
        Args: { p_date: string; p_service_id: string; p_slug: string; p_staff_id?: string };
        Returns: Json;
      };
      public_booking_view: { Args: { p_id: string; p_token_hash: string }; Returns: Json };
      public_business: { Args: { p_slug: string }; Returns: Json };
      public_cancel_booking: {
        Args: { p_id: string; p_reason?: string; p_token_hash: string };
        Returns: Json;
      };
      public_create_booking: {
        Args: {
          p_customer: Json;
          p_id: string;
          p_idempotency_key: string;
          p_manage_token_hash: string;
          p_note?: string;
          p_service_id: string;
          p_slug: string;
          p_sms_consent: boolean;
          p_staff_id: string;
          p_starts_at: string;
        };
        Returns: Json;
      };
      public_join_waitlist: {
        Args: {
          p_customer: Json;
          p_date_from: string;
          p_date_to?: string;
          p_preferred_time?: string;
          p_service_id: string;
          p_slug: string;
          p_staff_id?: string;
        };
        Returns: string;
      };
      public_submit_review: {
        Args: { p_comment?: string; p_id: string; p_rating: number; p_token_hash: string };
        Returns: string;
      };
      record_show_up: {
        Args: { p_id: string; p_showed: boolean };
        Returns: {
          business_id: string;
          cancel_reason: string | null;
          cancelled_at: string | null;
          created_at: string;
          customer_id: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          ends_at: string;
          escalated_at: string | null;
          hold_expires_at: string | null;
          id: string;
          idempotency_key: string | null;
          late_cancel: boolean;
          manage_token_hash: string | null;
          note: string | null;
          owner_note: string | null;
          price: number | null;
          reminder_sent: boolean;
          service_id: string;
          show_up_at: string | null;
          show_up_by: string | null;
          showup_prompted_at: string | null;
          source: string;
          staff_id: string;
          starts_at: string;
          status: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'appointments';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      register_business: {
        Args: { p_address: string; p_name: string; p_phone: string; p_slug: string; p_timezone: string };
        Returns: {
          address: string;
          avg_rating: number;
          created_at: string;
          currency: string;
          description: string | null;
          email: string | null;
          google_maps_link: string | null;
          id: string;
          is_active: boolean;
          logo_url: string | null;
          name: string;
          owner_id: string;
          phone: string | null;
          pricing_info: string | null;
          show_pricing_tab: boolean;
          slot_minutes: number;
          slug: string;
          sms_enabled: boolean;
          sms_enabled_at: string | null;
          sms_enabled_by: string | null;
          stripe_customer_id: string | null;
          subscription_status: string;
          timezone: string;
          total_reviews: number;
          trial_ends_at: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'businesses';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      register_push_token: { Args: { p_platform: string; p_token: string }; Returns: undefined };
      reschedule_appointment: {
        Args: { p_id: string; p_patch: Json };
        Returns: {
          business_id: string;
          cancel_reason: string | null;
          cancelled_at: string | null;
          created_at: string;
          customer_id: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          ends_at: string;
          escalated_at: string | null;
          hold_expires_at: string | null;
          id: string;
          idempotency_key: string | null;
          late_cancel: boolean;
          manage_token_hash: string | null;
          note: string | null;
          owner_note: string | null;
          price: number | null;
          reminder_sent: boolean;
          service_id: string;
          show_up_at: string | null;
          show_up_by: string | null;
          showup_prompted_at: string | null;
          source: string;
          staff_id: string;
          starts_at: string;
          status: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'appointments';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      save_service: {
        Args: { p_business_id: string; p_service: Json; p_service_id?: string; p_staff_ids?: string[] };
        Returns: {
          buffer_mins: number;
          business_id: string;
          category: string | null;
          created_at: string;
          currency: string;
          description: string | null;
          display_order: number;
          duration_mins: number;
          icon: string | null;
          id: string;
          is_active: boolean;
          name: string;
          price: number | null;
          staff_mode: string;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'services';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_business_hours: {
        Args: { p_business_id: string; p_slot_minutes: number; p_weekdays: Json };
        Returns: undefined;
      };
      set_client_tags: {
        Args: { p_business_id: string; p_customer_id: string; p_tags: string[] };
        Returns: string[];
      };
      set_staff_hours: { Args: { p_staff_id: string; p_weekdays: Json }; Returns: undefined };
      set_staff_services: { Args: { p_service_ids: string[]; p_staff_id: string }; Returns: undefined };
      start_email_verification: {
        Args: { p_code_hash: string; p_email: string; p_slug: string };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema['Tables'] & DefaultSchema['Views']) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
