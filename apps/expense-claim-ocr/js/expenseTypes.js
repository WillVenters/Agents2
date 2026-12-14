// Expense types, extra fields and nominal codes for LSE oneFinance expense lines.
//
// Source: LSE Finance Division, "Making an Expense Claim – Full Guide",
// last updated 3 December 2019 (pp. 10–19, 47–54). Codes are included only
// where the guide shows them. Where it does not, `nominal` is null and the
// claimant must pick the code from the live oneFinance drop-down.
// Screens and codes may have changed since 2019: always check the live system.

export const EXPENSE_TYPES = {
  PUBLIC_TRANSPORT: {
    label: 'Travel – Public Transport',
    pages: '11–15',
    nominal: { home: '33017', overseas: '33018' },
    nominalLabel: 'Other Travel',
    extras: ['from', 'to', 'miles', 'modeOfTravel', 'classOfTravel'],
    claimantMust: [],
    keywords: [
      'rail', 'railway', 'train', 'trainline', 'lner', 'avanti', 'gwr', 'great western',
      'southern', 'thameslink', 'southeastern', 'c2c', 'greater anglia', 'crosscountry',
      'northern', 'scotrail', 'transpennine', 'chiltern', 'eurostar', 'tfl', 'transport for london',
      'oyster', 'underground', 'tube', 'national express', 'megabus', 'coach', 'bus', 'ferry',
      'heathrow express', 'gatwick express', 'sncf', 'deutsche bahn', 'db bahn', 'trenitalia',
      'renfe', 'amtrak', 'single', 'return', 'off-peak', 'anytime', 'railcard', 'standard class',
    ],
  },
  ACCOMMODATION: {
    label: 'Accommodation',
    pages: '16–17',
    nominal: { home: '33001', overseas: null },
    nominalLabel: 'Accommodation',
    extras: ['conference', 'location', 'checkIn', 'checkOut', 'nights'],
    claimantMust: ['conference'],
    keywords: [
      'hotel', 'inn', 'premier inn', 'travelodge', 'hilton', 'marriott', 'holiday inn', 'ibis',
      'novotel', 'radisson', 'hyatt', 'accor', 'booking.com', 'airbnb', 'expedia', 'hostel',
      'guest house', 'b&b', 'room', 'night', 'nights', 'check-in', 'check in', 'check-out',
      'arrival', 'departure', 'folio', 'lodging', 'accommodation', 'room charge',
    ],
  },
  SUBSISTENCE: {
    label: 'Subsistence',
    pages: '18–19',
    nominal: { home: '33015', overseas: null },
    nominalLabel: 'Meals',
    extras: [],
    claimantMust: [],
    keywords: [
      'restaurant', 'cafe', 'café', 'coffee', 'pret', 'costa', 'starbucks', 'caffe nero', 'greggs',
      'wasabi', 'itsu', 'leon', 'nando', 'pizza', 'bistro', 'brasserie', 'pub', 'bar', 'kitchen',
      'grill', 'lunch', 'dinner', 'breakfast', 'meal', 'sandwich', 'food', 'eat in', 'take away',
      'takeaway', 'service charge', 'gratuity', 'waiter',
      'm&s simply food', 'wh smith', 'whsmith', 'boots meal deal',
    ],
  },
  CONFERENCE: {
    label: 'Conference Attendance',
    pages: '47',
    nominal: { home: '31101', overseas: null },
    nominalLabel: 'Conference Attendance',
    extras: [],
    claimantMust: [],
    keywords: [
      'conference', 'registration', 'symposium', 'workshop', 'congress', 'summit', 'delegate',
      'attendee', 'ticket type', 'early bird', 'eventbrite', 'colloquium',
    ],
  },
  GENERAL: {
    label: 'General Expenses',
    pages: '47–48',
    // 34 codes in the guide. A few common ones are proposed from keywords below.
    nominal: { home: null, overseas: null },
    nominalLabel: 'General (choose from 34 codes)',
    extras: [],
    claimantMust: ['nominalCode'],
    subCodes: [
      { code: '36501', label: 'Books', keywords: ['book', 'books', 'waterstones', 'blackwell', 'foyles', 'isbn'] },
      { code: '36211', label: 'Stationery', keywords: ['stationery', 'paper', 'pens', 'ryman', 'staples', 'notebook', 'printer'] },
      { code: '33054', label: 'Visas', keywords: ['visa', 'evisa', 'immigration', 'eta ', 'esta'] },
      { code: '36514', label: 'Subscriptions to Organisations', keywords: ['membership', 'subscription', 'annual fee', 'society'] },
    ],
    keywords: [
      'book', 'books', 'waterstones', 'stationery', 'ryman', 'staples', 'visa', 'membership',
      'subscription', 'software', 'licence', 'license', 'amazon', 'isbn',
    ],
  },
  HOSP_INTERNAL: {
    label: 'Hospitality – Annual Internal Events',
    pages: '49',
    nominal: { home: null, overseas: null },
    extras: ['numLse'],
    claimantMust: ['numLse', 'nominalCode'],
    keywords: [],
  },
  HOSP_STUDENTS: {
    label: 'Hospitality – Events for Students',
    pages: '49',
    nominal: { home: null, overseas: null },
    extras: ['numStaff', 'numStudents'],
    claimantMust: ['numStaff', 'numStudents', 'nominalCode'],
    keywords: [],
  },
  HOSP_STAFF: {
    label: 'Hospitality – LSE Staff Only Events',
    pages: '50',
    nominal: { home: null, overseas: null },
    extras: ['namesOfStaff'],
    claimantMust: ['namesOfStaff', 'nominalCode'],
    keywords: [],
  },
  HOSP_EXTERNAL: {
    label: 'Hospitality – Staff and External Parties',
    pages: '50',
    nominal: { home: null, overseas: null },
    extras: ['namesAndInstitutions', 'numLseStaff', 'numExternal'],
    claimantMust: ['namesAndInstitutions', 'numLseStaff', 'numExternal', 'nominalCode'],
    keywords: [],
  },
  MILEAGE: {
    label: 'Mileage',
    pages: '51',
    nominal: { home: null, overseas: null },
    extras: ['from', 'to', 'mileageMode', 'mileage'],
    claimantMust: ['from', 'to', 'mileage', 'nominalCode'],
    noReceipt: true,
    keywords: [],
  },
  AIRFARE: {
    label: 'Travel – Airfare',
    pages: '52',
    nominal: { home: null, overseas: '33004' },
    nominalLabel: 'Airfares',
    extras: ['fromCity', 'toCity', 'miles', 'classOfTravel'],
    claimantMust: [],
    keywords: [
      'airline', 'airways', 'british airways', 'easyjet', 'ryanair', 'jet2', 'wizz', 'lufthansa',
      'klm', 'air france', 'emirates', 'qatar', 'flight', 'boarding', 'e-ticket', 'eticket',
      'itinerary', 'baggage', 'pnr', 'booking reference', 'fare basis', 'economy', 'premium economy',
    ],
  },
  TRAVEL_OTHER: {
    label: 'Travel – Other (fuel, parking)',
    pages: '52–53',
    nominal: { home: '33017', overseas: '33018' },
    nominalLabel: 'Other Travel',
    subCodes: [
      { code: { home: '33007', overseas: '33008' }, label: 'Fuel', keywords: ['fuel', 'petrol', 'diesel', 'unleaded', 'litre', 'litres', 'pump', 'esso', 'texaco', 'shell', 'bp '] },
      { code: { home: '33013', overseas: '33014' }, label: 'Parking', keywords: ['parking', 'car park', 'ncp', 'pay and display', 'ringgo', 'justpark'] },
    ],
    extras: ['from', 'to', 'miles'],
    claimantMust: [],
    keywords: [
      'fuel', 'petrol', 'diesel', 'unleaded', 'parking', 'car park', 'ncp', 'ringgo', 'justpark',
      'esso', 'texaco', 'shell', 'congestion charge', 'toll',
    ],
  },
  TAXI: {
    label: 'Travel – Taxi',
    pages: '53–54',
    nominal: { home: null, overseas: null },
    extras: ['from', 'to', 'miles', 'taxiReason'],
    claimantMust: ['taxiReason', 'nominalCode'],
    keywords: [
      'taxi', 'cab', 'uber', 'bolt', 'addison lee', 'free now', 'freenow', 'gett', 'black cab',
      'minicab', 'lyft', 'pickup', 'drop-off', 'driver', 'trip fare',
    ],
  },
  VEHICLE_HIRE: {
    label: 'Travel – Vehicle Hire',
    pages: '54',
    nominal: { home: null, overseas: null },
    extras: ['from', 'to', 'miles', 'vehicleType'],
    claimantMust: ['miles', 'nominalCode'],
    keywords: [
      'car hire', 'car rental', 'vehicle hire', 'hertz', 'avis', 'europcar', 'enterprise rent',
      'sixt', 'budget rent', 'zipcar', 'rental agreement',
    ],
  },
};

// Field labels as they appear on the oneFinance expense line (guide pp. 11–19, 47–54).
export const FIELD_LABELS = {
  from: 'From',
  to: 'To',
  fromCity: 'From City',
  toCity: 'To City',
  miles: 'Miles',
  modeOfTravel: 'Mode of Travel',
  classOfTravel: 'Class of Travel',
  conference: 'Attending a conference? (Y/N)',
  location: 'Location',
  checkIn: 'Check In',
  checkOut: 'Check Out',
  nights: 'Nights',
  numLse: 'No of People LSE',
  numStaff: 'No of Staff',
  numStudents: 'No of Students',
  namesOfStaff: 'Names of Staff',
  namesAndInstitutions: 'Names of People and Institutions',
  numLseStaff: 'No of LSE Staff',
  numExternal: 'No of External People',
  mileageMode: 'Mode of Travel (BICYCLE, CAR, MOTOR)',
  mileage: 'Mileage',
  taxiReason: 'Taxi Reason (ECO, HEAVY, NIGHT, NOPT, TIGHT)',
  vehicleType: 'Vehicle Type',
  nominalCode: 'Nominal Code',
};

export const TAXI_REASONS = ['ECO', 'HEAVY', 'NIGHT', 'NOPT', 'TIGHT'];

/** Propose a nominal code for a line, or null when the guide shows none. */
export function proposeNominal(typeKey, region, text = '') {
  const t = EXPENSE_TYPES[typeKey];
  if (!t) return null;
  const lower = text.toLowerCase();
  if (t.subCodes) {
    for (const sub of t.subCodes) {
      if (sub.keywords.some((k) => lower.includes(k))) {
        const code = typeof sub.code === 'string' ? sub.code : sub.code[region];
        if (code) return { code, label: sub.label };
      }
    }
  }
  const code = t.nominal ? t.nominal[region] : null;
  return code ? { code, label: t.nominalLabel || t.label } : null;
}
