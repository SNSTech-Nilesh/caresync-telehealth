/** Shapes and labels shared by the lab screens and their APIs. */

/** A test moves forward through these stages. Reports arrive by upload, which sets REPORTED. */
export const STAGES = ['SENT', 'COLLECTED', 'PROCESSING', 'REPORTED'] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  SENT: 'To collect',
  COLLECTED: 'Sample taken',
  PROCESSING: 'In the lab',
  REPORTED: 'Reported',
};

/** The stage a lab may move a test to next. Reporting is not a button: it is the report upload. */
export const NEXT_STAGE: Partial<Record<Stage, Stage>> = {
  SENT: 'COLLECTED',
  COLLECTED: 'PROCESSING',
};

export interface LabOrderRow {
  id: string;
  testName: string;
  status: Stage;
  sentAt: string;
  dueAt: string | null;
  sampleCollectedAt: string | null;
  processingAt: string | null;
  reportedAt: string | null;
  reportName: string | null;
  price: number | null;
  indication: string | null;
  doctorPhone: string | null;
  labNote: string | null;
  prescription: {
    number: number;
    issuedAt: string | null;
    doctor: { fullName: string };
    patient: { id: string; name: string };
    appointment: { bookedForName: string | null; dateOfBirth: string | null; gender: string | null; scheduledAt: string };
  };
}

export interface LabTestRow {
  id: string;
  testName: string;
  price: number | null;
  turnaroundHours: number | null;
}
