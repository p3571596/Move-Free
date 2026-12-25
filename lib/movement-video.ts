import type {Json} from './types';
export const MOVEMENT_BUCKET='patient-movement-private';
export const MOVEMENT_NOTICE='movement-synthetic-v1';
export const movementStatuses={awaiting_review:'Awaiting review',reviewed:'Reviewed',feedback_sent:'Feedback sent',additional_video_requested:'Another video requested',uploading:'Upload not submitted',processing:'Checking video file',rejected:'Video could not be accepted'};
export type MovementVideo={id:string;patient_id:string;patient_user_id:string;clinician_id:string;program_exercise_id:string;exercise_id:string;object_path:string;state:keyof typeof movementStatuses;prescription_snapshot:Json;question:string;camera_view:string;recorded_at:string|null;created_at:string;submitted_at:string|null;reviewed_at:string|null;reviewed_by:string|null;consent_version:string;consented_at:string;retention_state:string;mime_type:string;byte_size:number;duration_seconds:number;deletion_requested_at:string|null;media_status?:'pending'|'checking'|'clean'|'rejected';media_code?:string|null};
export type MovementReview={id:string;submission_id:string;clinician_id:string;observations:string;draft_feedback:string;updated_at:string};
export type MovementConfig={enabled:boolean;mode?:'synthetic'|'clinical';practice_name?:string;max_bytes:number;max_seconds:number;consent_version:string;notice:string};
export function movementFileError(file:{size:number;type:string},limit=25*1024*1024){
 if(!['video/mp4','video/webm','video/quicktime'].includes(file.type.split(';')[0]))return 'Choose an MP4, WebM or MOV video.';
 if(file.size<1||file.size>limit)return `Choose a video up to ${Math.floor(limit/1024/1024)} MB.`;
 return null;
}
