// Supabase database types.
// PHASE 1 NOTE: hand-written for the tables/RPCs the app touches so far, in the exact shape
// `supabase gen types typescript` emits. Regenerate with `pnpm db:types` once a local stack is running;
// CI's database job regenerates and fails on drift from Phase 2 onwards.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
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
        Insert: never;
        Update: {
          address?: string;
          description?: string | null;
          email?: string | null;
          google_maps_link?: string | null;
          logo_url?: string | null;
          name?: string;
          phone?: string | null;
          pricing_info?: string | null;
          show_pricing_tab?: boolean;
          slot_minutes?: number;
          timezone?: string;
        };
        Relationships: [];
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
        Insert: {
          bio?: string | null;
          business_id: string;
          color?: string | null;
          display_name: string;
          email?: string | null;
          phone?: string | null;
          photo_url?: string | null;
          role_title?: string | null;
        };
        Update: {
          bio?: string | null;
          color?: string | null;
          display_name?: string;
          email?: string | null;
          phone?: string | null;
          photo_url?: string | null;
          role_title?: string | null;
        };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      my_memberships: {
        Args: Record<string, never>;
        Returns: {
          business_id: string;
          business_name: string;
          role: string;
          slug: string;
          staff_id: string | null;
        }[];
      };
      register_business: {
        Args: {
          p_address: string;
          p_name: string;
          p_phone: string | null;
          p_slug: string;
          p_timezone: string;
        };
        Returns: Database['public']['Tables']['businesses']['Row'];
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
}
