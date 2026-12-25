import type { Prescription } from "./prescription";
import type { EngineResult } from "./clinical-engine";

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Role = "clinician" | "patient" | "admin" | string;

export type Profile = {
  id: string;
  full_name?: string | null;
  role?: Role | null;
  email?: string | null;
  created_at?: string | null;
};

export type Patient = {
  id: string;
  profile_id?: string | null;
  patient_profile_id?: string | null;
  patient_invite_token_hash?: string | null;
  patient_invite_expires_at?: string | null;
  clinician_id?: string | null;
  display_name?: string | null;
  name?: string | null;
  full_name?: string | null;
  date_of_birth?: string | null;
  diagnosis?: string | null;
  primary_complaint?: string | null;
  current_focus?: string | null;
  goal?: string | null;
  primary_outcome?: string | null;
  baseline_value?: string | null;
  current_value?: string | null;
  target_value?: string | null;
  progress_percent?: number | null;
  status?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type CaseLifecycleEvent = { id: string; patient_id: string; episode_id: string; action: "discharge" | "reactivate"; reason: string; effective_date: string; program_plan: string; note: string; snapshot: Json; created_at: string };

export type Episode = {
  id: string;
  patient_id?: string | null;
  clinician_id?: string | null;
  title?: string | null;
  diagnosis?: string | null;
  body_region?: string | null;
  stage?: string | null;
  status?: string | null;
  clinical_summary?: string | null;
  start_date?: string | null;
  started_at?: string | null;
  updated_at?: string | null;
};

export type Goal = {
  id: string;
  patient_id?: string | null;
  episode_id?: string | null;
  title?: string | null;
  baseline_value?: number | string | null;
  target_value?: number | string | null;
  current_value?: number | string | null;
  progress_percent?: number | null;
  unit?: string | null;
  due_date?: string | null;
  status?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type Exercise = {
  id: string;
  clinician_id?: string | null;
  name?: string | null;
  body_region?: string | null;
  category?: string | null;
  tags?: string[] | null;
  normalized_name?: string | null;
  difficulty?: string | null;
  description?: string | null;
  instructions?: string | null;
  clinical_purpose?: string | null;
  patient_instructions?: string | null;
  default_dosage?: string | null;
  default_prescription?: Prescription | null;
  video_url?: string | null;
  is_active?: boolean | null;
};

export type HomeProgram = {
  progression_plan?: import("./progression").ProgressionPlan | null;
  progression_revision_id?: string | null;
  guided_order?: boolean;
  id: string;
  patient_id?: string | null;
  episode_id?: string | null;
  clinician_id?: string | null;
  title?: string | null;
  name?: string | null;
  patient_explanation?: string | null;
  status?: string | null;
  start_date?: string | null;
  assigned_at?: string | null;
  end_date?: string | null;
  notes?: string | null;
  updated_at?: string | null;
};

export type LegacyPrescription = {dosage_sets?: string | null; dosage_reps?: string | null; frequency?: string | null; review_required?: boolean; reviewed?: boolean};
export type ProgramChange = {id: string; patient_id: string; clinician_id: string; entity: string; operation: string; before_value: Json; after_value: Json; created_at: string};

export type HomeProgramExercise = {
  prerequisite_ids?: string[];
  client_key?: string;
  prescription?: Prescription | null;
  legacy_prescription?: LegacyPrescription | null;
  prescription_source?: string | null;
  patient_name?: string | null;
  patient_video_url?: string | null;
  video_overridden?: boolean;
  id: string;
  home_program_id?: string | null;
  exercise_id?: string | null;
  sets?: number | null;
  reps?: number | null;
  dosage_sets?: string | null;
  dosage_reps?: string | null;
  frequency?: string | null;
  notes?: string | null;
  category?: string | null;
  sort_order?: number | null;
  exercise?: Exercise | null;
};

export type DailyCheckin = {
  id: string;
  patient_id?: string | null;
  pain_score?: number | null;
  episode_id?: string | null;
  pain_location?: string | null;
  symptom_behavior?: string | null;
  function_direction?: "improving" | "stable" | "worsening" | "unsure" | null;
  symptom_direction?: "improving" | "unchanged" | "worsening" | null;
  activity_context?: string | null;
  aggravating_factors?: string | null;
  easing_factors?: string | null;
  energy_score?: number | null;
  confidence_score?: number | null;
  notes?: string | null;
  patient_comment?: string | null;
  checkin_date?: string | null;
  created_at?: string | null;
  client_submission_id?: string | null;
};

export type ProgressMetric = {
  id: string;
  patient_id?: string | null;
  episode_id?: string | null;
  metric_name?: string | null;
  value?: number | null;
  metric_value?: number | null;
  metric_text_value?: string | null;
  unit?: string | null;
  recorded_at?: string | null;
  measured_at?: string | null;
};

export type ClinicalDecision = {
  id: string;
  clinician_id?: string | null;
  patient_id?: string | null;
  episode_id?: string | null;
  decision?: string | null;
  decision_type?: string | null;
  rationale?: string | null;
  action_items?: string | null;
  created_at?: string | null;
};

export type CareMessage = {movement_submission_id?: string | null;id: string; patient_id: string; author_id: string; body: string; program_id: string | null; kind: "patient_message" | "clinician_message" | "approved_guidance"; created_at: string};

export type EngineReviewRecord = {
  id: string; patient_id: string; clinician_id: string; engine_version: string;
  engine_result: EngineResult; source_snapshot: Json; program_snapshot: Json;
  disposition: "accepted" | "modified" | "rejected" | "not_evaluated";
  disagreement_reason: string | null; clinician_modification: string | null; created_at: string;
};
export type EngineAnalytics = {
  reviews: number; accepted: number; modified: number; rejected: number; notEvaluated: number;
  withSubsequentResponse: number;
  rules: Array<{rule: string; reviews: number; accepted: number; modified: number; rejected: number}>;
};

export type VisitNote = {
  id: string;
  patient_id?: string | null;
  episode_id?: string | null;
  summary?: string | null;
  plan?: string | null;
  created_at?: string | null;
};

export type Barrier = {
  id: string;
  episode_id?: string | null;
  patient_id?: string | null;
  type?: string | null;
  description?: string | null;
  status?: string | null;
  created_at?: string | null;
};

export type Feedback = {
  id?: string;
  user_id?: string | null;
  page?: string | null;
  sentiment?: string | null;
  message?: string | null;
  created_at?: string | null;
};

export type ExerciseAdherenceLog = {
  actual_reps_by_set?: number[] | null;
  scheduled_date?: string | null;
  progression_revision_id?: string | null;
  day_template_id?: string | null;
  actual_dose?: Prescription | null;
  activity_source?: 'individual_confirmation' | 'legacy_report' | 'explicit_nonperformance';
  id: string;
  patient_id?: string | null;
  home_program_id?: string | null;
  home_program_exercise_id?: string | null;
  session_id?: string | null;
  completed?: boolean | null;
  completion_status?: string | null;
  difficulty?: string | null;
  performed_at?: string | null;
  difficulty_reason?: string | null;
  difficulty_explanation?: string | null;
  prescription_snapshot?: Json | null;
  feedback_provenance?: {source: "PATIENT_REPORTED" | "CLINICIAN_RECORDED"; recorded_by: string; recorded_at: string} | null;
  completion_reason?: string | null;
  symptom_response?: string | null;
  symptom_recovery?: string | null;
  pain_before?: number | null;
  pain_during?: number | null;
  pain_after?: number | null;
  actual_sets?: number | null;
  actual_reps?: number | null;
  actual_duration_minutes?: number | null;
  client_submission_id?: string | null;
  notes?: string | null;
  created_at?: string | null;
};

export type AnalyticsEventName =
  | "patient_review_opened"
  | "program_created"
  | "program_updated"
  | "patient_checkin_submitted"
  | "exercise_session_submitted";

export type AnalyticsEvent = {
  id: number;
  event_name: AnalyticsEventName;
  actor_id?: string | null;
  patient_id?: string | null;
  home_program_id?: string | null;
  duration_ms?: number | null;
  client_event_id?: string | null;
  occurred_at?: string | null;
  created_at?: string | null;
};

export type FounderAnalytics = {
  rangeDays: number;
  generatedAt: string;
  summary: {
    activeClinicians: number;
    activePatients: number;
    programsAssigned: number;
    exerciseSessions: number;
    exerciseAdherencePercent: number | null;
    checkinCompletionPercent: number | null;
    averageHoursBetweenCheckins: number | null;
  };
  painTrend: AnalyticsTrendSummary;
  confidenceTrend: AnalyticsTrendSummary;
  dailyTrends: Array<{
    date: string;
    pain: number | null;
    confidence: number | null;
    checkins: number;
  }>;
  workflowTimings: Array<{
    eventName: AnalyticsEventName;
    eventCount: number;
    averageSeconds: number | null;
    medianSeconds: number | null;
  }>;
  recentActivity: Array<{
    kind: "workflow" | "checkin" | "exercise" | "program";
    label: AnalyticsEventName | "program_assigned";
    occurredAt: string;
  }>;
};

type AnalyticsTrendSummary = {
  recent: number | null;
  previous: number | null;
  change: number | null;
};

export type PatientFollowup = { id: string; patient_id: string; episode_id: string; home_program_id: string; kind: "inactivity" | "response"; questions: string[]; status: "pending" | "answered" | "cancelled"; reason: string; created_at: string; answered_at: string | null; answers: Record<string,string> | null; escalated_at: string | null };
export type FollowupState = {home_program_id: string; patient_id: string; episode_id: string; state: string; reason: string; missing: string[]; evaluated_at: string; last_activity_at: string | null};

export type Database = {
  public: {
    Tables: {
      movement_video_submissions: Table<import("./movement-video").MovementVideo>;
      movement_video_reviews: Table<import("./movement-video").MovementReview>;
      patient_exercise_sessions: Table<import('./exercise-session').ExerciseSession>;
      clinician_video_generation_jobs: Table<import("./generated-video").GeneratedVideoJob & {owner_id:string;provider_operation:Json|null}>;
      clinician_ai_exercise_drafts: Table<{id:string;owner_id:string;status:string;original_content:Json|null;reviewed_content:Json|null;model:string|null;limitations:string[];error_code:string|null;created_at:string}>;
      exercise_video_assets: Table<ExerciseVideoAsset>;
      engine_program_changes: Table<ProgramChange>;
      patient_followups: Table<PatientFollowup>;
      patient_followup_state: Table<FollowupState>;
      case_lifecycle_events: Table<CaseLifecycleEvent>;
      profiles: Table<Profile>;
      patients: Table<Patient>;
      episodes: Table<Episode>;
      goals: Table<Goal>;
      exercises: Table<Exercise>;
      home_programs: Table<HomeProgram>;
      program_progression_revisions: Table<{id:string;home_program_id:string;document:import("./progression").ProgressionPlan|null;approved:boolean;created_at:string;recorded_by:string;source_program_version:string}>;
      home_program_exercises: Table<HomeProgramExercise>;
      exercise_adherence_logs: Table<ExerciseAdherenceLog>;
      daily_checkins: Table<DailyCheckin>;
      progress_metrics: Table<ProgressMetric>;
      clinical_decisions: Table<ClinicalDecision>;
      clinical_engine_reviews: Table<EngineReviewRecord>;
      care_messages: Table<CareMessage>;
      visit_notes: Table<VisitNote>;
      barriers: Table<Barrier>;
      feedback: Table<Feedback>;
      analytics_events: Table<AnalyticsEvent>;
    };
    Views: Record<string, never>;
    Functions: {
      authorize_movement_playback: {Args:{p_id:string};Returns:boolean};
      register_movement_scanner: {Args:{p_secret:string;p_snapshot:string;p_built_at:string};Returns:undefined};
      claim_movement_media: {Args:{p_id:string;p_secret:string};Returns:Json};
      finish_movement_media: {Args:{p_id:string;p_secret:string;p_lease:string;p_result:Json};Returns:undefined};
      movement_video_config: {Args:{p_patient:string};Returns:Json};
      begin_movement_video: {Args:{p_id:string;p_patient:string;p_assignment:string;p_mime:string;p_bytes:number;p_duration:number;p_question:string;p_view:string;p_consent:string;p_session?:string};Returns:string};
      submit_movement_video: {Args:{p_id:string};Returns:undefined};
      request_movement_deletion: {Args:{p_id:string};Returns:undefined};
      review_movement_video: {Args:{p_id:string;p_request:string;p_action:string;p_observations:string;p_feedback:string};Returns:undefined};
      save_progression_plan: {Args: {p_program:string;p_expected:string|null;p_plan:Json;p_approve:boolean};Returns:string};
      set_program_sequence: { Args: {p_program: string; p_expected: string | null; p_guided: boolean; p_dependencies: Json}; Returns: undefined };
      confirm_patient_exercise: { Args: {p_session: string; p_exercise: string; p_feedback: Json}; Returns: string };
      begin_video_generation:{Args:{p_id:string;p_movement:string};Returns:string};
      review_generated_video:{Args:{p_id:string;p_content:Json;p_checks:Json};Returns:undefined};
      assign_generated_video:{Args:{p_job:string;p_asset:string};Returns:undefined};
      attach_reviewed_ai_demonstration: {Args:{p_asset:string;p_draft:string};Returns:undefined};
      begin_clinician_ai_draft: {Args:{p_self_demonstration:boolean};Returns:string};
      review_clinician_ai_draft: {Args:{p_id:string;p_content:Json};Returns:undefined};
      pilot_feature_enabled: {Args: {p_feature:string}; Returns:boolean};
      finish_exercise_video: {Args:{p_id:string}; Returns:undefined};
      approve_exercise_video: {Args:{p_id:string;p_title:string;p_instructions:string;p_cues:string}; Returns:undefined};
      withdraw_exercise_video: {Args:{p_id:string}; Returns:undefined};
      get_prescription_analytics: {Args: {p_days?: number}; Returns: {changes: number; numericChanges: number; notesChanges: number}};
      save_structured_program: {Args: {p_patient: string; p_program: string | null; p_expected: string | null; p_items: Json}; Returns: string};
      answer_patient_followup: {Args: {p_id:string; p_answers:Json}; Returns: undefined};
      transition_case: { Args: {p_patient_id: string; p_episode_id: string; p_action: string; p_reason: string; p_date: string; p_program_plan: string; p_note: string}; Returns: string };
      manage_patient_email_invitation: { Args: { p_patient_id: string; p_email: string; p_action: string }; Returns: { status: string; email?: string; phone?: string; method?: string; errorCode?: string; retryAt?: string } };
      create_patient_invite: { Args: { p_patient_id: string }; Returns: string };
      finish_recovered_patient_setup: { Args: Record<string, never>; Returns: string };
      claim_patient_invite: { Args: { p_token: string }; Returns: string };
      publish_care_guidance: {Args: {p_patient_id: string; p_program_id: string; p_expected_version: string; p_body: string; p_message_id: string}; Returns: string};
      record_engine_review: { Args: {p_id: string; p_patient_id: string; p_episode_id: string; p_decision: string; p_rationale: string; p_engine: Json; p_source: Json; p_disposition: string; p_disagreement: string; p_modification: string}; Returns: undefined };
      get_engine_pilot_analytics: {Args: {p_days?: number}; Returns: EngineAnalytics};
      get_founder_analytics: { Args: { p_days?: number }; Returns: FounderAnalytics };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

type Table<Row> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: never[];
};

export type ClinicianSnapshot = {
  followupStates?: FollowupState[];
  profile: Profile | null;
  patients: Patient[];
  episodes: Episode[];
  goals: Goal[];
  programs: HomeProgram[];
  adherenceLogs: ExerciseAdherenceLog[];
  recentCheckins: DailyCheckin[];
  openDecisions: ClinicalDecision[];
};

export type PatientWorkspace = {
  prescriptionChanges?: ProgramChange[];
  followups?: PatientFollowup[];
  followupStates?: FollowupState[];
  patient: Patient | null;
  episode: Episode | null;
  goals: Goal[];
  checkins: DailyCheckin[];
  progressMetrics: ProgressMetric[];
  decision: ClinicalDecision | null;
  visitNote: VisitNote | null;
  barriers: Barrier[];
  program: HomeProgram | null;
  programExercises: HomeProgramExercise[];
  adherenceLogs: ExerciseAdherenceLog[];
};

export type ExerciseVideoAsset = {
  generated_job_id?: string|null;
  id: string; patient_id: string; program_exercise_id: string; owner_id: string;
  kind: "demonstration" | "performance";
  state: "uploading" | "ready" | "approved" | "withdrawn";
  object_path: string; mime_type: string; byte_size: number;
  title: string; instructions: string; cues: string;
  consented_at: string | null; consent_notice_version: string | null;
  approved_by: string | null; approved_at: string | null; created_at: string;
};
