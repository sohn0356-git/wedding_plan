const byId = (id) => document.getElementById(id);
const map = byId('map');
const tiles = byId('tiles');
const districtLayer = byId('district-labels');
const pins = byId('pins');
const clusterLayer = byId('map-clusters');
const mapMessage = byId('map-message');
const selectedVenueId = new URLSearchParams(location.search).get('venue');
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

async function setupAppUpdates() {
  const serviceWorker = navigator.serviceWorker;
  const notice = byId('app-update');
  const button = byId('app-update-button');
  const status = byId('app-update-status');
  let applying = false;
  const registration = await serviceWorker.register('./sw.js', { updateViaCache: 'none' });

  function showWaitingUpdate() {
    if (applying) return;
    notice.hidden = !(serviceWorker.controller && registration.waiting);
  }

  function watchInstallation() {
    const installing = registration.installing;
    installing?.addEventListener('statechange', showWaitingUpdate);
  }

  registration.addEventListener('updatefound', watchInstallation);
  watchInstallation();
  showWaitingUpdate();

  serviceWorker.addEventListener('controllerchange', () => {
    if (applying) location.reload();
    else showWaitingUpdate();
  });
  button.addEventListener('click', () => {
    const worker = registration.waiting;
    if (!worker) {
      showWaitingUpdate();
      return;
    }
    applying = true;
    button.disabled = true;
    status.textContent = '업데이트 중이에요.';
    worker.postMessage('APPLY_UPDATE');
  });

  function checkForUpdate() {
    if (!document.hidden && navigator.onLine) registration.update().catch(() => {});
  }

  document.addEventListener('visibilitychange', checkForUpdate);
  window.addEventListener('online', checkForUpdate);
}

if ('serviceWorker' in navigator) setupAppUpdates().catch(console.error);

const navigation = [...document.querySelectorAll('.bottom-nav a')];

function showSection() {
  if (selectedVenueId !== null) {
    for (const link of navigation) byId(link.hash.slice(1)).hidden = true;
    document.querySelector('.bottom-nav').hidden = true;
    byId('detail').hidden = false;
    document.body.classList.add('venue-page');
    return;
  }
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

function trackReservationTimes(rows) {
  let timer;
  function update() {
    clearTimeout(timer);
    const now = Date.now();
    let next = Infinity;
    for (const { row, timestamp } of rows) {
      row.classList.toggle('is-past', timestamp <= now);
      if (timestamp > now) next = Math.min(next, timestamp);
    }
    if (Number.isFinite(next)) timer = setTimeout(update, Math.min(next - now, 2 ** 31 - 1));
  }
  document.addEventListener('visibilitychange', update);
  window.addEventListener('pageshow', update);
  update();
}

function reservationRow({ name, when, kind }) {
  const timestamp = Date.parse(when);
  const row = element('li', null, 'reservation-row');
  const time = element('time', date.format(timestamp));
  time.dateTime = when;
  row.append(element('strong', kind === 'visit' ? `방문 · ${name}` : kind === 'reservation' ? `예약 · ${name}` : name), time);
  return { row, timestamp, kind };
}

function setupCalendar(reservations) {
  const seoulDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' });
  const monthTitle = new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', timeZone: 'UTC' });
  const today = seoulDay.format(Date.now());
  const selected = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  const entries = reservations.map((booking) => ({
    month: reservationRow(booking),
    letter: reservationRow(booking),
  }));
  const byDay = new Map();
  for (const entry of entries) {
    const key = seoulDay.format(entry.month.timestamp);
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key).push(entry);
  }

  const letter = byId('calendar-letter');
  const letterTitle = byId('calendar-letter-title');
  const letterBookings = byId('calendar-letter-bookings');
  const letterEmpty = byId('calendar-letter-empty');
  const fullDay = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'full', timeZone: 'UTC' });

  function openLetter(key, bookings) {
    letterTitle.textContent = fullDay.format(new Date(`${key}T00:00:00Z`));
    letterBookings.replaceChildren(...bookings.map((entry) => entry.letter.row));
    letterBookings.hidden = !bookings.length;
    letterEmpty.hidden = Boolean(bookings.length);
    letter.showModal();
    letter.scrollTop = 0;
  }

  byId('calendar-letter-close').addEventListener('click', () => letter.close());
  letter.addEventListener('click', (event) => {
    if (event.target === letter) letter.close();
  });

  function renderMonth() {
    const monthKey = selected.toISOString().slice(0, 7);
    const grid = byId('calendar-days');
    const bookings = byId('calendar-bookings');
    const status = byId('calendar-status');
    byId('calendar-month-label').textContent = monthTitle.format(selected);
    grid.replaceChildren();
    bookings.replaceChildren();
    const days = new Date(Date.UTC(selected.getUTCFullYear(), selected.getUTCMonth() + 1, 0)).getUTCDate();
    const firstWeekday = selected.getUTCDay();

    for (let offset = 0; offset < firstWeekday + days; offset += 7) {
      const week = element('tr');
      for (let column = 0; column < 7; column++) {
        const cell = element('td');
        const day = offset + column - firstWeekday + 1;
        if (day >= 1 && day <= days) {
          const key = `${monthKey}-${String(day).padStart(2, '0')}`;
          const matches = byDay.get(key) ?? [];
          const button = element('button', null, 'calendar-day');
          button.type = 'button';
          button.setAttribute('aria-haspopup', 'dialog');
          button.setAttribute('aria-label', `${day}일, 일정 ${matches.length}건`);
          if (key === today) button.setAttribute('aria-current', 'date');
          if (matches.length) {
            button.classList.add('has-booking');
            bookings.append(...matches.map((entry) => entry.month.row));
          }
          const time = element('time', day);
          time.dateTime = key;
          button.append(time);
          if (matches.length) {
            const kinds = [...new Set(matches.map(entry => entry.month.kind === 'visit' ? '방문' : entry.month.kind === 'reservation' ? '예약' : '일정'))];
            const label = element('small', kinds.join('·'));
            label.style.display = 'block';
            label.style.fontSize = '10px';
            button.append(label);
          }
          button.addEventListener('click', () => openLetter(key, matches));
          cell.append(button);
        }
        week.append(cell);
      }
      grid.append(week);
    }
    bookings.hidden = !bookings.childElementCount;
    status.hidden = !bookings.hidden;
    status.textContent = '이달에는 방문·예약 일정이 없어요.';
  }

  for (const [id, direction] of [['calendar-prev', -1], ['calendar-next', 1]]) {
    byId(id).addEventListener('click', () => {
      selected.setUTCMonth(selected.getUTCMonth() + direction);
      renderMonth();
    });
  }
  byId('calendar-month').hidden = false;
  byId('calendar-bookings-title').hidden = false;
  renderMonth();
  return entries.flatMap(({ month, letter: letterRow }) => [month, letterRow]);
}

async function loadPlanner() {
  const progress = byId('todo-progress');
  const timelineStatus = byId('timeline-status');
  const reservationStatus = byId('reservation-status');
  try {
    const response = await fetch('./data/planner.json');
    if (!response.ok) throw new Error(`Planner data HTTP ${response.status}`);
    const { todos, timeline, reservations = [] } = await response.json();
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
    const reservationItems = byId('reservation-items');
    const sortedReservations = [...reservations].sort((a, b) => new Date(a.when) - new Date(b.when));
    const reservationRows = sortedReservations.map(reservationRow);
    reservationItems.append(...reservationRows.map(({ row }) => row));
    const calendarRows = setupCalendar(sortedReservations);
    if (reservationRows.length) trackReservationTimes([...reservationRows, ...calendarRows]);
    reservationItems.hidden = !sortedReservations.length;
    reservationStatus.hidden = Boolean(sortedReservations.length);
    reservationStatus.textContent = '등록된 방문 예약이 없어요.';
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
    reservationStatus.textContent = '예약 목록을 불러올 수 없어요.';
    byId('calendar-status').textContent = '예약 일정을 불러올 수 없어요.';
    timelineStatus.textContent = '일정을 불러올 수 없어요.';
    timelineStatus.hidden = false;
  }
}

if (selectedVenueId === null) loadPlanner();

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
  const title = element('h1', venue.name);
  document.title = `${venue.name} · 현정♡경주 결혼준비`;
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
  if (venue.isExample) body.append(element('p', '예식 일시는 예시입니다.'));

  const ratings = element('dl', null, 'venue-ratings');
  for (const [key, label] of [['parking', '주차'], ['meal', '식사'], ['hall', '홀']]) {
    const score = venue.ratings?.[key];
    const field = element('div');
    const value = element('dd');
    if (Number.isFinite(score) && score >= 0 && score <= 10) {
      const filled = Math.round(score) / 2;
      const stars = element('span', null, 'rating-stars');
      stars.setAttribute('role', 'img');
      stars.setAttribute('aria-label', `별 5개 중 ${filled}개`);
      for (let index = 0; index < 5; index++) {
        const fill = filled - index;
        const kind = fill >= 1 ? 'full' : fill === 0.5 ? 'half' : 'empty';
        const star = element('span', '★︎', `rating-star rating-star--${kind}`);
        star.setAttribute('aria-hidden', 'true');
        stars.append(star);
      }
      value.append(stars);
    } else value.textContent = '미평가';
    field.append(element('dt', label), value);
    ratings.append(field);
  }
  body.append(element('h2', '예식장 비교 평가', 'rating-heading'), ratings);
  if (venue.ratingsVerification) body.append(element('p', venue.ratingsVerification, 'rating-heading'));
  if (venue.ratingsSourceUrl) { const source = element('a', '평가 출처'); source.href = venue.ratingsSourceUrl; source.target = '_blank'; source.rel = 'noopener noreferrer'; body.append(source); }

  const pricing = venue.pricing ?? {};
  const formatPrice = (value, format) => {
    if (value == null) return null;
    return Array.isArray(value) ? value.map(format).join(' ~ ') : format(value);
  };
  const details = element('dl');
  const fields = [
    ['홀 대관비', formatPrice(pricing.hallRental, money.format)],
    ['1인 식대', formatPrice(pricing.mealPerGuest, money.format)],
    ['보증 인원', formatPrice(pricing.minimumGuests, (guests) => `${guests}명`)],
    ['예식 일시', venue.eventDateTime ? date.format(new Date(venue.eventDateTime)) : null],
  ];
  for (const [label, value] of fields) {
    const field = element('div');
    field.append(element('dt', label), element('dd', value ?? '미정'));
    details.append(field);
  }
  body.append(details);
  if (pricing.conditions) {
    body.append(element('p', `공개 참고가 · ${pricing.conditions} 실제 견적은 예식일과 계약 조건에 따라 달라집니다.`));
  }
  for (const [key, label] of [['pros', '장점'], ['cons', '단점 및 확인사항']]) {
    if (!Array.isArray(venue[key]) || !venue[key].length) continue;
    const list = element('ul');
    for (const item of venue[key]) list.append(element('li', item));
    body.append(element('h2', label, 'rating-heading'), list);
  }
  if (venue.prosConsBasis) body.append(element('p', venue.prosConsBasis));
  for (const url of venue.prosConsSources ?? []) {
    const link = element('a', '장단점 참고 출처 ↗', 'directions');
    link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; body.append(link);
  }
  if (venue.notes) body.append(element('p', venue.notes));
  for (const [label, url] of [['가격 출처 ↗', pricing.sourceUrl], ['네이버 지도에서 보기 ↗', venue.directionsUrl], ['호텔 웹사이트 ↗', venue.websiteUrl]]) {
    if (!url) continue;
    const link = element('a', label, 'directions');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    body.append(link);
  }

  content.append(body);
}

function venueLink(venue, className) {
  const link = element('a', null, className);
  link.href = `./?venue=${encodeURIComponent(venue.id)}`;
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}

const tileSize = 256;
const minZoom = 4;
const maxZoom = 19;
let zoom = 15;
let center;
let markers = [];
let districtLabels = [];
let basemap;
let clusterNodes = new Map();

function project({ lat, lng }, level) {
  const size = tileSize * 2 ** level;
  const latitude = Math.max(-85, Math.min(85, lat)) * Math.PI / 180;
  return {
    x: (lng + 180) / 360 * size,
    y: (1 - Math.asinh(Math.tan(latitude)) / Math.PI) / 2 * size,
  };
}

function syncBasemap() {
  if (!basemap || !center) return;
  const world = tileSize * 2 ** zoom;
  const lng = center.x / world * 360 - 180;
  const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * center.y / world))) * 180 / Math.PI;
  // MapLibre's zoom uses a 512px world tile; the overlays use a 256px tile.
  basemap.jumpTo({ center: [lng, lat], zoom: zoom - 1 });
}

async function loadBasemap() {
  try {
    const [response] = await Promise.all([
      fetch('https://tiles.openfreemap.org/styles/liberty'),
      import('./assets/vendor/maplibre-gl-4.7.1.js'),
    ]);
    if (!response.ok) throw new Error(`Basemap style HTTP ${response.status}`);
    const style = await response.json();
    style.layers = style.layers.filter((layer) => layer.type !== 'symbol');
    basemap = new globalThis.maplibregl.Map({
      container: tiles,
      style,
      interactive: false,
      attributionControl: false,
      trackResize: false,
      fadeDuration: 0,
      center: [126.98, 37.55],
      zoom: 9,
    });
    basemap.getCanvas().tabIndex = -1;
    basemap.on('load', () => { mapMessage.hidden = true; });
    basemap.on('error', (event) => {
      console.error(event.error);
      if (!mapMessage.hidden) mapMessage.textContent = '배경 지도를 불러올 수 없어요';
    });
    syncBasemap();
  } catch (error) {
    console.error(error);
    mapMessage.textContent = '배경 지도를 불러올 수 없어요';
  }
}

function renderMap() {
  if (!center) return;
  syncBasemap();
  const width = map.clientWidth;
  const height = map.clientHeight;
  const worldWidth = tileSize * 2 ** zoom;

  for (const { venue, pin } of markers) {
    const point = project(venue.location, zoom);
    const dx = point.x - center.x - Math.round((point.x - center.x) / worldWidth) * worldWidth;
    const dy = point.y - center.y;
    pin.style.left = `${width / 2 + dx}px`;
    pin.style.top = `${height / 2 + dy}px`;
    pin.hidden = Math.abs(dx) > width / 2 || Math.abs(dy) > height / 2;
  }
  layoutPinLabels(width, renderClusters(width, height));
  renderDistrictLabels(width, height);
  byId('zoom-in').disabled = zoom === maxZoom;
  byId('zoom-out').disabled = zoom === minZoom;
}

function renderDistrictLabels(width, height) {
  const visible = [];
  for (const { district, label } of districtLabels) {
    const point = project(district, zoom);
    const x = point.x - center.x + width / 2;
    const y = point.y - center.y + height / 2;
    const inView = zoom >= 10 && x >= 22 && x <= width - 22 && y >= 12 && y <= height - 12;
    label.hidden = !inView;
    if (label.hidden) continue;
    const halfWidth = label.offsetWidth / 2;
    label.hidden = visible.some((point) =>
      Math.abs(point.x - x) < point.halfWidth + halfWidth + 2 && Math.abs(point.y - y) < 16);
    if (label.hidden) continue;
    label.style.left = `${x}px`;
    label.style.top = `${y}px`;
    visible.push({ x, y, halfWidth });
  }
}

async function loadDistrictLabels() {
  try {
    const response = await fetch('./data/districts.json');
    if (!response.ok) throw new Error(`District data HTTP ${response.status}`);
    districtLabels = (await response.json()).map((district) => {
      const label = element('span', district.name, 'district-label');
      districtLayer.append(label);
      return { district, label };
    });
    if (center) renderDistrictLabels(map.clientWidth, map.clientHeight);
  } catch (error) {
    console.error(error);
  }
}

function renderClusters(width, height) {
  const groups = [];
  const radius = 40;
  if (zoom < maxZoom) {
    for (const marker of markers) {
      if (marker.pin.hidden) continue;
      const x = parseFloat(marker.pin.style.left);
      const y = parseFloat(marker.pin.style.top) - 17;
      const group = groups.find((candidate) => Math.hypot(candidate.x - x, candidate.y - y) < radius);
      if (group) group.markers.push(marker);
      else groups.push({ x, y, markers: [marker] });
    }
  }

  const nextNodes = new Map();
  const bounds = [];
  for (const group of groups) {
    if (group.markers.length < 2) continue;
    const key = group.markers.map(({ venue }) => venue.id).join(',');
    let node = clusterNodes.get(key);
    if (!node) {
      node = element('button', group.markers.length, 'map-cluster');
      node.type = 'button';
      node.setAttribute('aria-label', `예식장 ${group.markers.length}곳 모아 보기, 지도 확대`);
      node.addEventListener('click', () => {
        const x = parseFloat(node.style.left) - map.clientWidth / 2;
        const y = parseFloat(node.style.top) - map.clientHeight / 2;
        const level = limitZoom(zoom + 1.5);
        const scale = 2 ** (level - zoom);
        applyMapView(level, (center.x + x) * scale, (center.y + y) * scale);
        if (!node.isConnected) map.focus({ preventScroll: true });
      });
      clusterLayer.append(node);
    }

    let x = 0;
    let y = 0;
    for (const { pin } of group.markers) {
      x += parseFloat(pin.style.left);
      y += parseFloat(pin.style.top) - 17;
      pin.hidden = true;
    }
    x = Math.max(22, Math.min(width - 22, x / group.markers.length));
    y = Math.max(22, Math.min(height - 22, y / group.markers.length));
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    bounds.push({ left: x - 22, right: x + 22, top: y - 22, bottom: y + 22 });
    nextNodes.set(key, node);
  }
  for (const [key, node] of clusterNodes) {
    if (!nextNodes.has(key)) node.remove();
  }
  clusterNodes = nextNodes;
  return bounds;
}

function layoutPinLabels(width, clusterBounds) {
  const visible = markers.filter(({ pin }) => !pin.hidden);
  const iconBounds = visible.map(({ pin }) => {
    const x = parseFloat(pin.style.left);
    const y = parseFloat(pin.style.top) - 17;
    return { left: x - 14, right: x + 14, top: y - 14, bottom: y + 14 };
  });
  const occupied = [...iconBounds, ...clusterBounds];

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
        left < box.right && right > box.left && y - 12 < box.bottom && y + 12 > box.top);
    });
    pin.dataset.labelSide = fit?.side ?? (icon.right + labelWidth + 4 <= width ? 'right' : 'left');
    pin.classList.toggle('label-overlaps', !fit);
    if (fit) occupied.push({ left: fit.left, right: fit.left + labelWidth, top: y - 12, bottom: y + 12 });
  });
}

function applyMapView(nextZoom, x, y) {
  const world = tileSize * 2 ** nextZoom;
  zoom = nextZoom;
  center = {
    x: ((x % world) + world) % world,
    y: Math.max(0, Math.min(world, y)),
  };
  renderMap();
}

function limitZoom(level) {
  return Math.max(minZoom, Math.min(maxZoom, level));
}

function setZoom(next) {
  if (!center) return;
  const level = limitZoom(next);
  const scale = 2 ** (level - zoom);
  applyMapView(level, center.x * scale, center.y * scale);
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

byId('reset-map').addEventListener('click', fitVenues);
byId('zoom-in').addEventListener('click', () => setZoom(zoom + 1));
byId('zoom-out').addEventListener('click', () => setZoom(zoom - 1));
new ResizeObserver(() => {
  if (!map.clientWidth) return;
  basemap?.resize();
  if (center) renderMap();
  else fitVenues();
}).observe(map);

let drag;
let pinch;
const dragThreshold = 5;

function endMapDrag() {
  drag = undefined;
  map.classList.remove('is-dragging');
}

map.addEventListener('pointerdown', (event) => {
  if (!center || pinch || !event.isPrimary || event.button !== 0) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, center, moved: false };
});
map.addEventListener('pointermove', (event) => {
  if (drag?.id !== event.pointerId) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!drag.moved) {
    if (Math.hypot(dx, dy) < dragThreshold) return;
    drag.moved = true;
    map.setPointerCapture(event.pointerId);
    map.classList.add('is-dragging');
  }
  applyMapView(zoom, drag.center.x - dx, drag.center.y - dy);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  map.addEventListener(type, (event) => {
    if (type === 'lostpointercapture' && event.target !== map) return;
    if (drag?.id === event.pointerId) endMapDrag();
  });
}
map.addEventListener('dragstart', (event) => event.preventDefault());

function pinchGeometry(touches) {
  const [first, second] = touches;
  const bounds = map.getBoundingClientRect();
  const dx = second.clientX - first.clientX;
  const dy = second.clientY - first.clientY;
  return {
    distance: Math.max(1, Math.hypot(dx, dy)),
    x: (first.clientX + second.clientX) / 2 - bounds.left - bounds.width / 2,
    y: (first.clientY + second.clientY) / 2 - bounds.top - bounds.height / 2,
  };
}

function mapTouches(event) {
  return Array.from(event.touches).filter((touch) => map.contains(touch.target));
}

map.addEventListener('touchstart', (event) => {
  const touches = mapTouches(event);
  if (!center || touches.length !== 2) return;
  event.preventDefault();
  endMapDrag();
  const gesture = pinchGeometry(touches);
  pinch = {
    distance: gesture.distance,
    zoom,
    x: center.x + gesture.x,
    y: center.y + gesture.y,
  };
}, { passive: false });

map.addEventListener('touchmove', (event) => {
  const touches = mapTouches(event);
  if (!pinch || touches.length !== 2) return;
  event.preventDefault();
  const gesture = pinchGeometry(touches);
  const level = limitZoom(pinch.zoom + Math.log2(gesture.distance / pinch.distance));
  const scale = 2 ** (level - pinch.zoom);
  applyMapView(level, pinch.x * scale - gesture.x, pinch.y * scale - gesture.y);
}, { passive: false });

map.addEventListener('touchend', (event) => {
  if (mapTouches(event).length < 2) pinch = undefined;
});
map.addEventListener('touchcancel', () => { pinch = undefined; });

function addVenue(venue) {
  const card = venueLink(venue, 'venue-card');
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
  byId('venue-list').append(card);

  if (!venue.location) return;
  const pin = venueLink(venue, 'pin');
  pin.setAttribute('aria-label', `${venue.name} 상세 정보`);
  pin.title = venue.name;
  const heart = element('span', '♥', 'pin-heart');
  heart.setAttribute('aria-hidden', 'true');
  const label = element('span', venue.name, 'pin-label');
  label.setAttribute('aria-hidden', 'true');
  pin.append(heart, label);
  pins.append(pin);
  markers.push({ venue, pin, label });
}

if (selectedVenueId === null) {
  loadDistrictLabels();
  loadBasemap();
}

try {
  const response = await fetch('./data/venues.json');
  if (!response.ok) throw new Error(`Venue data HTTP ${response.status}`);
  const { venues } = await response.json();
  if (selectedVenueId !== null) {
    const selected = venues.find(({ id }) => id === selectedVenueId);
    if (selected) showVenue(selected);
    else byId('detail-status').textContent = '이 예식장을 찾을 수 없어요.';
  } else {
    for (const venue of venues) addVenue(venue);
    byId('count').textContent = `${venues.length}곳`;
    if (markers.length && map.clientWidth) fitVenues();
    if (!markers.length) mapMessage.textContent = '지도에 표시할 예식장이 없어요';
  }
} catch (error) {
  console.error(error);
  if (selectedVenueId !== null) {
    byId('detail-status').textContent = '예식장 정보를 불러올 수 없어요.';
  } else {
    byId('load-error').hidden = false;
    mapMessage.textContent = '예식장 위치를 불러올 수 없어요';
  }
}
