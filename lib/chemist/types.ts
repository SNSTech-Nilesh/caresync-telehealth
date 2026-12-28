import type { Batch } from '@/lib/chemist/medicine';

export type RxState = 'WAITING' | 'PARTLY' | 'DONE';
export type PayMethod = 'CASH' | 'UPI' | 'CARD';

export interface StockItem {
  id: string;
  name: string;
  form: string;
  lowAt: number;
  batches: Batch[];
}

export interface RxRow {
  id: string;
  number: number;
  revision: number;
  issuedAt: string;
  patientName: string;
  phoneNumber: string;
  medicines: number;
  state: RxState;
}

export interface Bill {
  id: string;
  number: number;
  prescriptionNumber: number;
  patientName: string;
  soldBy: string;
  paymentMethod: PayMethod;
  total: number;
  cancelledAt: string | null;
  createdAt: string;
  items: { id: string; prescribedName: string; name: string; batchNo: string; expiry: string; quantity: number; amount: number }[];
}

export interface RxDetail {
  id: string;
  number: number;
  revision: number;
  issuedAt: string;
  state: RxState;
  closed: boolean;
  /** Bills already made for it. Sent back when selling, so two counters cannot give the same medicines twice. */
  seen: number;
  patientName: string;
  phoneNumber: string;
  dateOfBirth: string | null;
  gender: string | null;
  doctorName: string;
  items: {
    id: string;
    name: string;
    frequency: string;
    timing: string | null;
    duration: string | null;
    note: string | null;
    given: number;
    match: StockItem | null;
  }[];
  bills: Bill[];
}
