import type { SupabaseClient } from "@supabase/supabase-js";
import type { DoctorAvailabilityStatus, OpdPriorityType, OpdQueueStatus } from "@/types";

export const OPD_PREDICTOR_MODEL_VERSION = "historical-average-v1";

export interface PredictorRegistrationRow {
  id: string;
  patient_id: string;
  medi_relay_id: string;
  token_seq: number;
  token_number: string;
  priority_type: OpdPriorityType;
  queue_status: OpdQueueStatus;
  registered_at: string;
  consultation_started_at: string | null;
  last_notified_wait_minutes: number | null;
  approaching_notified: boolean;
}

export interface PredictorAvailability {
  availability_status: DoctorAvailabilityStatus;
  break_started_at?: string | null;
  break_expected_end_at?: string | null;
  break_duration_minutes?: number;
  manual_delay_minutes?: number;
  status_note?: string | null;
}

export interface DoctorPredictionInput {
  doctorName: string;
  hospitalName: string;
  departmentName: string;
  departmentDefaultAvg: number;
  availability: PredictorAvailability | null;
  registrations: PredictorRegistrationRow[];
  doctorHistoryDurations: number[];
  hourBucketDurations: number[];
  departmentHistoryDurations: number[];
  now?: Date;
  triggerReason: "registration" | "status_change" | "availability";
  triggeredRegistrationId?: string;
  eventKey?: string;
}

export interface PredictionUpdateItem {
  opd_registration_id: string;
  patients_ahead: number;
  doctor_avg_duration_minutes: number;
  prediction_basis: "doctor_history_average" | "department_fallback_average";
  current_consult_remaining_minutes: number;
  break_delay_minutes: number;
  emergency_delay_minutes: number;
  workload_factor: number;
  estimated_wait_minutes: number;
  estimated_consultation_at: string;
  model_version: string;
  new_last_notified_wait_minutes: number | null;
  approaching_notified: boolean | null;
}

export interface PendingOpdNotification {
  patient_id: string;
  medi_relay_id: string;
  opd_registration_id: string;
  dedup_key: string;
  title: string;
  body: string;
  is_urgent: boolean;
}

export interface DoctorPredictionOutput {
  modelVersion: string;
  isMlTrainedModel: false;
  predictionBasis: "doctor_history_average" | "department_fallback_average";
  doctorAvgDurationMinutes: number;
  effectivePerPatientMinutes: number;
  workloadFactor: number;
  currentConsultRemainingMinutes: number;
  breakDelayMinutes: number;
  updates: PredictionUpdateItem[];
  notifications: PendingOpdNotification[];
}

export interface OpdWaitTimeEstimator {
  readonly modelVersion: string;
  readonly isMlTrainedModel: boolean;
  estimateDoctorQueue(input: DoctorPredictionInput): DoctorPredictionOutput;
}

function mean(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max);
}

/**
 * Historical-Average + Live Queue Estimator (ML-Ready Strategy).
 * Explicitly computes doctor-wise wait times from:
 *   1. Doctor's historical consultation duration average (or department fallback if < 3 completed consults)
 *   2. Time-of-day workload pattern factor (bounded [0.85, 1.30])
 *   3. Elapsed progress of the patient currently `In Consultation`
 *   4. Doctor availability, scheduled/active breaks, and recorded queue delays
 *   5. Ordered waiting queue ahead of each patient (with emergency priority first)
 */
export class HistoricalAverageOpdEstimator implements OpdWaitTimeEstimator {
  readonly modelVersion = OPD_PREDICTOR_MODEL_VERSION;
  readonly isMlTrainedModel = false;

  estimateDoctorQueue(input: DoctorPredictionInput): DoctorPredictionOutput {
    const now = input.now || new Date();
    const validDocHist = input.doctorHistoryDurations.filter((d) => Number.isFinite(d) && d > 0);
    const validDeptHist = input.departmentHistoryDurations.filter((d) => Number.isFinite(d) && d > 0);
    const validHourHist = input.hourBucketDurations.filter((d) => Number.isFinite(d) && d > 0);

    // 1. Doctor-specific historical average or temporary department-level fallback
    let baseAvgMinutes = input.departmentDefaultAvg > 0 ? input.departmentDefaultAvg : 12;
    let predictionBasis: "doctor_history_average" | "department_fallback_average" =
      "department_fallback_average";

    if (validDocHist.length >= 3) {
      baseAvgMinutes = round2(mean(validDocHist));
      predictionBasis = "doctor_history_average";
    } else if (validDeptHist.length >= 1) {
      baseAvgMinutes = round2(mean(validDeptHist));
      predictionBasis = "department_fallback_average";
    }

    // 2. Time-of-day historical workload adjustment
    let workloadFactor = 1.0;
    if (validDocHist.length >= 3 && validHourHist.length >= 3 && baseAvgMinutes > 0) {
      workloadFactor = round2(clamp(mean(validHourHist) / baseAvgMinutes, 0.85, 1.3));
    }

    const effectivePerPatientMinutes = round2(Math.max(baseAvgMinutes * workloadFactor, 3));

    // 3. Current active consultation remaining time
    const inConsultation = input.registrations.find((r) => r.queue_status === "In Consultation");
    let currentConsultRemainingMinutes = 0;

    if (inConsultation?.consultation_started_at) {
      const startedMs = new Date(inConsultation.consultation_started_at).getTime();
      const elapsedMinutes = Math.max(0, (now.getTime() - startedMs) / 60000);
      if (elapsedMinutes < effectivePerPatientMinutes) {
        currentConsultRemainingMinutes = round1(Math.max(1, effectivePerPatientMinutes - elapsedMinutes));
      } else {
        // Past expected duration: keep realistic wrap-up tail rather than adding a full fresh duration
        currentConsultRemainingMinutes = round1(Math.min(5, Math.max(1.5, effectivePerPatientMinutes * 0.25)));
      }
    }

    // 4. Doctor availability, breaks, and manual queue delays
    const avail = input.availability;
    const availStatus: DoctorAvailabilityStatus = avail?.availability_status || "available";
    const manualDelay = Math.max(Number(avail?.manual_delay_minutes || 0), 0);
    const recordedBreakDur = Math.max(Number(avail?.break_duration_minutes || 0), 0);
    let breakDelayMinutes = manualDelay;

    if (availStatus === "on_break") {
      if (avail?.break_expected_end_at) {
        const endMs = new Date(avail.break_expected_end_at).getTime();
        const remainingBreak = Math.max(0, Math.ceil((endMs - now.getTime()) / 60000));
        breakDelayMinutes = remainingBreak + manualDelay;
      } else {
        breakDelayMinutes = Math.max(recordedBreakDur, 10) + manualDelay;
      }
    } else if (availStatus === "unavailable" || availStatus === "in_emergency") {
      breakDelayMinutes = Math.max(manualDelay, recordedBreakDur, 20);
    }

    // 5. Waiting queue ordering: emergency priority first, then FIFO token_seq
    const waitingQueue = input.registrations
      .filter((r) => r.queue_status === "Waiting")
      .sort((a, b) => {
        const pA = a.priority_type === "emergency" ? 0 : 1;
        const pB = b.priority_type === "emergency" ? 0 : 1;
        if (pA !== pB) return pA - pB;
        return a.token_seq - b.token_seq;
      });

    const updates: PredictionUpdateItem[] = [];
    const notifications: PendingOpdNotification[] = [];

    waitingQueue.forEach((reg, idx) => {
      const patientsAhead = idx;
      const emergencyWaitingAhead = waitingQueue
        .slice(0, idx)
        .filter((ahead) => ahead.priority_type === "emergency").length;
      const emergencyDelayMinutes = round1(emergencyWaitingAhead * effectivePerPatientMinutes);

      const estimatedWaitMinutes = round1(
        currentConsultRemainingMinutes +
          patientsAhead * effectivePerPatientMinutes +
          breakDelayMinutes
      );
      const estimatedConsultationAt = new Date(
        now.getTime() + estimatedWaitMinutes * 60000
      ).toISOString();

      let newLastNotifiedWait: number | null = reg.last_notified_wait_minutes;
      let newApproachingFlag: boolean | null = reg.approaching_notified;

      // Notification 1: OPD token generated
      if (input.triggerReason === "registration" && input.triggeredRegistrationId === reg.id) {
        newLastNotifiedWait = estimatedWaitMinutes;
        notifications.push({
          patient_id: reg.patient_id,
          medi_relay_id: reg.medi_relay_id,
          opd_registration_id: reg.id,
          dedup_key: `opd-created-${reg.id}`,
          title: `OPD Token ${reg.token_number} Generated`,
          body: `${input.hospitalName} • ${input.doctorName} (${input.departmentName}). Estimated wait: ~${Math.round(estimatedWaitMinutes)} min (${patientsAhead} ahead). Subject to hospital conditions.`,
          is_urgent: reg.priority_type === "emergency",
        });
      }

      // Notification 2: Turn approaching (next or <= 3 patients ahead)
      if (patientsAhead === 0 && !reg.approaching_notified) {
        newApproachingFlag = true;
        notifications.push({
          patient_id: reg.patient_id,
          medi_relay_id: reg.medi_relay_id,
          opd_registration_id: reg.id,
          dedup_key: `opd-next-${reg.id}`,
          title: `Your Turn is Next — Token ${reg.token_number}`,
          body: `Please proceed near ${input.doctorName}'s consultation room (${input.departmentName}).`,
          is_urgent: true,
        });
      } else if (patientsAhead > 0 && patientsAhead <= 3 && !reg.approaching_notified) {
        newApproachingFlag = true;
        notifications.push({
          patient_id: reg.patient_id,
          medi_relay_id: reg.medi_relay_id,
          opd_registration_id: reg.id,
          dedup_key: `opd-approach-3-${reg.id}`,
          title: `Turn Approaching — Token ${reg.token_number}`,
          body: `${patientsAhead} patient${patientsAhead === 1 ? "" : "s"} ahead for ${input.doctorName}. Estimated wait: ~${Math.round(estimatedWaitMinutes)} min.`,
          is_urgent: false,
        });
      }

      // Notification 3: Doctor unavailable / break / queue delayed
      if (
        input.triggerReason === "availability" &&
        (availStatus !== "available" || manualDelay > 0)
      ) {
        const reasonLabel =
          availStatus === "on_break"
            ? "is currently on a short break"
            : availStatus === "in_emergency"
            ? "is attending an emergency case"
            : availStatus === "unavailable"
            ? "is temporarily unavailable"
            : `has a recorded queue delay of ${manualDelay} min`;
        newLastNotifiedWait = estimatedWaitMinutes;
        notifications.push({
          patient_id: reg.patient_id,
          medi_relay_id: reg.medi_relay_id,
          opd_registration_id: reg.id,
          dedup_key: `opd-avail-${reg.id}-${input.eventKey || availStatus}`,
          title: `OPD Queue Delay — ${input.doctorName}`,
          body: `${input.doctorName} ${reasonLabel}. Updated wait for token ${reg.token_number}: ~${Math.round(estimatedWaitMinutes)} min.`,
          is_urgent: true,
        });
      } else if (
        reg.last_notified_wait_minutes !== null &&
        Math.abs(estimatedWaitMinutes - Number(reg.last_notified_wait_minutes)) >= 10
      ) {
        // Notification 4: Significant wait time shift (>= 10 min)
        newLastNotifiedWait = estimatedWaitMinutes;
        notifications.push({
          patient_id: reg.patient_id,
          medi_relay_id: reg.medi_relay_id,
          opd_registration_id: reg.id,
          dedup_key: `opd-shift-${reg.id}-${Math.round(estimatedWaitMinutes)}`,
          title: `Wait Time Updated — Token ${reg.token_number}`,
          body: `Updated estimated wait for ${input.doctorName}: ~${Math.round(estimatedWaitMinutes)} min (${patientsAhead} ahead).`,
          is_urgent: false,
        });
      }

      updates.push({
        opd_registration_id: reg.id,
        patients_ahead: patientsAhead,
        doctor_avg_duration_minutes: baseAvgMinutes,
        prediction_basis: predictionBasis,
        current_consult_remaining_minutes: currentConsultRemainingMinutes,
        break_delay_minutes: breakDelayMinutes,
        emergency_delay_minutes: emergencyDelayMinutes,
        workload_factor: workloadFactor,
        estimated_wait_minutes: estimatedWaitMinutes,
        estimated_consultation_at: estimatedConsultationAt,
        model_version: this.modelVersion,
        new_last_notified_wait_minutes: newLastNotifiedWait,
        approaching_notified: newApproachingFlag,
      });
    });

    return {
      modelVersion: this.modelVersion,
      isMlTrainedModel: this.isMlTrainedModel,
      predictionBasis,
      doctorAvgDurationMinutes: baseAvgMinutes,
      effectivePerPatientMinutes,
      workloadFactor,
      currentConsultRemainingMinutes,
      breakDelayMinutes,
      updates,
      notifications,
    };
  }
}

export const defaultOpdEstimator: OpdWaitTimeEstimator = new HistoricalAverageOpdEstimator();

/**
 * Fetches live doctor queue + historical consultation metrics from Supabase,
 * computes updated waiting times via `defaultOpdEstimator`, and persists
 * updates + snapshots + deduplicated notifications.
 */
export async function recalculateDoctorQueue(params: {
  supabase: SupabaseClient;
  doctorId: string;
  queueDate?: string;
  triggerReason: "registration" | "status_change" | "availability";
  triggeredRegistrationId?: string;
  eventKey?: string;
}): Promise<DoctorPredictionOutput | null> {
  const { supabase, doctorId, queueDate, triggerReason, triggeredRegistrationId, eventKey } = params;

  const { data, error } = await supabase.rpc("get_doctor_queue_prediction_inputs", {
    p_doctor_id: doctorId,
    p_queue_date: queueDate || new Date().toISOString().slice(0, 10),
  });

  if (error || !data?.ok) {
    return null;
  }

  const doctor = data.doctor as {
    id: string;
    name: string;
    hospital_id: string;
    hospital_name: string;
    department_name: string;
    department_default_avg: number;
  };

  const result = defaultOpdEstimator.estimateDoctorQueue({
    doctorName: doctor.name,
    hospitalName: doctor.hospital_name || doctor.hospital_id,
    departmentName: doctor.department_name,
    departmentDefaultAvg: Number(doctor.department_default_avg || 12),
    availability: (data.availability || null) as PredictorAvailability | null,
    registrations: (data.registrations || []) as PredictorRegistrationRow[],
    doctorHistoryDurations: (data.doctor_history || []).map(Number),
    hourBucketDurations: (data.hour_bucket_history || []).map(Number),
    departmentHistoryDurations: (data.department_history || []).map(Number),
    triggerReason,
    triggeredRegistrationId,
    eventKey,
  });

  await supabase.rpc("apply_doctor_queue_predictions", {
    p_doctor_id: doctor.id,
    p_hospital_id: doctor.hospital_id,
    p_updates: result.updates,
    p_notifications: result.notifications,
  });

  return result;
}
