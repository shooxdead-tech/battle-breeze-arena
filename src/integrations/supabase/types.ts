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
      bba_friend_requests: {
        Row: {
          created_at: string
          id: string
          receiver_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          receiver_id: string
          sender_id: string
        }
        Update: {
          created_at?: string
          id?: string
          receiver_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bba_friend_requests_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "bba_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bba_friend_requests_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "bba_players"
            referencedColumns: ["id"]
          },
        ]
      }
      bba_friendships: {
        Row: {
          created_at: string
          player_high: string
          player_low: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          player_high: string
          player_low: string
        }
        Update: {
          created_at?: string
          player_high?: string
          player_low?: string
        }
        Relationships: [
          {
            foreignKeyName: "bba_friendships_player_high_fkey"
            columns: ["player_high"]
            isOneToOne: false
            referencedRelation: "bba_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bba_friendships_player_low_fkey"
            columns: ["player_low"]
            isOneToOne: false
            referencedRelation: "bba_players"
            referencedColumns: ["id"]
          },
        ]
      }
      bba_match_players: {
        Row: {
          joined_at: string
          match_id: string
          player_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          match_id: string
          player_id: string
        }
        Update: {
          joined_at?: string
          match_id?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bba_match_players_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "bba_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bba_match_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "bba_players"
            referencedColumns: ["id"]
          },
        ]
      }
      bba_matches: {
        Row: {
          bot_players: number
          created_at: string
          id: string
          real_players: number
          status: string
        }
        ComputedFields: never
        Insert: {
          bot_players: number
          created_at?: string
          id?: string
          real_players: number
          status?: string
        }
        Update: {
          bot_players?: number
          created_at?: string
          id?: string
          real_players?: number
          status?: string
        }
        Relationships: []
      }
      bba_matchmaking_queue: {
        Row: {
          player_id: string
          queued_at: string
        }
        ComputedFields: never
        Insert: {
          player_id: string
          queued_at?: string
        }
        Update: {
          player_id?: string
          queued_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bba_matchmaking_queue_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "bba_players"
            referencedColumns: ["id"]
          },
        ]
      }
      bba_parties: {
        Row: {
          created_at: string
          id: string
          leader_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          leader_id: string
        }
        Update: {
          created_at?: string
          id?: string
          leader_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bba_parties_leader_id_fkey"
            columns: ["leader_id"]
            isOneToOne: false
            referencedRelation: "bba_players"
            referencedColumns: ["id"]
          },
        ]
      }
      bba_party_invites: {
        Row: {
          created_at: string
          id: string
          party_id: string
          receiver_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          party_id: string
          receiver_id: string
          sender_id: string
        }
        Update: {
          created_at?: string
          id?: string
          party_id?: string
          receiver_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bba_party_invites_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "bba_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bba_party_invites_receiver_id_fkey"
            columns: ["receiver_id"]
            isOneToOne: false
            referencedRelation: "bba_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bba_party_invites_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "bba_players"
            referencedColumns: ["id"]
          },
        ]
      }
      bba_party_members: {
        Row: {
          joined_at: string
          party_id: string
          player_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          party_id: string
          player_id: string
        }
        Update: {
          joined_at?: string
          party_id?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bba_party_members_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "bba_parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bba_party_members_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "bba_players"
            referencedColumns: ["id"]
          },
        ]
      }
      bba_players: {
        Row: {
          created_at: string
          equipped_skin: string
          gbuks: number
          id: string
          infinite_gbuks: boolean
          owned_skins: string[]
          password_hash: string
          settings: NonNullable<Json>
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          equipped_skin?: string
          gbuks?: number
          id?: string
          infinite_gbuks?: boolean
          owned_skins?: string[]
          password_hash: string
          settings?: NonNullable<Json>
          username: string
        }
        Update: {
          created_at?: string
          equipped_skin?: string
          gbuks?: number
          id?: string
          infinite_gbuks?: boolean
          owned_skins?: string[]
          password_hash?: string
          settings?: NonNullable<Json>
          username?: string
        }
        Relationships: []
      }
      bba_sessions: {
        Row: {
          expires_at: string
          player_id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          player_id: string
          token_hash: string
        }
        Update: {
          expires_at?: string
          player_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "bba_sessions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "bba_players"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bba_buy_skin: { Args: { p_skin: string; p_token: string }; Returns: Json }
      bba_equip_skin: {
        Args: { p_skin: string; p_token: string }
        Returns: Json
      }
      bba_friend_request: {
        Args: { p_token: string; p_username: string }
        Returns: Json
      }
      bba_friend_respond: {
        Args: { p_accept: boolean; p_request: string; p_token: string }
        Returns: Json
      }
      bba_friends_list: { Args: { p_token: string }; Returns: Json }
      bba_join_queue: { Args: { p_token: string }; Returns: Json }
      bba_leave_queue: { Args: { p_token: string }; Returns: Json }
      bba_party_invite: {
        Args: { p_friend: string; p_token: string }
        Returns: Json
      }
      bba_party_leave: { Args: { p_token: string }; Returns: Json }
      bba_party_respond: {
        Args: { p_accept: boolean; p_invite: string; p_token: string }
        Returns: Json
      }
      bba_profile: { Args: { p_id: string }; Returns: Json }
      bba_queue_status: { Args: { p_token: string }; Returns: Json }
      bba_save_settings: {
        Args: { p_settings: Json; p_token: string }
        Returns: Json
      }
      login_bba_player: {
        Args: { p_password: string; p_username: string }
        Returns: Json
      }
      register_bba_player: {
        Args: { p_password: string; p_username: string }
        Returns: Json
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
