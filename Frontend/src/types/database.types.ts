export type AppRole =
  | "internship_student"
  | "graduating_student"
  | "alumni"
  | "admin"
  | "super_admin";

export type VerificationStatus = "pending" | "verified" | "rejected" | "disabled";
export type VerificationDocumentType = "study_load" | "transcript_of_records";
export type CompanyStatus = "pending" | "active" | "inactive";
export type JobStatus = "draft" | "published" | "closed";
export type ApplicationStatus =
  | "submitted"
  | "reviewing"
  | "interview"
  | "rejected"
  | "offered"
  | "withdrawn";

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "12";
  };
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          role: AppRole;
          verification_status: VerificationStatus;
          full_name: string;
          campus: string;
          course: string | null;
          graduation_year: number | null;
          preferences: Record<string, unknown>;
          privacy_consent_at: string;
          rejection_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          role: AppRole;
          verification_status?: VerificationStatus;
          full_name: string;
          campus: string;
          course?: string | null;
          graduation_year?: number | null;
          preferences?: Record<string, unknown>;
          privacy_consent_at: string;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          full_name?: string;
          campus?: string;
          course?: string | null;
          graduation_year?: number | null;
          preferences?: Record<string, unknown>;
        };
        Relationships: [];
      };
      verification_documents: {
        Row: {
          id: string;
          user_id: string;
          document_type: VerificationDocumentType;
          storage_path: string;
          submitted_at: string;
          reviewed_at: string | null;
          reviewer_id: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          document_type: VerificationDocumentType;
          storage_path: string;
          submitted_at?: string;
          reviewed_at?: string | null;
          reviewer_id?: string | null;
        };
        Update: {
          reviewed_at?: string | null;
          reviewer_id?: string | null;
        };
        Relationships: [];
      };
      companies: {
        Row: {
          id: string;
          name: string;
          logo_url: string | null;
          description: string | null;
          location: string | null;
          campus_areas: string[];
          industry: string | null;
          contact_email: string | null;
          partnership_status: CompanyStatus;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          logo_url?: string | null;
          description?: string | null;
          location?: string | null;
          campus_areas?: string[];
          industry?: string | null;
          contact_email?: string | null;
          partnership_status?: CompanyStatus;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          logo_url?: string | null;
          description?: string | null;
          location?: string | null;
          campus_areas?: string[];
          industry?: string | null;
          contact_email?: string | null;
          partnership_status?: CompanyStatus;
        };
        Relationships: [];
      };
      job_postings: {
        Row: {
          id: string;
          company_id: string;
          title: string;
          description: string;
          role_type: "internship" | "graduate" | "job";
          location: string | null;
          campus_areas: string[];
          slots: number | null;
          deadline: string | null;
          status: JobStatus;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          title: string;
          description: string;
          role_type: "internship" | "graduate" | "job";
          location?: string | null;
          campus_areas?: string[];
          slots?: number | null;
          deadline?: string | null;
          status?: JobStatus;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          company_id?: string;
          title?: string;
          description?: string;
          role_type?: "internship" | "graduate" | "job";
          location?: string | null;
          campus_areas?: string[];
          slots?: number | null;
          deadline?: string | null;
          status?: JobStatus;
        };
        Relationships: [];
      };
      job_required_skills: {
        Row: {
          job_posting_id: string;
          skill: string;
        };
        Insert: {
          job_posting_id: string;
          skill: string;
        };
        Update: {
          skill?: string;
        };
        Relationships: [];
      };
      user_skills: {
        Row: {
          user_id: string;
          skill: string;
          proficiency: string | null;
        };
        Insert: {
          user_id: string;
          skill: string;
          proficiency?: string | null;
        };
        Update: {
          proficiency?: string | null;
        };
        Relationships: [];
      };
      resumes: {
        Row: {
          id: string;
          user_id: string;
          storage_path: string;
          file_name: string;
          uploaded_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          storage_path: string;
          file_name: string;
          uploaded_at?: string;
        };
        Update: {
          file_name?: string;
        };
        Relationships: [];
      };
      resume_analyses: {
        Row: {
          id: string;
          user_id: string;
          resume_id: string;
          job_posting_id: string | null;
          match_percentage: number | null;
          matching_skills: string[];
          missing_skills: string[];
          suggestions: string[];
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          resume_id: string;
          job_posting_id?: string | null;
          match_percentage?: number | null;
          matching_skills?: string[];
          missing_skills?: string[];
          suggestions?: string[];
          created_at?: string;
        };
        Update: {
          match_percentage?: number | null;
        };
        Relationships: [];
      };
      saved_jobs: {
        Row: {
          user_id: string;
          job_posting_id: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          job_posting_id: string;
          created_at?: string;
        };
        Update: {
          created_at?: string;
        };
        Relationships: [];
      };
      applications: {
        Row: {
          id: string;
          user_id: string;
          job_posting_id: string;
          resume_id: string | null;
          status: ApplicationStatus;
          cover_letter: string | null;
          applied_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          job_posting_id: string;
          resume_id?: string | null;
          status?: ApplicationStatus;
          cover_letter?: string | null;
          applied_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: ApplicationStatus;
          cover_letter?: string | null;
        };
        Relationships: [];
      };
      chat_messages: {
        Row: {
          id: string;
          user_id: string;
          conversation_id: string;
          sender: "user" | "assistant";
          content: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          conversation_id?: string;
          sender: "user" | "assistant";
          content: string;
          created_at?: string;
        };
        Update: {
          content?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          kind: string;
          title: string;
          body: string;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          kind: string;
          title: string;
          body: string;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          read_at?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      review_verification: {
        Args: {
          p_user_id: string;
          p_approved: boolean;
          p_reason?: string | null;
        };
        Returns: undefined;
      };
      promote_to_admin: {
        Args: {
          p_user_id: string;
        };
        Returns: undefined;
      };
      set_admin_status: {
        Args: {
          p_user_id: string;
          p_enabled: boolean;
        };
        Returns: undefined;
      };
    };
    Enums: {
      app_role: AppRole;
      verification_status: VerificationStatus;
      company_status: CompanyStatus;
      job_status: JobStatus;
      application_status: ApplicationStatus;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
