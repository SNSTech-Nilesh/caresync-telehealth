import '@/lib/prescription/pdf'; // registers the fonts
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import type { ChemistShop, Prisma } from '@prisma/client';
import { formatDate, formatTime } from '@/lib/clinic-time';
import { expiryText } from '@/lib/chemist/medicine';
import { rxNumber } from '@/lib/prescription/frequency';

const SOFT = '#55605b';
const LINE = '#c9d1cd';
const s = StyleSheet.create({
  page: { padding: 28, fontFamily: ['Noto', 'NotoExt', 'NotoDeva'], fontSize: 9, color: '#17201c' },
  body: { fontSize: 9, lineHeight: 1.4 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  shop: { fontSize: 14, fontWeight: 600, lineHeight: 1.3 },
  soft: { color: SOFT, fontSize: 8 },
  strong: { fontWeight: 600 },
  meta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingVertical: 7, borderTopWidth: 1, borderBottomWidth: 0.75, borderColor: '#17201c' },
  tr: { flexDirection: 'row', paddingVertical: 5, borderBottomWidth: 0.75, borderBottomColor: LINE },
  name: { flex: 1, paddingRight: 8 },
  batch: { width: 66 },
  exp: { width: 48 },
  qty: { width: 32, textAlign: 'right' },
  amount: { width: 58, textAlign: 'right' },
});
const METHOD: Record<string, string> = { CASH: 'cash', UPI: 'UPI', CARD: 'card' };
const rupees = (paise: number) => (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function renderBillPdf(bill: Prisma.SaleGetPayload<{ include: { items: true } }>, shop: ChemistShop | null): Promise<Buffer> {
  return renderToBuffer(
    <Document title={`Bill ${bill.number}`}>
      <Page size="A5" style={s.page}>
        <View style={s.body}>
          <Text style={s.shop}>{shop?.name ?? 'Chemist bill'}</Text>
          {shop?.address ? <Text style={s.soft}>{shop.address}</Text> : null}
          {shop?.phone ? <Text style={s.soft}>{shop.phone}</Text> : null}
          {shop?.licenceNumber ? <Text style={s.soft}>Drug licence no. {shop.licenceNumber}</Text> : null}
          {shop?.gstin ? <Text style={s.soft}>GSTIN {shop.gstin}</Text> : null}
          <View style={s.meta}>
            <View>
              <Text style={s.strong}>{bill.patientName}</Text>
              <Text style={s.soft}>
                {rxNumber(bill.prescriptionNumber)}, {bill.doctorName}
              </Text>
            </View>
            <View style={{ textAlign: 'right' }}>
              <Text style={s.strong}>Bill no. {bill.number}</Text>
              <Text style={s.soft}>
                {formatDate(bill.createdAt)}, {formatTime(bill.createdAt)}
              </Text>
            </View>
          </View>
          {bill.cancelledAt ? <Text style={[s.strong, { color: '#a3261f', marginTop: 8 }]}>Cancelled on {formatDate(bill.cancelledAt)}</Text> : null}
          <View style={[s.tr, s.soft]} fixed>
            <Text style={s.name}>Medicine</Text>
            <Text style={s.batch}>Batch</Text>
            <Text style={s.exp}>Expiry</Text>
            <Text style={s.qty}>Qty</Text>
            <Text style={s.amount}>₹</Text>
          </View>
          {bill.items.map((i) => (
            <View key={i.id} style={s.tr} wrap={false}>
              <Text style={[s.name, s.strong]}>{i.name}</Text>
              <Text style={s.batch}>{i.batchNo}</Text>
              <Text style={s.exp}>{expiryText(i.expiry)}</Text>
              <Text style={s.qty}>{i.quantity}</Text>
              <Text style={s.amount}>{rupees(i.amount)}</Text>
            </View>
          ))}
          <View style={[s.row, { marginTop: 8 }]} wrap={false}>
            <Text style={s.soft}>
              MRP, including all taxes. {bill.cancelledAt ? '' : `Paid by ${METHOD[bill.paymentMethod] ?? bill.paymentMethod}. `}Billed by {bill.soldBy}
            </Text>
            <Text style={[s.strong, { fontSize: 12 }]}>₹{rupees(bill.total)}</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}
