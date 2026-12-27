// Everything the owner may want to change lives here. After editing, run: npm run build
export default {
  name: 'Eastfort Holidays',
  place: 'Poomala, Kerala',

  // Contact details. Leave '' to hide one. WhatsApp: country code + number, digits only, e.g. '919876543210'.
  phone: '+91 98470 05764',
  whatsapp: '919847005764',
  email: '',
  mapsUrl: '',

  // The waterfall in the nearby attractions section. Put its real name here, and the distance if you want it shown, e.g. '12 km away'.
  waterfall: { name: 'The waterfall', distance: '' },

  // More places nearby, in the order they are shown. To add your own photo, put it in public/photos and write its file name
  // in `photo`, e.g. 'cheppara.jpg'. Until then the page shows a drawing (`art`) and a link to see real photos (`more`).
  // Photos by other people need their `credit`: keep it as it is unless you change the photo.
  nearby: [
    { name: 'Poomala dam', text: 'Walk along the top of the dam, with the lake on one side and forested hills on the other.', photo: 'poomala-dam-1200.webp', small: 'poomala-dam-640.webp', alt: 'Paved walkway along the top of Poomala dam, running towards a hill covered in palms',
      credit: { by: 'Manojk', page: 'https://commons.wikimedia.org/wiki/File:Poomala_Image0165.jpg', licence: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0/', changes: 'cropped, colours adjusted' } },
    { name: 'Boating on Poomala lake', text: 'Take a boat out on the water behind the dam, or just watch the sun go down over it. Boats don’t always run, so ask us before you set out.', photo: 'poomala-lake-1200.webp', small: 'poomala-lake-640.webp', alt: 'Sun setting over the still lake behind Poomala dam, with palms along the far bank',
      credit: { by: 'Manojk', page: 'https://commons.wikimedia.org/wiki/File:Poomala.jpg', licence: 'CC BY-SA 3.0', url: 'https://creativecommons.org/licenses/by-sa/3.0/', changes: 'cropped' } },
    { name: 'Cheppara rock', text: 'A huge bare rock with old stone dolmens and a view right across to Thrissur. Go up for the sunset, and take care after rain.', photo: '', art: 'rock', more: 'https://www.keralatourism.org/kerala-article/2021/cheppara-rock-garden/1081' },
    { name: 'Vattayi waterfalls', text: 'A broad curtain of water dropping into a rocky pool at Kundukad, at its best in the monsoon.', photo: '', art: 'falls', more: 'https://www.keralatourism.org/photo-gallery/hidden-beauty-of-vattayi-waterfalls/2653/' },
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
