/** The doctor's public profile, shared by the editor, the API and the patient site. */

export const ENTRY_KINDS = ['EDUCATION', 'EXPERIENCE', 'CERTIFICATE', 'AWARD', 'MEMBERSHIP', 'RESEARCH', 'ARTICLE'] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

export interface DoctorEntryView {
  id: string;
  kind: EntryKind;
  title: string;
  place: string | null;
  period: string | null;
  body: string | null;
  link: string | null;
  imageId: string | null;
  createdAt: string;
}

export interface DoctorPicture {
  id: string;
  caption: string | null;
}

export interface DoctorPageView {
  practisingSince: number | null;
  languages: string | null;
  treats: string | null;
  photoId: string | null;
  clinicPhotos: DoctorPicture[];
  entries: DoctorEntryView[];
}

export const EMPTY_PAGE: DoctorPageView = { practisingSince: null, languages: null, treats: null, photoId: null, clinicPhotos: [], entries: [] };

export const MAX_CLINIC_PHOTOS = 12;
export const imageUrl = (id: string) => `/api/images/${id}`;
export const lines = (text: string | null) => (text ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
