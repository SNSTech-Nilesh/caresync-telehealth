/** Tests a doctor can ask for, shown in the dropdown on the visit screen. Anything else can be typed in. */
export const KNOWN_TESTS = [
  'Complete blood count (CBC)',
  'Blood sugar, fasting',
  'Blood sugar, after food',
  'HbA1c (3-month sugar)',
  'Lipid profile',
  'Liver function test (LFT)',
  'Kidney function test (KFT)',
  'Serum creatinine',
  'Blood urea',
  'Serum electrolytes',
  'Uric acid',
  'Thyroid profile (T3, T4, TSH)',
  'TSH',
  'Vitamin D (25-OH)',
  'Vitamin B12',
  'Serum ferritin',
  'Iron studies',
  'Urine routine',
  'Urine culture',
  'Stool routine',
  'C-reactive protein (CRP)',
  'ESR',
  'Dengue NS1 antigen',
  'Dengue IgG/IgM',
  'Malaria antigen',
  'Typhoid (widal)',
  'Blood culture',
  'Covid-19 RT-PCR',
  'Procalcitonin',
  'Chest X-ray',
  'X-ray, other',
  'Ultrasound abdomen',
  'Ultrasound pelvis',
  'Ultrasound thyroid',
  'CT scan',
  'MRI',
  'ECG',
  '2D echocardiogram',
  'Treadmill test (TMT)',
  'Spirometry (PFT)',
  'Pap smear',
  'Vision test',
] as const;

/** The tests are stored as one comma-separated line, as before. */
export const toTestList = (value: string) =>
  value
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

export const fromTestList = (list: string[]) => list.join(', ');
