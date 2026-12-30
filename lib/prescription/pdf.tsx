import path from 'node:path';
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { addDays, ageFrom, formatDate } from '@/lib/clinic-time';
import { parseDoses, rxNumber } from '@/lib/prescription/frequency';

const dir = path.join(process.cwd(), 'lib/prescription/fonts');
const register = (family: string, subset: string) =>
  Font.register({
    family,
    fonts: ([400, 600] as const).map((fontWeight) => ({
      src: path.join(dir, `noto-sans-${subset}-${fontWeight}-normal.woff`),
      fontWeight,
    })),
  });
register('Noto', 'latin');
register('NotoExt', 'latin-ext');
register('NotoDeva', 'devanagari');
Font.registerHyphenationCallback((word) => [word]); // never split a medicine name

const INK = '#17201c';
const SOFT = '#55605b';
const GREEN = '#0f4a38';
const LINE = '#c9d1cd';

const s = StyleSheet.create({
  page: { paddingTop: 32, paddingHorizontal: 40, paddingBottom: 104, fontFamily: ['Noto', 'NotoExt', 'NotoDeva'], fontSize: 9.5, color: INK },
  // Not set on the page: react-pdf multiplies an inherited line height again in page numbers, which hides them.
  body: { fontSize: 9.5, lineHeight: 1.4 },
  head: { fontSize: 9.5, lineHeight: 1.4, flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 12, borderBottomWidth: 1.5, borderBottomColor: GREEN },
  headLeft: { width: 270 },
  headRight: { width: 220, alignItems: 'flex-end', textAlign: 'right' },
  doctor: { fontSize: 16, fontWeight: 600, color: GREEN, lineHeight: 1.25 },
  clinic: { fontSize: 11, fontWeight: 600, lineHeight: 1.4 },
  soft: { color: SOFT, fontSize: 8.5 },
  strip: { fontSize: 9.5, lineHeight: 1.4, flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 0.75, borderBottomColor: LINE },
  label: { color: SOFT, fontSize: 7.5, lineHeight: 1.3 },
  strong: { fontWeight: 600 },
  vitals: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 6, borderBottomWidth: 0.75, borderBottomColor: LINE },
  vital: { marginRight: 18, flexDirection: 'row' },
  section: { flexDirection: 'row', marginTop: 10 },
  sectionLabel: { width: 92, color: SOFT },
  sectionBody: { flex: 1 },
  rx: { fontSize: 18, fontWeight: 600, color: GREEN, marginTop: 14, marginBottom: 4, lineHeight: 1.2 },
  th: { flexDirection: 'row', borderTopWidth: 0.75, borderBottomWidth: 0.75, borderColor: INK, paddingVertical: 4, fontSize: 8, color: SOFT },
  tr: { flexDirection: 'row', borderBottomWidth: 0.75, borderBottomColor: LINE, paddingVertical: 6 },
  cNo: { width: 20 },
  cName: { flex: 1, paddingRight: 10 },
  cDose: { width: 40, textAlign: 'center' },
  cDoses: { width: 120, textAlign: 'center' },
  cTiming: { width: 78, paddingLeft: 10 },
  cDuration: { width: 62 },
  foot: { fontSize: 9.5, lineHeight: 1.4, position: 'absolute', left: 40, width: 515, top: 756, height: 58 },
  sign: { alignSelf: 'flex-end', width: 180, borderTopWidth: 0.75, borderTopColor: INK, paddingTop: 4, textAlign: 'center' },
  footRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, color: SOFT, fontSize: 7.5 },
});

interface Doctor {
  fullName: string;
  qualifications: string | null;
  registrationNumber: string | null;
  specialization: string;
  clinicName: string | null;
  clinicPhone: string | null;
  clinicAddress: string;
}
interface Item {
  name: string;
  frequency: string;
  timing: string | null;
  duration: string | null;
  note: string | null;
}
interface Base {
  number: number;
  status: string;
  revision: number;
  issuedAt: Date | null;
  items: Item[];
  doctor: Doctor;
}
export interface FullRx extends Base {
  complaints: string | null;
  diagnosis: string | null;
  investigations: string | null;
  advice: string | null;
  followUpDate: string | null;
  patient: { name: string; phoneNumber: string };
  appointment: {
    bookedForName: string | null;
    gender: string | null;
    dateOfBirth: string | null;
    tokenNumber: number | null;
    scheduledAt: Date;
    bloodPressure: string | null;
    heartRate: string | null;
    oxygenSaturation: string | null;
    bodyTemperature: string | null;
    respiratoryRate: string | null;
    height: string | null;
    weight: string | null;
  };
}
export interface MedicinesRx extends Base {
  appointment: { bookedForName: string | null };
}

function Letterhead({ d }: { d: Doctor }) {
  return (
    <View style={s.head} fixed>
      <View style={s.headLeft}>
        <Text style={s.doctor}>{d.fullName}</Text>
        {d.qualifications ? <Text>{d.qualifications}</Text> : null}
        <Text style={s.soft}>{d.specialization}</Text>
        {d.registrationNumber ? <Text style={s.soft}>Reg. no. {d.registrationNumber}</Text> : null}
      </View>
      <View style={s.headRight}>
        <Text style={s.clinic}>{d.clinicName || 'CareSync Clinic'}</Text>
        <Text style={s.soft}>{d.clinicAddress}</Text>
        {d.clinicPhone ? <Text style={s.soft}>{d.clinicPhone}</Text> : null}
      </View>
    </View>
  );
}

function Field({ label, value, width }: { label: string; value: string; width?: number }) {
  return (
    <View style={width ? { width, paddingRight: 8 } : { flex: 1, paddingRight: 8 }}>
      <Text style={s.label}>{label}</Text>
      <Text style={s.strong}>{value}</Text>
    </View>
  );
}

function Medicines({ items }: { items: Item[] }) {
  return (
    <View>
      <View style={s.th} fixed>
        <Text style={s.cNo}> </Text>
        <Text style={s.cName}>Medicine</Text>
        <Text style={s.cDose}>Morning</Text>
        <Text style={s.cDose}>Noon</Text>
        <Text style={s.cDose}>Night</Text>
        <Text style={s.cTiming}>When</Text>
        <Text style={s.cDuration}>For</Text>
      </View>
      {items.map((m, i) => {
        const doses = parseDoses(m.frequency);
        return (
          <View key={i} style={s.tr} wrap={false}>
            <Text style={s.cNo}>{i + 1}</Text>
            <View style={s.cName}>
              <Text style={s.strong}>{m.name}</Text>
              {m.note ? <Text style={s.soft}>{m.note}</Text> : null}
            </View>
            {doses ? (
              doses.map((n, k) => (
                <Text key={k} style={[s.cDose, n === '0' ? { color: SOFT } : s.strong]}>
                  {n === '0' ? '–' : n}
                </Text>
              ))
            ) : (
              <Text style={[s.cDoses, s.strong]}>{m.frequency}</Text>
            )}
            <Text style={s.cTiming}>{m.timing || ''}</Text>
            <Text style={s.cDuration}>{m.duration || ''}</Text>
          </View>
        );
      })}
    </View>
  );
}

function Footer({ rx, note }: { rx: Base; note: string }) {
  return (
    <View style={s.foot} fixed>
      <View style={s.sign}>
        <Text style={s.strong}>{rx.doctor.fullName}</Text>
        <Text style={s.soft}>Signature</Text>
      </View>
      <View style={s.footRow}>
        <Text>
          {rx.status === 'ISSUED' ? note : 'Draft, not valid for dispensing'}
          {rx.revision > 0 ? `  |  Revision ${rx.revision}, replaces earlier copies` : ''}
        </Text>
      </View>
    </View>
  );
}

function PageNumber() {
  return (
    <Text
      fixed
      style={{ position: 'absolute', top: 799, left: 455, width: 100, height: 14, textAlign: 'right', fontSize: 7.5, color: SOFT }}
      render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
    />
  );
}

function Section({ label, body }: { label: string; body: string | null }) {
  if (!body) return null;
  return (
    <View style={s.section}>
      <Text style={s.sectionLabel}>{label}</Text>
      <Text style={s.sectionBody}>{body}</Text>
    </View>
  );
}

const withUnit = (v: string, unit: string) => (/^[\d./\s]+$/.test(v) ? `${v} ${unit}` : v);

export function renderPrescriptionPdf(rx: FullRx): Promise<Buffer> {
  const a = rx.appointment;
  const on = rx.issuedAt ?? a.scheduledAt;
  const vitals = [
    ['BP', a.bloodPressure, 'mmHg'],
    ['Pulse', a.heartRate, 'bpm'],
    ['SpO2', a.oxygenSaturation, '%'],
    ['Temp', a.bodyTemperature, '°F'],
    ['Resp. rate', a.respiratoryRate, '/min'],
    ['Height', a.height, 'cm'],
    ['Weight', a.weight, 'kg'],
  ].filter((v): v is [string, string, string] => Boolean(v[1]));

  return renderToBuffer(
    <Document title={`Prescription ${rxNumber(rx.number)}`} author={rx.doctor.fullName}>
      <Page size="A4" style={s.page}>
        <Letterhead d={rx.doctor} />
        <View style={s.strip} fixed>
          <Field label="Patient" value={a.bookedForName || rx.patient.name} />
          <Field label="Age and sex" value={[ageFrom(a.dateOfBirth, on), a.gender].filter(Boolean).join(', ') || '–'} width={82} />
          <Field label="Mobile" value={rx.patient.phoneNumber.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2')} width={96} />
          <Field label="Date" value={formatDate(on)} width={74} />
          <Field label="Prescription no." value={rxNumber(rx.number)} width={76} />
        </View>
        <View style={s.body}>
        {vitals.length ? (
          <View style={s.vitals}>
            {vitals.map(([label, value, unit]) => (
              <View key={label} style={s.vital}>
                <Text style={{ color: SOFT }}>{label} </Text>
                <Text style={s.strong}>{withUnit(value, unit)}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <Section label="Complaints" body={rx.complaints} />
        <Section label="Diagnosis" body={rx.diagnosis} />
        {rx.items.length ? (
          <>
            <Text style={s.rx} minPresenceAhead={60}>
              Rx
            </Text>
            <Medicines items={rx.items} />
          </>
        ) : null}
        <Section label="Tests" body={rx.investigations} />
        <Section label="Advice" body={rx.advice} />
        <Section
          label="Next visit"
          body={rx.followUpDate ? formatDate(rx.followUpDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : null}
        />
        </View>
        <Footer rx={rx} note="Bring this prescription to your next visit" />
        <PageNumber />
      </Page>
    </Document>
  );
}

/** Chemist's copy: name, medicines and the prescriber. The input type has no clinical fields to leak. */
export function renderMedicinesPdf(rx: MedicinesRx): Promise<Buffer> {
  return renderToBuffer(
    <Document title={`Medicines ${rxNumber(rx.number)}`} author={rx.doctor.fullName}>
      <Page size="A4" style={s.page}>
        <Letterhead d={rx.doctor} />
        <View style={s.strip} fixed>
          <Field label="Patient" value={rx.appointment.bookedForName || '–'} />
          <Field label="Date" value={rx.issuedAt ? formatDate(rx.issuedAt) : '–'} width={90} />
          <Field label="Prescription no." value={rxNumber(rx.number)} width={90} />
        </View>
        <View style={s.body}>
        <Text style={s.rx}>Medicines</Text>
        <Medicines items={rx.items} />
        </View>
        <Footer rx={rx} note="Chemist copy, medicines only" />
        <PageNumber />
      </Page>
    </Document>
  );
}

const c = StyleSheet.create({
  title: { fontSize: 15, fontWeight: 600, color: GREEN, textAlign: 'center', marginTop: 26, marginBottom: 22 },
  para: { fontSize: 11, lineHeight: 1.7, marginBottom: 12 },
  sign: { alignSelf: 'flex-end', width: 200, marginTop: 70, borderTopWidth: 0.75, borderTopColor: INK, paddingTop: 4, textAlign: 'center' },
});

export interface CertificateInput {
  number: number;
  restFrom: string;
  restDays: number;
  reason: string | null;
  issuedAt: Date;
  patientName: string;
  /** e.g. "34 y, Female", or '' when not known */
  ageSex: string;
  examinedOn: Date;
  doctor: Doctor;
}

/** Medical certificate for a visit: on the doctor's letterhead, with the rest period and the doctor's signature line. */
export function renderCertificatePdf(cert: CertificateInput): Promise<Buffer> {
  const until = addDays(cert.restFrom, cert.restDays - 1);
  const long = { day: 'numeric', month: 'long', year: 'numeric' } as const;
  return renderToBuffer(
    <Document title={`Medical certificate ${cert.number}`} author={cert.doctor.fullName}>
      <Page size="A4" style={s.page}>
        <Letterhead d={cert.doctor} />
        <Text style={c.title}>Medical certificate</Text>
        <Text style={c.para}>
          This is to certify that {cert.patientName}
          {cert.ageSex ? `, ${cert.ageSex},` : ''} was examined by me on {formatDate(cert.examinedOn, long)}.
        </Text>
        <Text style={c.para}>
          I advise rest from {formatDate(cert.restFrom, long)} to {formatDate(until, long)}, a total of {cert.restDays}{' '}
          {cert.restDays === 1 ? 'day' : 'days'}.
        </Text>
        {cert.reason ? <Text style={c.para}>Remarks: {cert.reason}</Text> : null}
        <View style={c.sign}>
          <Text style={s.strong}>{cert.doctor.fullName}</Text>
          {cert.doctor.qualifications ? <Text style={s.soft}>{cert.doctor.qualifications}</Text> : null}
          {cert.doctor.registrationNumber ? <Text style={s.soft}>Reg. no. {cert.doctor.registrationNumber}</Text> : null}
          <Text style={s.soft}>Signature</Text>
        </View>
        <View style={s.foot} fixed>
          <Text style={s.footRow}>
            Certificate no. {cert.number}, issued on {formatDate(cert.issuedAt, long)}
          </Text>
        </View>
      </Page>
    </Document>
  );
}
