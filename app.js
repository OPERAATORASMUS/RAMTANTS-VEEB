const albumLabels = { urituse: "Üritus", labimangu: "Läbimäng" };
const targetRows = {
  small: [152, 187, 135, 174, 205, 161],
  medium: [198, 238, 178, 218, 263, 205],
  large: [228, 286, 193, 252, 310, 235, 274],
};

const grid = document.querySelector("#photo-grid");
const totalLabel = document.querySelector("#photo-total");
const tabs = [...document.querySelectorAll(".album-tab")];
const lightbox = document.querySelector("#lightbox");
const lightboxImage = document.querySelector("#lightbox-image");
const lightboxCounter = document.querySelector("#lightbox-counter");
const lightboxDownload = document.querySelector("#lightbox-download");
let albums = {};
let activeAlbum = "urituse";
let activePhotoIndex = 0;
let layoutFrame = 0;
let currentCards = [];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function chooseFrame(photo, index) {
  const aspect = photo.width / photo.height;
  const seed = (index * 7 + Math.round(photo.focusX * 100)) % 5;
  let frameAspect;
  if (index % 4 === 1) {
    frameAspect = clamp(aspect, 0.68, 2.15);
  } else if (aspect < 0.86) {
    frameAspect = [0.72, 0.8, 0.92, 0.76, 0.88][seed];
  } else if (aspect > 1.35) {
    frameAspect = [1.32, 1.55, 1.72, 1.42, 1.84][seed];
  } else {
    frameAspect = [0.9, 1.08, 1.25, 1.38, 0.98][seed];
  }

  const visibleWidth = Math.min(1, frameAspect / aspect);
  const visibleHeight = Math.min(1, aspect / frameAspect);
  const positionX = visibleWidth < 1
    ? clamp((photo.focusX - visibleWidth / 2) / (1 - visibleWidth), 0, 1)
    : 0.5;
  const positionY = visibleHeight < 1
    ? clamp((photo.focusY - visibleHeight / 2) / (1 - visibleHeight), 0, 1)
    : 0.5;

  return { frameAspect, positionX, positionY };
}

function layoutMosaic() {
  if (!currentCards.length || !albums[activeAlbum]) return;
  const width = grid.clientWidth;
  const rowTargets = width < 560 ? targetRows.small : width < 900 ? targetRows.medium : targetRows.large;
  const minimumLastRow = width < 560 ? 2 : 3;
  const specs = albums[activeAlbum].map((photo, index) => ({
    photo,
    index,
    ...chooseFrame(photo, index),
  }));

  let cursor = 0;
  let rowIndex = 0;
  const fragment = document.createDocumentFragment();
  while (cursor < specs.length) {
    const remaining = specs.length - cursor;
    const finishAlbum = remaining <= minimumLastRow;
    const targetHeight = rowTargets[rowIndex % rowTargets.length];
    const row = [];
    let aspectTotal = 0;

    while (cursor < specs.length) {
      const next = specs[cursor];
      if (!finishAlbum && row.length >= minimumLastRow) {
        const heightBefore = width / aspectTotal;
        const heightAfter = width / (aspectTotal + next.frameAspect);
        if (Math.abs(heightBefore - targetHeight) <= Math.abs(heightAfter - targetHeight)) break;
      }
      row.push(next);
      aspectTotal += next.frameAspect;
      cursor += 1;
    }

    const rowHeight = width / aspectTotal;
    const rowElement = document.createElement("div");
    rowElement.className = "photo-row";
    rowElement.style.height = `${rowHeight}px`;
    let usedWidth = 0;

    row.forEach((item, index) => {
      const card = currentCards[item.index];
      const cardWidth = index === row.length - 1 ? width - usedWidth : rowHeight * item.frameAspect;
      card.style.flexBasis = `${cardWidth}px`;
      card.style.width = `${cardWidth}px`;
      card.style.height = "100%";
      card.style.setProperty("--object-position", `${item.positionX * 100}% ${item.positionY * 100}%`);
      usedWidth += cardWidth;
      rowElement.append(card);
    });

    fragment.append(rowElement);
    rowIndex += 1;
  }
  grid.replaceChildren(fragment);
}

function scheduleLayout() {
  cancelAnimationFrame(layoutFrame);
  layoutFrame = requestAnimationFrame(layoutMosaic);
}

function makeCard(photo, index) {
  const article = document.createElement("article");
  article.className = "photo-card";

  const preview = document.createElement("div");
  preview.className = "photo-preview";

  const openButton = document.createElement("button");
  openButton.className = "photo-open";
  openButton.type = "button";
  openButton.setAttribute("aria-label", `Ava ${albumLabels[activeAlbum].toLowerCase()}i foto ${index + 1} suuremalt`);

  const image = document.createElement("img");
  image.src = photo.thumb;
  image.alt = `RaM Tants 15 · ${albumLabels[activeAlbum]} · foto ${index + 1}`;
  image.loading = "lazy";
  image.decoding = "async";
  openButton.addEventListener("click", () => openLightbox(index));
  openButton.append(image);
  preview.append(openButton);
  article.append(preview);
  return article;
}

function renderAlbum() {
  const photos = albums[activeAlbum] || [];
  currentCards = photos.map((photo, index) => makeCard(photo, index));
  grid.replaceChildren(...currentCards);
  grid.setAttribute("aria-labelledby", activeAlbum === "urituse" ? "tab-event" : "tab-rehearsal");
  totalLabel.textContent = `${photos.length} fotot`;
  scheduleLayout();
}

function setAlbum(album, updateUrl = true) {
  if (!albums[album]) return;
  activeAlbum = album;
  tabs.forEach((tab) => {
    const selected = tab.dataset.album === album;
    tab.classList.toggle("is-active", selected);
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
  renderAlbum();
  if (updateUrl && window.location.protocol !== "file:") {
    const url = new URL(window.location.href);
    url.searchParams.set("album", album);
    window.history.replaceState({}, "", url);
  }
}

function openLightbox(index) {
  activePhotoIndex = index;
  updateLightbox();
  lightbox.showModal();
}

function updateLightbox() {
  const photos = albums[activeAlbum] || [];
  const photo = photos[activePhotoIndex];
  if (!photo) return;
  lightboxImage.src = photo.src;
  lightboxImage.alt = `RaM Tants 15 · ${albumLabels[activeAlbum]} · foto ${activePhotoIndex + 1}`;
  lightboxDownload.href = photo.src;
  lightboxDownload.download = photo.name;
  lightboxCounter.textContent = `${activePhotoIndex + 1} / ${photos.length}`;
}

function moveLightbox(direction) {
  const photos = albums[activeAlbum] || [];
  activePhotoIndex = (activePhotoIndex + direction + photos.length) % photos.length;
  updateLightbox();
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => setAlbum(tab.dataset.album));
  tab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const nextTab = tabs[(index + (event.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    nextTab.focus();
    setAlbum(nextTab.dataset.album);
  });
});

window.addEventListener("resize", scheduleLayout, { passive: true });
document.querySelector(".lightbox-close").addEventListener("click", () => lightbox.close());
document.querySelector(".lightbox-prev").addEventListener("click", () => moveLightbox(-1));
document.querySelector(".lightbox-next").addEventListener("click", () => moveLightbox(1));
lightbox.addEventListener("click", (event) => {
  if (event.target === lightbox) lightbox.close();
});
document.addEventListener("keydown", (event) => {
  if (!lightbox.open) return;
  if (event.key === "ArrowLeft") moveLightbox(-1);
  if (event.key === "ArrowRight") moveLightbox(1);
});

try {
  const data = window.RAMTANTS_PHOTOS;
  if (!data?.categories) throw new Error("Pildinimekiri puudub.");
  albums = data.categories;
  Object.entries(albums).forEach(([album, photos]) => {
    document.querySelector(`[data-count="${album}"]`).textContent = photos.length;
  });
  const requestedAlbum = new URLSearchParams(window.location.search).get("album");
  setAlbum(albums[requestedAlbum] ? requestedAlbum : "urituse", false);
} catch (error) {
  grid.innerHTML = '<p class="noscript">Piltide laadimine ebaõnnestus. Kontrolli, et photos.js oleks samas kaustas index.html failiga.</p>';
  totalLabel.textContent = "";
}
