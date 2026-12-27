// Everything the owner may want to change lives here. After editing, run: npm run build
export default {
  name: 'Eastfort Holidays',
  place: 'Poomala, Kerala',

  // Contact details. Leave '' to hide one. WhatsApp: country code + number, digits only, e.g. '919876543210'.
  phone: '+91 98470 05764',
  whatsapp: '919847005764',
  email: '',
  mapsUrl: '',

  // rate: price per night (or per event for the hall) in rupees, or null to show "we'll confirm the rate".
  // units: how many can be sold for the same night. The booking calendar uses this to stop double bookings.
  stays: {
    garden: { name: 'Garden view room', units: 4, maxGuests: 3, rate: null },
    dorm: { name: 'Dorm room', units: 1, maxGuests: 9, rate: null },
    hall: { name: 'Party hall', units: 1, maxGuests: 500, rate: null },
  },
  maxNights: 21,
  bookAheadDays: 365,
};
