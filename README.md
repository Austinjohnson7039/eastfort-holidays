# Eastfort Holidays website

## Run it

Needs Node.js 22.13 or newer.

```
npm install
npm run build
npm start
```

- Website: http://localhost:4180
- Bookings page for the owner: http://localhost:4180/admin.html. The password is in `data/admin-password.txt`.

## Change your details

Everything is in `site.config.js`: phone, WhatsApp, email, map link, rates, number of rooms and guests per room, the name of the waterfall, and the list of nearby attractions (to add your own photo of a place, put it in `public/photos` and write its file name next to that place). Run `npm run build` and restart after editing.

## How booking works

1. A guest picks dates and sends a request. The dates are held straight away, so nobody else can take them.
2. The request appears on the bookings page under New. Call the guest, then press Confirm or Cancel. Cancelling frees the dates.
3. Use "Block dates or add a phone booking" for bookings that come in by phone, or for days you are closed.

No online payment is taken. The site does not send you an alert for a new request, so check the bookings page.

Bookings are stored in `data/bookings.db`. Back up the `data` folder.

## The GitHub version

Every push to `main` builds the site and publishes it on GitHub Pages. GitHub cannot run the booking server, so there a guest picks dates and details, then sends them to the resort's number on WhatsApp or as a text, with the message already written, or calls. It does not show which dates are taken, and there is no bookings page.

## Put the full version online, with live availability

It needs a host that runs Node.js and keeps files between restarts (a small VPS, or a Node host with a persistent disk). Set these there:

- `ADMIN_PASSWORD`: your own password for the bookings page
- `TRUST_PROXY=1`: if the host puts a proxy in front, which most do
- `PORT`: only if the host asks for one

Use HTTPS. 

## For developers

- `npm run dev` starts the editable version on port 5183 with `npm start` running alongside for booking.
- `npm test` checks the booking rules and the automatic picture quality.
- `scene/build.mjs` models the resort and `npm run bake` works out its lighting (about three minutes). `scene/textures.py` needs the original resort photos in `refs`, which are not in the repository, and so does `scene/wings.py`, which makes the wings wall. `scene/remux.py` takes the sound out of a phone video and readies it for the web. After moving anything, run `node scene/clearance.mjs` to check that the camera still has room along the walk. `lab.html` is a test page: `await posters()` there renders the still images, and `python scene/posters.py` then sizes them into `public/posters`. `lab.html?tier=low&screen=3` shows what a phone with a 3x screen gets, and so does `?screen=3` on the site itself while `npm run dev` is running.

## Photo credits

Photos of nearby places are by other people and are used under Creative Commons licences:

- `poomala-dam-*.webp`: Manojk, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Poomala_Image0165.jpg), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), cropped, colours adjusted
- `poomala-lake-*.webp`: Manojk, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Poomala.jpg), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), cropped
- `poomala-stream-*.webp`: Jaseem Hamza, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Small_Water_in_Poomala_-_panoramio.jpg), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), cropped
- `cheppara-*.webp`: still from a [YouTube video by Dheedha’s vlogs](https://www.youtube.com/watch?v=ZVUKWhakEOs) that is marked "Creative Commons Attribution licence (reuse allowed)", cropped, colours adjusted

All other photos belong to the resort.
