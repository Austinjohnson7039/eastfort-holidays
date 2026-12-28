// Everything the owner may want to change lives here. After editing, run: npm run build
export default {
  name: 'Eastfort Holidays',
  place: 'Poomala, Kerala',

  // Contact details. Leave '' to hide one. WhatsApp: country code + number, digits only, e.g. '919876543210'.
  phone: '+91 98470 05764',
  whatsapp: '919847005764',
  email: '',
  mapsUrl: '',

  // The waterfall video in the nearby attractions section. Add the distance if you want it shown, e.g. '12 km away'.
  waterfall: { name: 'Vattayi waterfalls', distance: '' },

  // More places nearby, in the order they are shown. To use your own photo, put it in public/photos, write its file name
  // in `photo` (e.g. 'cheppara.jpg') and delete that place's `small` and `credit`.
  // Photos by other people need their `credit`: keep it as it is unless you change the photo. `more` is an optional link.
  nearby: [
    { name: 'Cheppara rock', text: 'A huge bare rock with old stone dolmens and hills on every side. Go up for the sunset, and take care after rain.', photo: 'cheppara-1200.webp', small: 'cheppara-640.webp', alt: 'Visitor in an orange hoodie on top of Cheppara rock, pointing out over forested hills at dusk',
      credit: { from: 'Still from a video', by: 'Dheedha’s vlogs', page: 'https://www.youtube.com/watch?v=ZVUKWhakEOs', licence: 'CC BY', url: 'https://creativecommons.org/licenses/by/3.0/', changes: 'cropped, colours adjusted' } },
    { name: 'Poomala dam', text: 'Walk along the top of the dam, with the lake on one side and forested hills on the other.', photo: 'poomala-dam-1200.webp', small: 'poomala-dam-640.webp', alt: 'Paved walkway along the top of Poomala dam, running towards a hill covered in palms',
      credit: { by: 'Manojk', page: 'https://commons.wikimedia.org/wiki/File:Poomala_Image0165.jpg', licence: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0/', changes: 'cropped, colours adjusted' } },
    { name: 'Boating on Poomala lake', text: 'Take a boat out on the water behind the dam, or just watch the sun go down over it. Boats don’t always run, so ask us before you set out.', more: { label: 'Watch the pedal boats on YouTube', url: 'https://www.youtube.com/watch?v=_Jh_Iqnj1Wk' }, photo: 'poomala-lake-1200.webp', small: 'poomala-lake-640.webp', alt: 'Sun setting over the still lake behind Poomala dam, with palms along the far bank',
      credit: { by: 'Manojk', page: 'https://commons.wikimedia.org/wiki/File:Poomala.jpg', licence: 'CC BY-SA 3.0', url: 'https://creativecommons.org/licenses/by-sa/3.0/', changes: 'cropped' } },
    { name: 'The stream near Poomala dam', text: 'Water stepping down old stone walls and boulders, with green on both sides. Fullest in the monsoon.', photo: 'poomala-stream-1200.webp', small: 'poomala-stream-640.webp', alt: 'Stream falling in white steps over stone walls and boulders between thick green trees',
      credit: { by: 'Jaseem Hamza', page: 'https://commons.wikimedia.org/wiki/File:Small_Water_in_Poomala_-_panoramio.jpg', licence: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0/', changes: 'cropped' } },
  ],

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
