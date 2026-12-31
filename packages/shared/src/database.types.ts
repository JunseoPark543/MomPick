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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      admin_actions: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          detail: NonNullable<Json>
          id: number
          target_id: string | null
          target_table: string
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          target_id?: string | null
          target_table: string
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          target_id?: string | null
          target_table?: string
        }
        Relationships: []
      }
      admin_users: {
        Row: {
          created_at: string
          note: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          note?: string
          user_id: string
        }
        Update: {
          created_at?: string
          note?: string
          user_id?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          description: string
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description: string
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          description?: string
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      badges: {
        Row: {
          code: string
          description: string
          emoji: string
          name: string
          rule: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          code: string
          description: string
          emoji?: string
          name: string
          rule: NonNullable<Json>
        }
        Update: {
          code?: string
          description?: string
          emoji?: string
          name?: string
          rule?: NonNullable<Json>
        }
        Relationships: []
      }
      blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id?: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          body: string
          created_at: string
          id: number
          room_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: never
          room_id: string
          sender_id?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: never
          room_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_rooms: {
        Row: {
          buyer_id: string
          created_at: string
          id: string
          item_id: string
          last_message: string | null
          last_message_at: string | null
          seller_id: string
        }
        ComputedFields: never
        Insert: {
          buyer_id?: string
          created_at?: string
          id?: string
          item_id: string
          last_message?: string | null
          last_message_at?: string | null
          seller_id: string
        }
        Update: {
          buyer_id?: string
          created_at?: string
          id?: string
          item_id?: string
          last_message?: string | null
          last_message_at?: string | null
          seller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_rooms_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_rooms_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "used_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_rooms_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      children: {
        Row: {
          birth_month: string
          created_at: string
          id: string
          parent_id: string
        }
        ComputedFields: never
        Insert: {
          birth_month: string
          created_at?: string
          id?: string
          parent_id?: string
        }
        Update: {
          birth_month?: string
          created_at?: string
          id?: string
          parent_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "children_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          is_fact_check: boolean
          is_hidden: boolean
          post_id: string
          source: string | null
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          body: string
          created_at?: string
          id?: string
          is_fact_check?: boolean
          is_hidden?: boolean
          post_id: string
          source?: string | null
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          is_fact_check?: boolean
          is_hidden?: boolean
          post_id?: string
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      coupon_templates: {
        Row: {
          created_at: string
          funded_by: string
          grant_level: number | null
          id: string
          is_active: boolean
          kind: string
          min_order: number
          name: string
          seller_id: string | null
          seller_share_pct: number
          valid_days: number
          value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          funded_by: string
          grant_level?: number | null
          id?: string
          is_active?: boolean
          kind: string
          min_order?: number
          name: string
          seller_id?: string | null
          seller_share_pct?: number
          valid_days?: number
          value: number
        }
        Update: {
          created_at?: string
          funded_by?: string
          grant_level?: number | null
          id?: string
          is_active?: boolean
          kind?: string
          min_order?: number
          name?: string
          seller_id?: string | null
          seller_share_pct?: number
          valid_days?: number
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "coupon_templates_grant_level_fkey"
            columns: ["grant_level"]
            isOneToOne: false
            referencedRelation: "grade_levels"
            referencedColumns: ["level"]
          },
          {
            foreignKeyName: "coupon_templates_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      grade_levels: {
        Row: {
          description: string
          emoji: string
          level: number
          name: string
          rule: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description: string
          emoji?: string
          level: number
          name: string
          rule: NonNullable<Json>
        }
        Update: {
          description?: string
          emoji?: string
          level?: number
          name?: string
          rule?: NonNullable<Json>
        }
        Relationships: []
      }
      instagram_alert_settings: {
        Row: {
          checked_at: string | null
          id: boolean
          kinds: string[]
          telegram_enabled: boolean
          telegram_preview: boolean
          telegram_ready: boolean
          vapid_public_key: string | null
          web_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          checked_at?: string | null
          id?: boolean
          kinds?: string[]
          telegram_enabled?: boolean
          telegram_preview?: boolean
          telegram_ready?: boolean
          vapid_public_key?: string | null
          web_enabled?: boolean
        }
        Update: {
          checked_at?: string | null
          id?: boolean
          kinds?: string[]
          telegram_enabled?: boolean
          telegram_preview?: boolean
          telegram_ready?: boolean
          vapid_public_key?: string | null
          web_enabled?: boolean
        }
        Relationships: []
      }
      instagram_alerts: {
        Row: {
          created_at: string
          id: string
          kind: string
          telegram_status: string
          web_status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          kind: string
          telegram_status: string
          web_status: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          telegram_status?: string
          web_status?: string
        }
        Relationships: []
      }
      instagram_collab_attempts: {
        Row: {
          attempted_at: string
          dm_account_id: string | null
          dm_sender_id: string | null
          dm_status: string | null
          id: string
          last_reply_id: string | null
          media_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          dm_account_id?: string | null
          dm_sender_id?: string | null
          dm_status?: string | null
          id?: string
          last_reply_id?: string | null
          media_id: string
          status?: string
        }
        Update: {
          attempted_at?: string
          dm_account_id?: string | null
          dm_sender_id?: string | null
          dm_status?: string | null
          id?: string
          last_reply_id?: string | null
          media_id?: string
          status?: string
        }
        Relationships: []
      }
      instagram_collab_control: {
        Row: {
          enabled: boolean
          enabled_at: string | null
          followup_enabled: boolean
          id: boolean
          last_accepted: number
          last_checked_at: string | null
          last_result: string | null
          last_slot_at: string | null
          last_tick_at: string | null
          retry_after: string | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          enabled_at?: string | null
          followup_enabled?: boolean
          id?: boolean
          last_accepted?: number
          last_checked_at?: string | null
          last_result?: string | null
          last_slot_at?: string | null
          last_tick_at?: string | null
          retry_after?: string | null
        }
        Update: {
          enabled?: boolean
          enabled_at?: string | null
          followup_enabled?: boolean
          id?: boolean
          last_accepted?: number
          last_checked_at?: string | null
          last_result?: string | null
          last_slot_at?: string | null
          last_tick_at?: string | null
          retry_after?: string | null
        }
        Relationships: []
      }
      instagram_dm_control: {
        Row: {
          enabled: boolean
          enabled_at: string | null
          id: boolean
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          enabled_at?: string | null
          id?: boolean
        }
        Update: {
          enabled?: boolean
          enabled_at?: string | null
          id?: boolean
        }
        Relationships: []
      }
      instagram_dm_events: {
        Row: {
          created_at: string
          instagram_account_id: string
          message_id: string
          received_at: string
          retry_after: string | null
          sender_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          instagram_account_id: string
          message_id: string
          received_at: string
          retry_after?: string | null
          sender_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          instagram_account_id?: string
          message_id?: string
          received_at?: string
          retry_after?: string | null
          sender_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      instagram_dm_schedule_slots: {
        Row: {
          day: string
          scheduled_at: string
          slot: number
        }
        ComputedFields: never
        Insert: {
          day: string
          scheduled_at: string
          slot: number
        }
        Update: {
          day?: string
          scheduled_at?: string
          slot?: number
        }
        Relationships: []
      }
      instagram_dm_scheduler_secret: {
        Row: {
          id: boolean
          project_ref: string | null
          secret: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          project_ref?: string | null
          secret: string
        }
        Update: {
          id?: boolean
          project_ref?: string | null
          secret?: string
        }
        Relationships: []
      }
      instagram_dm_settings: {
        Row: {
          guidance: string
          id: boolean
          model: string
          tone: string
        }
        ComputedFields: never
        Insert: {
          guidance?: string
          id?: boolean
          model?: string
          tone?: string
        }
        Update: {
          guidance?: string
          id?: boolean
          model?: string
          tone?: string
        }
        Relationships: []
      }
      instagram_push_subscriptions: {
        Row: {
          auth_key: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth_key: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id?: string
        }
        Update: {
          auth_key?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "instagram_push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["user_id"]
          },
        ]
      }
      kids_cafe_documents: {
        Row: {
          cafe_id: string
          checked_at: string | null
          created_at: string
          expires_on: string | null
          file_name: string
          id: string
          kind: string
          path: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          cafe_id: string
          checked_at?: string | null
          created_at?: string
          expires_on?: string | null
          file_name?: string
          id?: string
          kind: string
          path: string
          uploaded_by?: string | null
        }
        Update: {
          cafe_id?: string
          checked_at?: string | null
          created_at?: string
          expires_on?: string | null
          file_name?: string
          id?: string
          kind?: string
          path?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kids_cafe_documents_cafe_id_fkey"
            columns: ["cafe_id"]
            isOneToOne: false
            referencedRelation: "kids_cafes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kids_cafe_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      kids_cafe_private: {
        Row: {
          admin_note: string
          cafe_id: string
          consent_at: string | null
          emergency_phone: string
          manager_email: string
          manager_name: string
          manager_phone: string
          promotion_terms: string
          review_message: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string
          cafe_id: string
          consent_at?: string | null
          emergency_phone?: string
          manager_email?: string
          manager_name?: string
          manager_phone?: string
          promotion_terms?: string
          review_message?: string
        }
        Update: {
          admin_note?: string
          cafe_id?: string
          consent_at?: string | null
          emergency_phone?: string
          manager_email?: string
          manager_name?: string
          manager_phone?: string
          promotion_terms?: string
          review_message?: string
        }
        Relationships: [
          {
            foreignKeyName: "kids_cafe_private_cafe_id_fkey"
            columns: ["cafe_id"]
            isOneToOne: true
            referencedRelation: "kids_cafes"
            referencedColumns: ["id"]
          },
        ]
      }
      kids_cafes: {
        Row: {
          address: string
          base_minutes: number | null
          benefit: Json | null
          booking_url: string
          branch_name: string
          business_number: string
          created_at: string
          description: string
          food_info: string
          guardian_rule: string
          has_diaper_table: boolean
          has_infant_zone: boolean
          has_nursing_room: boolean
          has_stroller_storage: boolean
          height_rule: string
          id: string
          inspection_expires_at: string | null
          inspection_status: string
          insurance_expires_at: string | null
          insurance_status: string
          latitude: number | null
          longitude: number | null
          max_months: number | null
          min_months: number | null
          name: string
          neighborhood_code: string | null
          notice: string
          opening_hours: NonNullable<Json>
          owner_confirmed_at: string | null
          owner_name: string
          parking_note: string
          parking_type: string | null
          party_info: string
          phone: string
          photos: string[]
          play_facilities: string[]
          prices: NonNullable<Json>
          published_at: string | null
          refund_info: string
          refund_url: string
          seller_id: string
          status: string
          submitted_at: string | null
          summary: string
          supplies: string
          updated_at: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string
          base_minutes?: number | null
          benefit?: Json | null
          booking_url?: string
          branch_name?: string
          business_number?: string
          created_at?: string
          description?: string
          food_info?: string
          guardian_rule?: string
          has_diaper_table?: boolean
          has_infant_zone?: boolean
          has_nursing_room?: boolean
          has_stroller_storage?: boolean
          height_rule?: string
          id?: string
          inspection_expires_at?: string | null
          inspection_status?: string
          insurance_expires_at?: string | null
          insurance_status?: string
          latitude?: number | null
          longitude?: number | null
          max_months?: number | null
          min_months?: number | null
          name: string
          neighborhood_code?: string | null
          notice?: string
          opening_hours?: NonNullable<Json>
          owner_confirmed_at?: string | null
          owner_name?: string
          parking_note?: string
          parking_type?: string | null
          party_info?: string
          phone?: string
          photos?: string[]
          play_facilities?: string[]
          prices?: NonNullable<Json>
          published_at?: string | null
          refund_info?: string
          refund_url?: string
          seller_id: string
          status?: string
          submitted_at?: string | null
          summary?: string
          supplies?: string
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          address?: string
          base_minutes?: number | null
          benefit?: Json | null
          booking_url?: string
          branch_name?: string
          business_number?: string
          created_at?: string
          description?: string
          food_info?: string
          guardian_rule?: string
          has_diaper_table?: boolean
          has_infant_zone?: boolean
          has_nursing_room?: boolean
          has_stroller_storage?: boolean
          height_rule?: string
          id?: string
          inspection_expires_at?: string | null
          inspection_status?: string
          insurance_expires_at?: string | null
          insurance_status?: string
          latitude?: number | null
          longitude?: number | null
          max_months?: number | null
          min_months?: number | null
          name?: string
          neighborhood_code?: string | null
          notice?: string
          opening_hours?: NonNullable<Json>
          owner_confirmed_at?: string | null
          owner_name?: string
          parking_note?: string
          parking_type?: string | null
          party_info?: string
          phone?: string
          photos?: string[]
          play_facilities?: string[]
          prices?: NonNullable<Json>
          published_at?: string | null
          refund_info?: string
          refund_url?: string
          seller_id?: string
          status?: string
          submitted_at?: string | null
          summary?: string
          supplies?: string
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kids_cafes_neighborhood_code_fkey"
            columns: ["neighborhood_code"]
            isOneToOne: false
            referencedRelation: "neighborhoods"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "kids_cafes_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      neighborhoods: {
        Row: {
          code: string
          dong: string
          sido: string
          sigungu: string
        }
        ComputedFields: never
        Insert: {
          code: string
          dong: string
          sido: string
          sigungu: string
        }
        Update: {
          code?: string
          dong?: string
          sido?: string
          sigungu?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          fulfillment_status: string
          id: string
          order_id: string
          product_id: string
          product_name: string
          quantity: number
          seller_id: string
          shipped_at: string | null
          tracking_number: string | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          fulfillment_status?: string
          id?: string
          order_id: string
          product_id: string
          product_name: string
          quantity: number
          seller_id: string
          shipped_at?: string | null
          tracking_number?: string | null
          unit_price: number
        }
        Update: {
          fulfillment_status?: string
          id?: string
          order_id?: string
          product_id?: string
          product_name?: string
          quantity?: number
          seller_id?: string
          shipped_at?: string | null
          tracking_number?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address: string
          address_detail: string
          coupon_id: string | null
          created_at: string
          discount: number
          id: string
          is_demo: boolean
          items_total: number
          memo: string
          recipient_name: string
          recipient_phone: string
          shipping_fee: number
          status: string
          total: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address: string
          address_detail?: string
          coupon_id?: string | null
          created_at?: string
          discount?: number
          id?: string
          is_demo?: boolean
          items_total: number
          memo?: string
          recipient_name: string
          recipient_phone: string
          shipping_fee: number
          status?: string
          total: number
          user_id: string
        }
        Update: {
          address?: string
          address_detail?: string
          coupon_id?: string | null
          created_at?: string
          discount?: number
          id?: string
          is_demo?: boolean
          items_total?: number
          memo?: string
          recipient_name?: string
          recipient_phone?: string
          shipping_fee?: number
          status?: string
          total?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "user_coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      owned_items: {
        Row: {
          brand: string | null
          category: string
          checked_at: string | null
          created_at: string
          id: string
          listing_id: string | null
          listing_status: string | null
          model: string | null
          notifications_enabled: boolean
          owner_id: string
          purchase_price: number | null
          purchase_price_edited: boolean
          purchased_on: string | null
          snoozed_until: string | null
          source_purchase_id: string | null
          title: string
          updated_at: string
          usage_status: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          category: string
          checked_at?: string | null
          created_at?: string
          id?: string
          listing_id?: string | null
          listing_status?: string | null
          model?: string | null
          notifications_enabled?: boolean
          owner_id: string
          purchase_price?: number | null
          purchase_price_edited?: boolean
          purchased_on?: string | null
          snoozed_until?: string | null
          source_purchase_id?: string | null
          title: string
          updated_at?: string
          usage_status?: string
        }
        Update: {
          brand?: string | null
          category?: string
          checked_at?: string | null
          created_at?: string
          id?: string
          listing_id?: string | null
          listing_status?: string | null
          model?: string | null
          notifications_enabled?: boolean
          owner_id?: string
          purchase_price?: number | null
          purchase_price_edited?: boolean
          purchased_on?: string | null
          snoozed_until?: string | null
          source_purchase_id?: string | null
          title?: string
          updated_at?: string
          usage_status?: string
        }
        Relationships: []
      }
      perk_entries: {
        Row: {
          created_at: string
          id: string
          period: string
          perk: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          period: string
          perk: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          period?: string
          perk?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "perk_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          agent_request_id: string | null
          author_id: string
          best_at: string | null
          board: string
          body: string
          category: string
          cohort_month: string | null
          comment_count: number
          created_at: string
          fact_check_status: string | null
          id: string
          is_hidden: boolean
          like_count: number
          neighborhood_code: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agent_request_id?: string | null
          author_id?: string
          best_at?: string | null
          board: string
          body: string
          category: string
          cohort_month?: string | null
          comment_count?: number
          created_at?: string
          fact_check_status?: string | null
          id?: string
          is_hidden?: boolean
          like_count?: number
          neighborhood_code: string
          title: string
          updated_at?: string
        }
        Update: {
          agent_request_id?: string | null
          author_id?: string
          best_at?: string | null
          board?: string
          body?: string
          category?: string
          cohort_month?: string | null
          comment_count?: number
          created_at?: string
          fact_check_status?: string | null
          id?: string
          is_hidden?: boolean
          like_count?: number
          neighborhood_code?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_neighborhood_code_fkey"
            columns: ["neighborhood_code"]
            isOneToOne: false
            referencedRelation: "neighborhoods"
            referencedColumns: ["code"]
          },
        ]
      }
      products: {
        Row: {
          category: string
          created_at: string
          deal_ends_at: string | null
          deal_opens_at: string | null
          delivery_label: string
          description: string
          early_access: boolean
          icon: string
          id: string
          image_url: string | null
          is_active: boolean
          is_deal: boolean
          name: string
          original_price: number
          price: number
          rating: number
          review_count: number
          seller_id: string
          seller_name: string
          sort_order: number
          stock: number
          subscribable: boolean
          tint: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          deal_ends_at?: string | null
          deal_opens_at?: string | null
          delivery_label?: string
          description?: string
          early_access?: boolean
          icon?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_deal?: boolean
          name: string
          original_price: number
          price: number
          rating?: number
          review_count?: number
          seller_id: string
          seller_name?: string
          sort_order?: number
          stock?: number
          subscribable?: boolean
          tint?: string
        }
        Update: {
          category?: string
          created_at?: string
          deal_ends_at?: string | null
          deal_opens_at?: string | null
          delivery_label?: string
          description?: string
          early_access?: boolean
          icon?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_deal?: boolean
          name?: string
          original_price?: number
          price?: number
          rating?: number
          review_count?: number
          seller_id?: string
          seller_name?: string
          sort_order?: number
          stock?: number
          subscribable?: boolean
          tint?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          adult_confirmed_at: string
          created_at: string
          id: string
          level: number
          level_updated_at: string | null
          neighborhood_code: string | null
          nickname: string | null
          terms_agreed_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adult_confirmed_at: string
          created_at?: string
          id: string
          level?: number
          level_updated_at?: string | null
          neighborhood_code?: string | null
          nickname?: string | null
          terms_agreed_at: string
          updated_at?: string
        }
        Update: {
          adult_confirmed_at?: string
          created_at?: string
          id?: string
          level?: number
          level_updated_at?: string | null
          neighborhood_code?: string | null
          nickname?: string | null
          terms_agreed_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_neighborhood_code_fkey"
            columns: ["neighborhood_code"]
            isOneToOne: false
            referencedRelation: "neighborhoods"
            referencedColumns: ["code"]
          },
        ]
      }
      reports: {
        Row: {
          chat_room_id: string | null
          comment_id: string | null
          created_at: string
          detail: string | null
          id: string
          post_id: string | null
          reason: string
          reporter_id: string
          status: string
          used_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          chat_room_id?: string | null
          comment_id?: string | null
          created_at?: string
          detail?: string | null
          id?: string
          post_id?: string | null
          reason: string
          reporter_id?: string
          status?: string
          used_item_id?: string | null
        }
        Update: {
          chat_room_id?: string | null
          comment_id?: string | null
          created_at?: string
          detail?: string | null
          id?: string
          post_id?: string | null
          reason?: string
          reporter_id?: string
          status?: string
          used_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_chat_room_id_fkey"
            columns: ["chat_room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_used_item_id_fkey"
            columns: ["used_item_id"]
            isOneToOne: false
            referencedRelation: "used_items"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_contacts: {
        Row: {
          business_number: string | null
          contact_email: string
          contact_phone: string
          seller_id: string
        }
        ComputedFields: never
        Insert: {
          business_number?: string | null
          contact_email: string
          contact_phone: string
          seller_id: string
        }
        Update: {
          business_number?: string | null
          contact_email?: string
          contact_phone?: string
          seller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_contacts_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: true
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_members: {
        Row: {
          created_at: string
          role: string
          seller_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role?: string
          seller_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          seller_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seller_members_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "sellers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seller_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sellers: {
        Row: {
          created_at: string
          description: string
          id: string
          kind: string
          name: string
          reviewed_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          kind?: string
          name: string
          reviewed_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          kind?: string
          name?: string
          reviewed_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      sterilization_requests: {
        Row: {
          address: string
          address_detail: string
          coupon_id: string | null
          created_at: string
          discount: number
          id: string
          items: string[]
          memo: string
          pickup_date: string
          price: number
          recipient_name: string
          recipient_phone: string
          status: string
          total: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address: string
          address_detail?: string
          coupon_id?: string | null
          created_at?: string
          discount?: number
          id?: string
          items: string[]
          memo?: string
          pickup_date: string
          price: number
          recipient_name: string
          recipient_phone: string
          status?: string
          total: number
          user_id: string
        }
        Update: {
          address?: string
          address_detail?: string
          coupon_id?: string | null
          created_at?: string
          discount?: number
          id?: string
          items?: string[]
          memo?: string
          pickup_date?: string
          price?: number
          recipient_name?: string
          recipient_phone?: string
          status?: string
          total?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sterilization_requests_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "user_coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sterilization_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          address: string
          address_detail: string
          cancelled_at: string | null
          created_at: string
          id: string
          interval_weeks: number
          next_delivery_date: string
          product_id: string
          quantity: number
          recipient_name: string
          recipient_phone: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address: string
          address_detail?: string
          cancelled_at?: string | null
          created_at?: string
          id?: string
          interval_weeks: number
          next_delivery_date: string
          product_id: string
          quantity?: number
          recipient_name: string
          recipient_phone: string
          status?: string
          user_id: string
        }
        Update: {
          address?: string
          address_detail?: string
          cancelled_at?: string | null
          created_at?: string
          id?: string
          interval_weeks?: number
          next_delivery_date?: string
          product_id?: string
          quantity?: number
          recipient_name?: string
          recipient_phone?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      used_items: {
        Row: {
          accident_free: boolean
          agent_request_id: string | null
          buyer_id: string | null
          category: string
          chat_count: number
          condition: string
          created_at: string
          description: string
          fee_amount: number | null
          fee_coupon_id: string | null
          id: string
          image_paths: string[]
          is_hidden: boolean
          listing_brand: string | null
          listing_model: string | null
          neighborhood_code: string
          owned_item_id: string | null
          price: number
          recall_reviewed: boolean
          safe_pay_available: boolean
          seller_id: string
          size: string | null
          sold_at: string | null
          status: string
          title: string
          trade_method: string | null
          updated_at: string
          usage_period: string | null
        }
        ComputedFields: never
        Insert: {
          accident_free?: boolean
          agent_request_id?: string | null
          buyer_id?: string | null
          category: string
          chat_count?: number
          condition: string
          created_at?: string
          description?: string
          fee_amount?: number | null
          fee_coupon_id?: string | null
          id?: string
          image_paths: string[]
          is_hidden?: boolean
          listing_brand?: string | null
          listing_model?: string | null
          neighborhood_code: string
          owned_item_id?: string | null
          price: number
          recall_reviewed?: boolean
          safe_pay_available?: boolean
          seller_id?: string
          size?: string | null
          sold_at?: string | null
          status?: string
          title: string
          trade_method?: string | null
          updated_at?: string
          usage_period?: string | null
        }
        Update: {
          accident_free?: boolean
          agent_request_id?: string | null
          buyer_id?: string | null
          category?: string
          chat_count?: number
          condition?: string
          created_at?: string
          description?: string
          fee_amount?: number | null
          fee_coupon_id?: string | null
          id?: string
          image_paths?: string[]
          is_hidden?: boolean
          listing_brand?: string | null
          listing_model?: string | null
          neighborhood_code?: string
          owned_item_id?: string | null
          price?: number
          recall_reviewed?: boolean
          safe_pay_available?: boolean
          seller_id?: string
          size?: string | null
          sold_at?: string | null
          status?: string
          title?: string
          trade_method?: string | null
          updated_at?: string
          usage_period?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "used_items_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "used_items_fee_coupon_id_fkey"
            columns: ["fee_coupon_id"]
            isOneToOne: false
            referencedRelation: "user_coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "used_items_neighborhood_code_fkey"
            columns: ["neighborhood_code"]
            isOneToOne: false
            referencedRelation: "neighborhoods"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "used_items_owned_item_id_fkey"
            columns: ["owned_item_id"]
            isOneToOne: true
            referencedRelation: "owned_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "used_items_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          badge_code: string
          earned_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge_code: string
          earned_at?: string
          user_id: string
        }
        Update: {
          badge_code?: string
          earned_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_badge_code_fkey"
            columns: ["badge_code"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_coupons: {
        Row: {
          expires_at: string
          id: string
          issued_at: string
          template_id: string
          used_at: string | null
          used_for: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          id?: string
          issued_at?: string
          template_id: string
          used_at?: string | null
          used_for?: string | null
          user_id: string
        }
        Update: {
          expires_at?: string
          id?: string
          issued_at?: string
          template_id?: string
          used_at?: string | null
          used_for?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_coupons_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "coupon_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_coupons_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      web_activity_events: {
        Row: {
          event_key: string
          kind: string
          recorded_on: string
        }
        ComputedFields: never
        Insert: {
          event_key: string
          kind: string
          recorded_on?: string
        }
        Update: {
          event_key?: string
          kind?: string
          recorded_on?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      active_trade_holds: {
        Args: Record<PropertyKey, never>
        Returns: {
          expires_at: string
          member_id: string
          nickname: string
          note: string
        }[]
      }
      apply_perk: { Args: { p_perk: string }; Returns: undefined }
      apply_seller: {
        Args: {
          p_business_number: string
          p_contact_email: string
          p_contact_phone: string
          p_description: string
          p_name: string
        }
        Returns: string
      }
      can_manage_product_folder: { Args: { folder: string }; Returns: boolean }
      can_report_chat_room: { Args: { p_room: string }; Returns: boolean }
      can_submit_kids_cafe_documents: {
        Args: { p_cafe: string }
        Returns: boolean
      }
      cancel_sterilization: { Args: { p_id: string }; Returns: undefined }
      cancel_subscription: { Args: { p_id: string }; Returns: undefined }
      change_used_insights: {
        Args: { p_action: string; p_data: Json }
        Returns: Json
      }
      claim_instagram_collab: { Args: { p_media_id: string }; Returns: string }
      claim_instagram_collab_now: {
        Args: { p_media_ids: string[] }
        Returns: string
      }
      claim_instagram_dm_batch: {
        Args: { p_cutoff: string }
        Returns: {
          instagram_account_id: string
          message_id: string
          received_at: string
          sender_id: string
        }[]
      }
      claim_instagram_dm_event: {
        Args: {
          p_account_id: string
          p_message_id: string
          p_received_at: string
          p_sender_id: string
        }
        Returns: boolean
      }
      claim_instagram_dm_now: {
        Args: { p_account_id: string; p_message_id: string }
        Returns: {
          cutoff: string
          instagram_account_id: string
          message_id: string
          received_at: string
          sender_id: string
        }[]
      }
      complete_used_trade: {
        Args: { p_coupon_id?: string; p_method: string; p_room_id: string }
        Returns: number
      }
      confirm_kids_cafe: { Args: { p_cafe: string }; Returns: undefined }
      confirm_used_trade_price: {
        Args: { p_amount: number; p_item_id: string }
        Returns: undefined
      }
      deal_open_for: {
        Args: {
          member_level: number
          p: Omit<
            Database["public"]["Tables"]["products"]["Row"],
            Database["public"]["Tables"]["products"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      delete_owned_item: { Args: { p_id: string }; Returns: undefined }
      find_used_model_reference: {
        Args: { p_brand: string; p_category: string; p_model: string }
        Returns: string
      }
      get_kids_cafe_contact: {
        Args: { p_cafe: string }
        Returns: {
          consent_at: string
          emergency_phone: string
          manager_email: string
          manager_name: string
          manager_phone: string
          promotion_terms: string
          review_message: string
        }[]
      }
      get_my_used_trade_prices: {
        Args: { p_item_ids: string[] }
        Returns: {
          amount: number
          confirmed_at: string
          item_id: string
        }[]
      }
      get_owned_photo: {
        Args: { p_id: string; p_thumbnail?: boolean }
        Returns: Json
      }
      get_owned_price_insight: { Args: { p_owned_id: string }; Returns: Json }
      get_owned_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      get_used_insights: { Args: { p_owned_id?: string }; Returns: Json }
      grade_rule_met: { Args: { metrics: Json; rule: Json }; Returns: boolean }
      import_owned_purchase: { Args: { p_listing_id: string }; Returns: string }
      is_active_seller_member: { Args: { p_seller: string }; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_api_request: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_block_between: { Args: { a: string; b: string }; Returns: boolean }
      is_kids_cafe_member: { Args: { p_cafe: string }; Returns: boolean }
      is_order_seller: { Args: { p_order: string }; Returns: boolean }
      is_seller_member: { Args: { p_seller: string }; Returns: boolean }
      is_seller_owner: { Args: { p_seller: string }; Returns: boolean }
      kids_cafe_document_allowed: {
        Args: { p_action: string; p_name: string }
        Returns: boolean
      }
      kids_cafe_is_open: {
        Args: {
          p_inspection: string
          p_inspection_until: string
          p_insurance: string
          p_insurance_until: string
          p_seller: string
          p_status: string
        }
        Returns: boolean
      }
      kids_cafe_photo_allowed: {
        Args: { p_action: string; p_name: string }
        Returns: boolean
      }
      list_owned_items: {
        Args: { p_filter: string; p_limit: number; p_offset: number }
        Returns: {
          brand: string | null
          category: string
          checked_at: string | null
          created_at: string
          id: string
          listing_id: string | null
          listing_status: string | null
          model: string | null
          notifications_enabled: boolean
          owner_id: string
          purchase_price: number | null
          purchase_price_edited: boolean
          purchased_on: string | null
          snoozed_until: string | null
          source_purchase_id: string | null
          title: string
          updated_at: string
          usage_status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "owned_items"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      manage_partner_guide: {
        Args: {
          p_active?: boolean
          p_district: string
          p_id?: string
          p_name: string
          p_notice: string
          p_offer: string
        }
        Returns: string
      }
      manage_trade_hold: {
        Args: { p_days: number; p_note: string; p_report_id: string }
        Returns: undefined
      }
      member_level: { Args: { uid: string }; Returns: number }
      member_metrics: { Args: { uid: string }; Returns: Json }
      open_partner_guide: {
        Args: { p_id: string }
        Returns: {
          district: string
          name: string
          notice: string
          offer: string
          used_at: string
        }[]
      }
      partner_dashboard: { Args: Record<PropertyKey, never>; Returns: Json }
      place_order: {
        Args: {
          p_address: string
          p_address_detail: string
          p_coupon_id: string
          p_items: Json
          p_memo: string
          p_recipient_name: string
          p_recipient_phone: string
        }
        Returns: string
      }
      propose_used_trade_price: {
        Args: { p_amount: number; p_item_id: string }
        Returns: undefined
      }
      record_member_week: { Args: { p_partner?: string }; Returns: undefined }
      record_used_analysis_metric: {
        Args: {
          p_cost?: number
          p_input?: number
          p_latency: number
          p_model: string
          p_ok: boolean
          p_output?: number
        }
        Returns: undefined
      }
      record_used_event: { Args: { p_kind: string }; Returns: undefined }
      record_used_registration_time: {
        Args: { p_kind: string; p_seconds: number }
        Returns: undefined
      }
      record_web_activity: {
        Args: { p_kind: string; p_visit_key?: string }
        Returns: undefined
      }
      refresh_my_level: { Args: Record<PropertyKey, never>; Returns: Json }
      release_trade_hold: {
        Args: { p_member: string; p_note: string; p_until: string }
        Returns: undefined
      }
      request_sterilization: {
        Args: {
          p_address: string
          p_address_detail: string
          p_coupon_id: string
          p_items: string[]
          p_memo: string
          p_pickup_date: string
          p_recipient_name: string
          p_recipient_phone: string
        }
        Returns: string
      }
      reserve_ulbebe_chat: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      reserve_ulbebe_chat_status: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      reserve_used_photo_analysis: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      reserve_used_photo_analysis_status: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      review_owned_item: {
        Args: { p_answer: string; p_id: string }
        Returns: undefined
      }
      save_kids_cafe_contact: {
        Args: {
          p_cafe: string
          p_emergency_phone: string
          p_manager_email: string
          p_manager_name: string
          p_manager_phone: string
        }
        Returns: undefined
      }
      save_owned_item: {
        Args: {
          p_create: boolean
          p_fields: Json
          p_id: string
          p_owner: string
          p_photo_base64?: string
          p_replace_photo: boolean
          p_thumbnail_base64?: string
        }
        Returns: string
      }
      setting_int: {
        Args: { fallback: number; setting_key: string }
        Returns: number
      }
      start_kids_cafe: {
        Args: {
          p_branch_name: string
          p_manager_email: string
          p_manager_name: string
          p_manager_phone: string
          p_name: string
        }
        Returns: string
      }
      submit_kids_cafe: {
        Args: {
          p_agree_photos: boolean
          p_agree_privacy: boolean
          p_agree_truth: boolean
          p_cafe: string
        }
        Returns: undefined
      }
      subscribe_product: {
        Args: {
          p_address: string
          p_address_detail: string
          p_interval_weeks: number
          p_product_id: string
          p_quantity: number
          p_recipient_name: string
          p_recipient_phone: string
        }
        Returns: string
      }
      trade_report_context: {
        Args: { p_report_id: string }
        Returns: {
          excerpts: Json
          held_until: string
          nickname: string
          reporter_count: number
        }[]
      }
      use_coupon: {
        Args: {
          p_coupon: string
          p_kinds: string[]
          p_used_for: string
          p_user: string
        }
        Returns: {
          created_at: string
          funded_by: string
          grant_level: number | null
          id: string
          is_active: boolean
          kind: string
          min_order: number
          name: string
          seller_id: string | null
          seller_share_pct: number
          valid_days: number
          value: number
        }
        SetofOptions: {
          from: "*"
          to: "coupon_templates"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      use_partner_offer: { Args: { p_id: string }; Returns: string }
      web_activity_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          kind: string
          last_30_days: number
          last_7_days: number
          today: number
        }[]
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
