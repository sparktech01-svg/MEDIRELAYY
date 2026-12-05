export const DEMO_HMS_API_KEY =
  process.env.DEMO_HMS_API_KEY || "mr_demo_hms_live_2026_key";

export const DEMO_HMS_ENDPOINT_PATH = "/api/demo-hms/records";

export interface DemoHmsPatientPayload {
  medi_relay_id: string;
  full_name: string;
  date_of_birth: string;
  gender: "Male" | "Female" | "Other";
  mobile_number: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pin_code: string;
  blood_group: string;
  emergency_contact_name: string;
  emergency_contact_relation: string;
  emergency_contact_number: string;
  emergency_info: string;
  known_allergies: string;
  consultations: Array<{
    doctor_name: string;
    consultation_date: string;
    symptoms: string;
    diagnosis: string;
    observations: string;
    treatment_advice: string;
    follow_up_recommendation: string;
    next_appointment_date?: string;
  }>;
  lab_reports: Array<{
    test_name: string;
    laboratory_name: string;
    report_date: string;
    observations: string;
    verified_by: string;
    parameters: Array<{
      parameter_name: string;
      measured_value: string;
      unit: string;
      reference_range: string;
      abnormal_flag: "normal" | "high" | "low";
    }>;
  }>;
  prescriptions: Array<{
    doctor_name: string;
    prescription_date: string;
    notes: string;
    medicines: Array<{
      medicine_name: string;
      dosage: string;
      frequency: string;
      morning: boolean;
      afternoon: boolean;
      night: boolean;
      food_instruction: string;
      duration: string;
      instructions: string;
    }>;
  }>;
  imaging_reports: Array<{
    imaging_type: string;
    imaging_date: string;
    radiologist_name: string;
    report_text: string;
  }>;
}

export const DEMO_HMS_DATASET: {
  source_system: string;
  schema_version: string;
  patients: DemoHmsPatientPayload[];
} = {
  source_system: "MediRelay Demo HMS / LIMS Server v2.4",
  schema_version: "2026.1-FHIR-REST",
  patients: [
    {
      medi_relay_id: "MR-2051",
      full_name: "Meenakshi Sundaram",
      date_of_birth: "1982-08-19",
      gender: "Female",
      mobile_number: "9840123456",
      email: "meenakshi.sundaram@demo.hms",
      address: "14 Cathedral Road, Gopalapuram",
      city: "Chennai",
      state: "Tamil Nadu",
      pin_code: "600086",
      blood_group: "B+",
      emergency_contact_name: "Karthik Sundaram",
      emergency_contact_relation: "Spouse",
      emergency_contact_number: "9840123457",
      emergency_info: "Type 2 Diabetes Mellitus, Hypothyroidism",
      known_allergies: "Sulfa drugs",
      consultations: [
        {
          doctor_name: "Dr. Arvind Subramanian",
          consultation_date: "2026-11-24",
          symptoms: "Mild fatigue, increased thirst over 2 weeks",
          diagnosis: "Uncontrolled Type 2 Diabetes Mellitus (HbA1c 7.9%)",
          observations: "BP 128/82 mmHg, Pulse 76 bpm, BMI 25.4 kg/m2",
          treatment_advice: "Continue Metformin 500mg BD, add Glimepiride 1mg OD before breakfast, low-GI diet.",
          follow_up_recommendation: "Repeat HbA1c and Fasting Glucose after 90 days.",
          next_appointment_date: "2027-02-22",
        },
      ],
      lab_reports: [
        {
          test_name: "Glycated Hemoglobin (HbA1c) & Fasting Blood Sugar",
          laboratory_name: "Apollo Clinical Diagnostics (Synced HMS)",
          report_date: "2026-11-23",
          observations: "Sub-optimal glycemic control; correlation with clinical diet advised.",
          verified_by: "Dr. Shalini Rao, MD Pathology",
          parameters: [
            {
              parameter_name: "HbA1c",
              measured_value: "7.9",
              unit: "%",
              reference_range: "4.0 - 5.6",
              abnormal_flag: "high",
            },
            {
              parameter_name: "Fasting Plasma Glucose",
              measured_value: "154",
              unit: "mg/dL",
              reference_range: "70 - 100",
              abnormal_flag: "high",
            },
            {
              parameter_name: "TSH (Thyroid Stimulating Hormone)",
              measured_value: "3.1",
              unit: "mIU/L",
              reference_range: "0.4 - 4.2",
              abnormal_flag: "normal",
            },
          ],
        },
      ],
      prescriptions: [
        {
          doctor_name: "Dr. Arvind Subramanian",
          prescription_date: "2026-11-24",
          notes: "Take medications consistently with daily 30-min brisk walk.",
          medicines: [
            {
              medicine_name: "Metformin SR",
              dosage: "500 mg",
              frequency: "Twice daily",
              morning: true,
              afternoon: false,
              night: true,
              food_instruction: "After food",
              duration: "90 days",
              instructions: "Swallow whole, do not crush",
            },
            {
              medicine_name: "Thyronorm",
              dosage: "50 mcg",
              frequency: "Once daily",
              morning: true,
              afternoon: false,
              night: false,
              food_instruction: "Empty stomach",
              duration: "90 days",
              instructions: "Take 30 mins before breakfast",
            },
          ],
        },
      ],
      imaging_reports: [
        {
          imaging_type: "Abdominal Ultrasound (USG)",
          imaging_date: "2026-11-22",
          radiologist_name: "Dr. Nandini Iyer",
          report_text: "Grade 1 fatty infiltration of liver. Gallbladder, kidneys, and spleen appear normal.",
        },
      ],
    },
    {
      medi_relay_id: "MR-2052",
      full_name: "Rohan Deshmukh",
      date_of_birth: "1991-04-11",
      gender: "Male",
      mobile_number: "9820456789",
      email: "rohan.deshmukh@demo.hms",
      address: "302 Shivaji Nagar, FC Road",
      city: "Pune",
      state: "Maharashtra",
      pin_code: "411004",
      blood_group: "O+",
      emergency_contact_name: "Sneha Deshmukh",
      emergency_contact_relation: "Spouse",
      emergency_contact_number: "9820456780",
      emergency_info: "Mild seasonal asthma, borderline dyslipidemia",
      known_allergies: "Dust mites, Aspirin",
      consultations: [
        {
          doctor_name: "Dr. Rajesh Kulkarni",
          consultation_date: "2026-11-28",
          symptoms: "Annual executive cardiac screening, occasional breathlessness on exertion",
          diagnosis: "Borderline Hyperlipidemia, Normal Cardiac Stress Profile",
          observations: "BP 122/78 mmHg, SpO2 99% on room air, ECG normal sinus rhythm",
          treatment_advice: "Atorvastatin 10mg HS for 60 days, reduce saturated fat intake.",
          follow_up_recommendation: "Repeat Lipid Profile after 2 months.",
          next_appointment_date: "2027-01-28",
        },
      ],
      lab_reports: [
        {
          test_name: "Complete Lipid Profile & CBC",
          laboratory_name: "Sahyadri Reference Lab (Synced HMS)",
          report_date: "2026-11-27",
          observations: "LDL Cholesterol mildly elevated; Hemoglobin and WBC within normal limits.",
          verified_by: "Dr. Amitabh Joshi, MD",
          parameters: [
            {
              parameter_name: "Total Cholesterol",
              measured_value: "228",
              unit: "mg/dL",
              reference_range: "< 200",
              abnormal_flag: "high",
            },
            {
              parameter_name: "LDL Cholesterol",
              measured_value: "148",
              unit: "mg/dL",
              reference_range: "< 100",
              abnormal_flag: "high",
            },
            {
              parameter_name: "HDL Cholesterol",
              measured_value: "46",
              unit: "mg/dL",
              reference_range: "> 40",
              abnormal_flag: "normal",
            },
            {
              parameter_name: "Hemoglobin (Hb)",
              measured_value: "14.8",
              unit: "g/dL",
              reference_range: "13.0 - 17.0",
              abnormal_flag: "normal",
            },
          ],
        },
      ],
      prescriptions: [
        {
          doctor_name: "Dr. Rajesh Kulkarni",
          prescription_date: "2026-11-28",
          notes: "Avoid NSAIDs/Aspirin due to documented sensitivity.",
          medicines: [
            {
              medicine_name: "Atorvastatin",
              dosage: "10 mg",
              frequency: "Once at night",
              morning: false,
              afternoon: false,
              night: true,
              food_instruction: "After dinner",
              duration: "60 days",
              instructions: "Monitor for muscle soreness",
            },
          ],
        },
      ],
      imaging_reports: [
        {
          imaging_type: "Chest X-Ray PA View",
          imaging_date: "2026-11-27",
          radiologist_name: "Dr. Kavita Patwardhan",
          report_text: "Lung fields clear. Cardiothoracic ratio normal. No pleural effusion or consolidation.",
        },
      ],
    },
    {
      medi_relay_id: "MR-2053",
      full_name: "Fatima Begum",
      date_of_birth: "1974-12-03",
      gender: "Female",
      mobile_number: "9849011223",
      email: "fatima.begum@demo.hms",
      address: "8-2-293 Banjara Hills, Road No 12",
      city: "Hyderabad",
      state: "Telangana",
      pin_code: "500034",
      blood_group: "A+",
      emergency_contact_name: "Imran Ali",
      emergency_contact_relation: "Son",
      emergency_contact_number: "9849011224",
      emergency_info: "Essential Hypertension, mild Iron-deficiency anemia",
      known_allergies: "None",
      consultations: [
        {
          doctor_name: "Dr. Madhavi Reddy",
          consultation_date: "2026-12-01",
          symptoms: "Dizziness on standing, mild generalized weakness",
          diagnosis: "Iron Deficiency Anemia + Controlled Hypertension",
          observations: "BP 134/84 mmHg, Pallor +",
          treatment_advice: "Oral Iron + Folic acid supplementation once daily, continue Telmisartan 40mg OD.",
          follow_up_recommendation: "Repeat CBC in 4 weeks.",
          next_appointment_date: "2026-12-29",
        },
      ],
      lab_reports: [
        {
          test_name: "Complete Blood Count (CBC) & Serum Ferritin",
          laboratory_name: "Nizam Clinical Lab (Synced HMS)",
          report_date: "2026-11-30",
          observations: "Microcytic hypochromic picture consistent with iron deficiency.",
          verified_by: "Dr. Srinivas Rao",
          parameters: [
            {
              parameter_name: "Hemoglobin (Hb)",
              measured_value: "9.8",
              unit: "g/dL",
              reference_range: "12.0 - 15.5",
              abnormal_flag: "low",
            },
            {
              parameter_name: "Platelet Count",
              measured_value: "245000",
              unit: "cumm",
              reference_range: "150000 - 410000",
              abnormal_flag: "normal",
            },
            {
              parameter_name: "Serum Ferritin",
              measured_value: "11",
              unit: "ng/mL",
              reference_range: "15 - 150",
              abnormal_flag: "low",
            },
          ],
        },
      ],
      prescriptions: [
        {
          doctor_name: "Dr. Madhavi Reddy",
          prescription_date: "2026-12-01",
          notes: "Take iron tablet with citrus juice or water, avoid tea/coffee for 1 hour.",
          medicines: [
            {
              medicine_name: "Ferrous Ascorbate + Folic Acid",
              dosage: "100 mg / 1.5 mg",
              frequency: "Once daily",
              morning: false,
              afternoon: true,
              night: false,
              food_instruction: "After lunch",
              duration: "30 days",
              instructions: "Avoid taking with milk or calcium",
            },
            {
              medicine_name: "Telmisartan",
              dosage: "40 mg",
              frequency: "Once daily",
              morning: true,
              afternoon: false,
              night: false,
              food_instruction: "Before breakfast",
              duration: "60 days",
              instructions: "Monitor blood pressure weekly",
            },
          ],
        },
      ],
      imaging_reports: [],
    },
  ],
};
