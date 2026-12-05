const byId = (id) => document.getElementById(id);
const map = byId('map');
const tiles = byId('tiles');
const pins = byId('pins');
const mapMessage = byId('map-message');
const dialog = byId('detail');
const installButton = byId('install');
let installPrompt;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});
installButton.addEventListener('click', async () => {
  if (!installPrompt) return;
  await installPrompt.prompt();
  installPrompt = undefined;
  installButton.hidden = true;
});
window.addEventListener('appinstalled', () => { installButton.hidden = true; });

const money = new Intl.NumberFormat('ko-KR', { style: 'currency', currency: 'KRW' });
const date = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Seoul' });

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const navigation = [...document.querySelectorAll('.bottom-nav a')];

function showSection() {
  const selected = navigation.find((link) => link.hash === location.hash.split('?')[0]) ?? navigation[0];
  for (const link of navigation) {
    const active = link === selected;
    byId(link.hash.slice(1)).hidden = !active;
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

window.addEventListener('hashchange', showSection);
showSection();

const checkStorageKey = 'wedding-note-checked-todos';
const completed = new Set();
try {
  for (const id of JSON.parse(localStorage.getItem(checkStorageKey) ?? '[]')) completed.add(id);
} catch {
  // The checklist can still be used for the current visit.
}

async function loadPlanner() {
  const progress = byId('todo-progress');
  const timelineStatus = byId('timeline-status');
  try {
    const response = await fetch('./data/planner.json');
    if (!response.ok) throw new Error(`Planner data HTTP ${response.status}`);
    const { todos, timeline } = await response.json();
    const updateProgress = () => {
      const checked = todos.filter(({ id }) => completed.has(id)).length;
      progress.textContent = todos.length ? `${todos.length}개 중 ${checked}개 완료` : '등록된 할 일이 없어요.';
    };
    for (const { id, title, description } of todos) {
      const row = element('li');
      const label = element('label', null, 'todo-row');
      const checkbox = element('input');
      checkbox.type = 'checkbox';
      checkbox.checked = completed.has(id);
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) completed.add(id);
        else completed.delete(id);
        updateProgress();
        try {
          localStorage.setItem(checkStorageKey, JSON.stringify([...completed]));
        } catch {
          progress.textContent += ' · 이번 방문에서만 유지돼요.';
        }
      });
      const copy = element('span');
      copy.append(element('strong', title));
      if (description) copy.append(element('small', description));
      label.append(checkbox, copy);
      row.append(label);
      byId('todo-items').append(row);
    }
    updateProgress();
    for (const { period, title, description } of timeline) {
      const row = element('li');
      row.append(element('span', period, 'timeline-period'), element('h3', title));
      if (description) row.append(element('p', description));
      byId('timeline-items').append(row);
    }
    if (!timeline.length) {
      timelineStatus.textContent = '등록된 일정이 없어요.';
      timelineStatus.hidden = false;
    }
  } catch (error) {
    console.error(error);
    progress.textContent = '할 일을 불러올 수 없어요.';
    timelineStatus.textContent = '일정을 불러올 수 없어요.';
    timelineStatus.hidden = false;
  }
}

loadPlanner();

const reservationForm = byId('reservation-form');
const reservationVenue = byId('reservation-venue');
const reservationWhen = byId('reservation-when');
const reservationStatus = byId('reservation-status');
const reservationKey = 'wedding-note-reservations';
const venuesById = new Map();
let reservations = [];

try {
  reservations = JSON.parse(localStorage.getItem(reservationKey) ?? '[]');
} catch {
  // A new list can still be created.
}

function prefillReservation() {
  const [section, query] = location.hash.split('?');
  if (section !== '#reservations' || !query || !venuesById.size) return;
  const params = new URLSearchParams(query);
  const venue = params.get('venue');
  if (venuesById.has(venue)) reservationVenue.value = venue;
  reservationWhen.value = params.get('when') ?? '';
  history.replaceState(history.state, '', '#reservations');
}

function saveReservations(next, message) {
  try {
    localStorage.setItem(reservationKey, JSON.stringify(next));
  } catch {
    reservationStatus.textContent = '이 브라우저에 예약을 저장할 수 없어요.';
    return false;
  }
  reservations = next;
  renderReservations();
  reservationStatus.textContent = message;
  return true;
}

function renderReservations() {
  const list = byId('reservation-items');
  list.replaceChildren();
  list.hidden = !reservations.length;
  byId('reservation-empty').hidden = Boolean(reservations.length);
  const chronological = [...reservations].sort((a, b) => a.when.localeCompare(b.when));
  for (const booking of chronological) {
    const row = element('li', null, 'reservation-row');
    const copy = element('div');
    const title = element('strong', venuesById.get(booking.venue)?.name ?? booking.name);
    const time = element('time', date.format(new Date(booking.when + '+09:00')));
    time.dateTime = booking.when + '+09:00';
    copy.append(title, time);
    const remove = element('button', '삭제');
    remove.type = 'button';
    remove.setAttribute('aria-label', `${title.textContent} ${time.textContent} 예약 삭제`);
    remove.addEventListener('click', () => {
      if (saveReservations(reservations.filter((item) => item !== booking), '예약을 삭제했어요.')) {
        reservationVenue.focus();
      }
    });
    row.append(copy, remove);
    list.append(row);
  }
}

renderReservations();
window.addEventListener('hashchange', prefillReservation);
reservationForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const venue = venuesById.get(reservationVenue.value);
  const when = reservationWhen.value;
  if (!venue || !when) return;
  if (reservations.some((booking) => booking.venue === venue.id && booking.when === when)) {
    reservationStatus.textContent = '이미 저장한 예약이에요.';
    return;
  }
  if (saveReservations([...reservations, { venue: venue.id, name: venue.name, when }], '예약을 저장했어요.')) {
    reservationForm.reset();
  }
});

function photoImage(photo, className) {
  const image = element('img', null, className);
  image.src = photo.src;
  image.alt = photo.alt;
  image.loading = 'lazy';
  image.addEventListener('error', () => image.remove(), { once: true });
  return image;
}

function showVenue(venue) {
  const content = byId('detail-content');
  content.replaceChildren();
  const photo = venue.photos?.[0];
  if (photo) content.append(photoImage(photo, 'detail-photo'));

  const body = element('div', null, 'detail-body');
  const title = element('h2', venue.name);
  title.id = 'detail-title';
  body.append(title, element('p', [venue.hall, venue.address].filter(Boolean).join(' · ')));
  if (photo?.caption) {
    const caption = element('small', null, 'photo-caption');
    if (photo.sourceUrl) {
      const source = element('a', photo.caption);
      source.href = photo.sourceUrl;
      source.target = '_blank';
      source.rel = 'noopener noreferrer';
      caption.append(source);
    } else caption.textContent = photo.caption;
    body.append(caption);
  }
  if (venue.isExample) body.append(element('p', '비용, 보증 인원, 일정은 예시입니다.'));

  const pricing = venue.pricing ?? {};
  const details = element('dl');
  const fields = [
    ['홀 대관비', pricing.hallRental == null ? null : money.format(pricing.hallRental)],
    ['1인 식대', pricing.mealPerGuest == null ? null : money.format(pricing.mealPerGuest)],
    ['보증 인원', pricing.minimumGuests == null ? null : `${pricing.minimumGuests}명`],
    ['예식 일시', venue.eventDateTime ? date.format(new Date(venue.eventDateTime)) : null],
  ];
  for (const [label, value] of fields) {
    const field = element('div');
    field.append(element('dt', label), element('dd', value ?? '미정'));
    details.append(field);
  }
  body.append(details);
  if (venue.notes) body.append(element('p', venue.notes));
  for (const [label, url] of [['네이버 지도에서 보기 ↗', venue.directionsUrl], ['호텔 웹사이트 ↗', venue.websiteUrl]]) {
    if (!url) continue;
    const link = element('a', label, 'directions');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    body.append(link);
  }

  content.append(body);
  dialog.showModal();
  dialog.scrollTop = 0;
}

byId('close-detail').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});

const tileSize = 256;
const minZoom = 4;
const maxZoom = 19;
let zoom = 15;
let center;
let markers = [];
let tileNodes = new Map();

function project({ lat, lng }, level) {
  const size = tileSize * 2 ** level;
  const latitude = Math.max(-85, Math.min(85, lat)) * Math.PI / 180;
  return {
    x: (lng + 180) / 360 * size,
    y: (1 - Math.asinh(Math.tan(latitude)) / Math.PI) / 2 * size,
  };
}

function updateMapMessage() {
  const images = [...tileNodes.values()];
  mapMessage.hidden = images.some((image) => image.naturalWidth > 0);
  mapMessage.textContent = images.every((image) => image.complete)
    ? '배경 지도를 불러올 수 없어요'
    : '지도 불러오는 중';
}

function renderMap() {
  if (!center) return;
  const width = map.clientWidth;
  const height = map.clientHeight;
  const left = center.x - width / 2;
  const top = center.y - height / 2;
  const tileCount = 2 ** zoom;
  const nextTiles = new Map();

  for (let y = Math.floor(top / tileSize); y <= Math.floor((top + height) / tileSize); y++) {
    if (y < 0 || y >= tileCount) continue;
    for (let x = Math.floor(left / tileSize); x <= Math.floor((left + width) / tileSize); x++) {
      const key = `${zoom}/${x}/${y}`;
      let tile = tileNodes.get(key);
      if (!tile) {
        tile = element('img');
        tile.alt = '';
        tile.addEventListener('load', updateMapMessage);
        tile.addEventListener('error', () => {
          tile.style.visibility = 'hidden';
          updateMapMessage();
        });
        const wrappedX = ((x % tileCount) + tileCount) % tileCount;
        tile.src = `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${y}.png`;
        tiles.append(tile);
      }
      tile.style.left = `${x * tileSize - left}px`;
      tile.style.top = `${y * tileSize - top}px`;
      nextTiles.set(key, tile);
    }
  }
  for (const [key, tile] of tileNodes) {
    if (!nextTiles.has(key)) tile.remove();
  }
  tileNodes = nextTiles;
  updateMapMessage();

  for (const { venue, pin } of markers) {
    const point = project(venue.location, zoom);
    const worldWidth = tileSize * tileCount;
    const dx = point.x - center.x - Math.round((point.x - center.x) / worldWidth) * worldWidth;
    const dy = point.y - center.y;
    pin.style.left = `${width / 2 + dx}px`;
    pin.style.top = `${height / 2 + dy}px`;
    pin.hidden = Math.abs(dx) > width / 2 || Math.abs(dy) > height / 2;
  }
  layoutPinLabels(width);
  byId('zoom-in').disabled = zoom === maxZoom;
  byId('zoom-out').disabled = zoom === minZoom;
}

function layoutPinLabels(width) {
  const visible = markers.filter(({ pin }) => !pin.hidden);
  const iconBounds = visible.map(({ pin }) => {
    const x = parseFloat(pin.style.left);
    const y = parseFloat(pin.style.top) - 17;
    return { left: x - 14, right: x + 14, top: y - 14, bottom: y + 14 };
  });
  const occupied = [...iconBounds];

  visible.forEach(({ pin, label }, index) => {
    const icon = iconBounds[index];
    const labelWidth = label.offsetWidth;
    const y = (icon.top + icon.bottom) / 2;
    const placements = [
      { side: 'right', left: icon.right + 4 },
      { side: 'left', left: icon.left - 4 - labelWidth },
    ];
    const fit = placements.find(({ left }) => {
      const right = left + labelWidth;
      return left >= 3 && right <= width - 3 && !occupied.some((box) =>
        left < box.right && right > box.left && y - 10 < box.bottom && y + 10 > box.top);
    });
    pin.dataset.labelSide = fit?.side ?? (icon.right + labelWidth + 4 <= width ? 'right' : 'left');
    pin.classList.toggle('label-overlaps', !fit);
    if (fit) occupied.push({ left: fit.left, right: fit.left + labelWidth, top: y - 10, bottom: y + 10 });
  });
}

function setZoom(next) {
  if (!center || next < minZoom || next > maxZoom) return;
  const scale = 2 ** (next - zoom);
  center = { x: center.x * scale, y: center.y * scale };
  zoom = next;
  renderMap();
}

function fitVenues() {
  if (!markers.length) return;
  for (zoom = 15; zoom >= minZoom; zoom--) {
    const points = markers.map(({ venue }) => project(venue.location, zoom));
    const xs = points.map(({ x }) => x);
    const ys = points.map(({ y }) => y);
    const left = Math.min(...xs), right = Math.max(...xs);
    const top = Math.min(...ys), bottom = Math.max(...ys);
    if (zoom === minZoom || (right - left <= map.clientWidth - 90 && bottom - top <= map.clientHeight - 90)) {
      center = { x: (left + right) / 2, y: (top + bottom) / 2 };
      break;
    }
  }
  renderMap();
}

byId('zoom-in').addEventListener('click', () => setZoom(zoom + 1));
byId('zoom-out').addEventListener('click', () => setZoom(zoom - 1));
new ResizeObserver(() => {
  if (!map.clientWidth) return;
  if (center) renderMap();
  else fitVenues();
}).observe(map);

let drag;
map.addEventListener('pointerdown', (event) => {
  if (!center || event.button !== 0 || event.target.closest('button')) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, center };
  map.setPointerCapture(event.pointerId);
});
map.addEventListener('pointermove', (event) => {
  if (drag?.id !== event.pointerId) return;
  const size = tileSize * 2 ** zoom;
  center = {
    x: ((drag.center.x + drag.x - event.clientX) % size + size) % size,
    y: Math.max(0, Math.min(size, drag.center.y + drag.y - event.clientY)),
  };
  renderMap();
});
map.addEventListener('lostpointercapture', () => { drag = undefined; });

function addVenue(venue) {
  const card = element('button', null, 'venue-card');
  card.type = 'button';
  if (venue.photos?.[0]) {
    const thumbnail = photoImage(venue.photos[0]);
    thumbnail.alt = '';
    card.append(thumbnail);
  }
  const text = element('span');
  text.append(element('strong', venue.name), element('small', [venue.area, venue.hall].filter(Boolean).join(' · ')));
  const arrow = element('span', '↗');
  arrow.setAttribute('aria-hidden', 'true');
  card.append(text, arrow);
  card.addEventListener('click', () => showVenue(venue));
  byId('venue-list').append(card);

  if (!venue.location) return;
  const pin = element('button', null, 'pin');
  pin.type = 'button';
  pin.setAttribute('aria-label', `${venue.name} 상세 정보`);
  pin.title = venue.name;
  const heart = element('span', '♥', 'pin-heart');
  heart.setAttribute('aria-hidden', 'true');
  const label = element('span', venue.name, 'pin-label');
  label.setAttribute('aria-hidden', 'true');
  pin.append(heart, label);
  pin.addEventListener('click', () => showVenue(venue));
  pins.append(pin);
  markers.push({ venue, pin, label });
}

try {
  const response = await fetch('./data/venues.json');
  if (!response.ok) throw new Error(`Venue data HTTP ${response.status}`);
  const { venues } = await response.json();
  for (const venue of venues) {
    addVenue(venue);
    venuesById.set(venue.id, venue);
    const option = element('option', venue.name);
    option.value = venue.id;
    reservationVenue.append(option);
  }
  prefillReservation();
  byId('count').textContent = `${venues.length}곳`;
  if (markers.length && map.clientWidth) fitVenues();
  if (!markers.length) mapMessage.textContent = '지도에 표시할 예식장이 없어요';
} catch (error) {
  console.error(error);
  byId('load-error').hidden = false;
  mapMessage.textContent = '예식장 위치를 불러올 수 없어요';
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(console.error);
}
