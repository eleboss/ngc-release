"use strict";

const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const mobile = matchMedia("(max-width: 720px)");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, min, max) => Math.max(min, Math.min(max,v));
let zh = false;
const local = pair => pair[zh ? 1 : 0];

// Section navigation
const topbar = $(".topbar");
const menu = $("#menu");
const links = all("nav a");
const sections = links.map(link => $(link.hash));
function markSection() {
  topbar.classList.toggle("scrolled", window.scrollY > 22);
  let active = 0;
  sections.forEach((section, index) => {
    if (section.getBoundingClientRect().top <= topbar.offsetHeight + 24) active = index;
  });
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 3) {
    active = links.length - 1;
  }
  links.forEach((link,index) => {
    if (index === active) link.setAttribute("aria-current","location");
    else link.removeAttribute("aria-current");
  });
}
function setMenu(open) {
  topbar.classList.toggle("expanded",open);
  menu.setAttribute("aria-expanded",String(open));
}
menu.addEventListener("click", () => setMenu(!topbar.classList.contains("expanded")));
document.addEventListener("click", e => { if (!e.target.closest("#menu")) setMenu(false); });
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && topbar.classList.contains("expanded")) {
    setMenu(false);
    menu.focus();
  }
});
matchMedia("(max-width:950px)").addEventListener("change", () => setMenu(false));
window.addEventListener("scroll", markSection, {passive:true});
window.addEventListener("resize", markSection);
markSection();

// Concept illustration. All point positions are relative to the visible stage.
const gaze = $(".gaze");
const lens = $("#lens");
const lensImage = $(".lens-image");
const landscape = $(".land");
const playScan = $("#scan");
const widePath = [[.511,.717],[.568,.539],[.503,.395],[.548,.285],[.676,.417],[.833,.278],[.913,.404],[.839,.554],[.924,.646],[.762,.757],[.642,.684]];
const smallPath = [[.08,.62],[.245,.564],[.153,.396],[.365,.342],[.61,.473],[.824,.342],[.932,.514],[.812,.68],[.54,.748],[.394,.63]];
let waypoints, area, plate, destination = 4, moveFrame, wait, playing = false, drag;
let point = widePath[destination];

function measure() {
  area = gaze.getBoundingClientRect();
  const img = landscape.getBoundingClientRect();
  const w = Math.max(img.width, img.height * 1672/941);
  const h = w * 941/1672;
  const r = lens.clientWidth / 2;
  const zoom = mobile.matches ? 2.1 : 1.67;
  plate = { x:(w-img.width) * (mobile.matches ? .55 : .5), y:area.top-img.top, w,h,r,zoom };
  lensImage.style.backgroundSize = w * zoom + "px " + h * zoom + "px";
}
function focusAt(x,y) {
  const {r, zoom, w, h} = plate;
  const left = clamp(x*area.width,r+7,area.width-r-7);
  const top = clamp(y*area.height,Math.max(r+7,-plate.y+r/zoom),area.height-r-7);
  point = [left/area.width,top/area.height];
  lens.style.left = left + "px";
  lens.style.top = top + "px";
  const dx = clamp(r-(left+plate.x)*zoom,2*r-w*zoom,0);
  const dy = clamp(r-(top+plate.y)*zoom,2*r-h*zoom,0);
  lensImage.style.backgroundPosition = dx + "px " + dy + "px";
}
function plot() {
  measure();
  waypoints = mobile.matches ? smallPath : widePath;
  const pts = waypoints.map(([x,y]) => [area.width*x, area.height*y]);
  $("#route polyline").setAttribute("points", pts.map(p => p.join(",")).join(" "));
  const group = $("#route g");
  group.replaceChildren();
  for (const [x,y] of pts) {
    for (const [name, radius] of [["halo",7.2],["point",3.2]]) {
      const dot = document.createElementNS("http://www.w3.org/2000/svg","circle");
      dot.setAttribute("class",name);
      dot.setAttribute("r",mobile.matches ? radius*.8 : radius);
      dot.setAttribute("cx",x);
      dot.setAttribute("cy",y);
      group.append(dot);
    }
  }
  focusAt(...(destination >= 0 ? waypoints[destination] : point));
}
function stopScan() {
  cancelAnimationFrame(moveFrame);
  clearTimeout(wait);
  playing = false;
  playScan.setAttribute("aria-pressed","false");
  $("#scan use").setAttribute("href","#play");
}
function jumpTo(index) {
  destination = index;
  const start = performance.now();
  const [sx,sy] = point;
  const [tx,ty] = waypoints[index];
  function tick(t) {
    const n = reduced.matches ? 1 : clamp((t-start)/410,0,1);
    const f = n*n*(3-2*n);
    focusAt(sx+(tx-sx)*f,sy+(ty-sy)*f);
    if (n<1) moveFrame = requestAnimationFrame(tick);
    else if (playing) wait = setTimeout(() => jumpTo((destination+1)%waypoints.length),1150);
  }
  moveFrame = requestAnimationFrame(tick);
}
playScan.addEventListener("click", () => {
  if (playing) { stopScan(); return; }
  stopScan();
  playing = true;
  playScan.setAttribute("aria-pressed","true");
  $("#scan use").setAttribute("href","#pause");
  jumpTo((destination+1)%waypoints.length);
});
lens.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.button !== 0) return;
  stopScan();
  measure();
  lens.setPointerCapture(event.pointerId);
  drag = {id:event.pointerId, sx:event.clientX, sy:event.clientY, origin:point};
});
lens.addEventListener("pointermove", event => {
  if (event.pointerId !== drag?.id) return;
  const dx = event.clientX - drag.sx, dy = event.clientY - drag.sy;
  if (Math.hypot(dx,dy) < 3 && !drag.moved) return;
  destination = -1;
  drag.moved = true;
  focusAt(drag.origin[0]+dx/area.width,drag.origin[1]+dy/area.height);
});
lens.addEventListener("pointerup", event => {
  if (event.pointerId === drag?.id && !drag.moved) jumpTo((destination+1)%waypoints.length);
});
lens.addEventListener("lostpointercapture", () => { drag=null; });
lens.addEventListener("click", e => {
  if (e.detail === 0) {
    stopScan();
    jumpTo((destination+1)%waypoints.length);
  }
});
lens.addEventListener("keydown", event => {
  const delta = {ArrowUp:[0,-1],ArrowRight:[1,0],ArrowDown:[0,1],ArrowLeft:[-1,0]}[event.key];
  if (!delta && event.key !== "Home") return;
  event.preventDefault();
  stopScan();
  if (!delta) return jumpTo(4);
  destination = -1;
  focusAt(point[0]+delta[0]*.035,point[1]+delta[1]*.05);
});
new ResizeObserver(plot).observe(gaze);
new IntersectionObserver(([entry]) => { if (!entry.isIntersecting && playing) stopScan(); }).observe(gaze);
plot();

// Display crops from the paired views in the two panorama films.
const scenes = {
  haikou:{
    size:"21,339 × 23,444", mp:"500.27 MP", ratio:1149/1370,
    type:["Grayscale panorama","灰度全景"], name:["Haikou street","海口街区"],
    spots:[
      {x:21.73,y:53.57,name:["Pharmacy sign","药房招牌"],caption:["The strokes of the pharmacy name stand out against the shopfront in both views.","同一块药房招牌上，事件图勾勒出汉字笔画，灰度图还原了字与底色的明暗关系。"]},
      {x:37.14,y:53.45,name:["Entrance gate","入口大门"],caption:["Follow the vertical edges of the gateposts down to the square tiles at the entrance.","沿着门柱的竖直边缘向下看，可以辨认出入口处的方形地砖。"]},
      {x:82.46,y:50.03,name:["Bicycle","路边自行车"],caption:["Look for the two wheels of the bicycle leaning against the roadside railing.","留意路边栏杆旁的自行车，两个车轮的轮廓清晰可辨。"]},
      {x:35.81,y:15.23,name:["Balconies","高楼阳台"],caption:["The curve of the balcony repeats from floor to floor above the street.","从街道抬高视线，能看到楼面上逐层重复的弧形阳台。"]}
    ]
  },
  shenzhen:{
    size:"20,893 × 16,070", mp:"335.75 MP", ratio:1600/1231,
    type:["Event panorama","事件全景"], name:["Shenzhen campus","深圳校园"],
    spots:[
      {x:54.42,y:8.94,name:["Window frames","窗格"],caption:["Individual window frames run across several floors of the campus building.","沿着教学楼的外立面，可以分辨出多个楼层上逐一排列的窗格。"]},
      {x:86.01,y:25.48,name:["Façade braces","立面斜撑"],caption:["The diagonal braces meet the horizontal beams to form a row of triangles.","斜撑与横梁相接，在建筑立面上形成一排三角形。"]},
      {x:58.59,y:41.44,name:["Inscription","石刻文字"],caption:["The four carved characters 自强不息 appear along the sloping edge of the stone.","沿着石碑斜向延伸的边缘，可以读出“自强不息”四个字。"]},
      {x:13.82,y:36.25,name:["Parked car","路边汽车"],caption:["The event image outlines the spokes of the wheels on the parked car.","事件图勾勒出路边汽车的轮辐。"]}
    ]
  }
};
let scene = "haikou", spot = 0;
const map = $("#map"), spots = $("#spots");
const detail = $("#detail"), lightbox = $("#lightbox");
const split = $('input[name="split"]');
// Keep the previous selection covered until both images belong to the new location.
function watchImages(container) {
  const images = [...container.querySelectorAll("img")];
  const sync = () => {
    const failed = images.some(img => img.complete && !img.naturalWidth);
    const pending = images.some(img => !img.complete);
    container.classList.toggle("failed",failed);
    container.setAttribute("aria-busy",String(!failed && pending));
  };
  images.forEach(img => {
    img.addEventListener("load",sync);
    img.addEventListener("error",sync);
  });
  container.querySelector(".load-status button").addEventListener("click", () => {
    for (const img of images) {
      if (img.complete && !img.naturalWidth) img.src = img.src;
    }
    sync();
  });
  return sync;
}
const syncComparison = watchImages(detail);
const syncOverview = watchImages($(".map-space"));
function matchSplit() {
  const v = Number(split.value);
  detail.style.setProperty("--split", v+"%");
  $(".photo-tag.left").style.visibility = v < 28 ? "hidden" : "";
  $(".photo-tag.right").style.visibility = v > 72 ? "hidden" : "";
  split.setAttribute("aria-valuetext",zh ? "事件图 "+v+"%" : v+"% events");
}
split.addEventListener("input", matchSplit);
function selectSpot(index) {
  spot = index;
  const item = scenes[scene].spots[spot];
  const stem = "assets/"+scene+"-"+spot;
  for (const side of ["gray","event"]) {
    const view = $(side === "gray" ? ".gray" : ".events");
    const path = stem+"-"+side+".webp";
    if (view.getAttribute("src") !== path) view.src = path;
    view.alt = local(item.name) + " · " + local(side === "gray" ? ["Grayscale","灰度重建"] : ["Events","事件图"]);
  }
  syncComparison();
  $("#spot-caption").textContent = local(item.caption);
  $("#detail-name").textContent = local(scenes[scene].name)+" · "+local(item.name);
  all("[data-spot]").forEach(btn => btn.setAttribute("aria-pressed", String(+btn.dataset.spot === spot)));
}
function updateScene(key, index=0) {
  scene = key;
  const data = scenes[scene];
  all("[data-scene]").forEach(btn => btn.setAttribute("aria-pressed", String(btn.dataset.scene === scene)));
  $("#scene-mp").textContent = data.mp;
  $("#scene-type").textContent = local(data.type);
  $("#scene-size").textContent = data.size;
  const overview = $("#map img");
  const path = "assets/"+key+".webp";
  if (overview.getAttribute("src") !== path) overview.src = path;
  syncOverview();
  overview.alt = local(data.name)+" · "+local(data.type);
  overview.style.aspectRatio = data.ratio;
  map.style.setProperty("--ratio",data.ratio);
  $(".pins").replaceChildren();
  spots.replaceChildren();
  data.spots.forEach((s,i) => {
    const pin = document.createElement("button"), button = document.createElement("button");
    pin.type = button.type = "button";
    pin.style.left = s.x+"%";
    pin.style.top = s.y+"%";
    pin.setAttribute("aria-label",local(s.name));
    pin.title = local(s.name);
    const thumb = new Image(80,60);
    thumb.loading = "lazy";
    thumb.src = "assets/"+key+"-"+i+"-gray.webp";
    thumb.alt = "";
    button.append(thumb,local(s.name));
    for (const control of [pin,button]) {
      control.dataset.spot = i;
      control.addEventListener("click", () => selectSpot(i));
    }
    $(".pins").append(pin);
    spots.append(button);
  });
  selectSpot(index);
  matchSplit();
}
all("[data-scene]").forEach(btn => btn.addEventListener("click", () => {
  if (scene !== btn.dataset.scene) {
    split.value = 50;
    updateScene(btn.dataset.scene);
  }
}));
$("#enlarge").addEventListener("click", () => {
  lightbox.append(detail);
  lightbox.showModal();
  split.focus();
});
lightbox.addEventListener("close", () => {
  spots.before(detail);
  $("#enlarge").focus({preventScroll:true});
});

// Hardware callouts and their matching text
function setPart(name) {
  all("[data-part]").forEach(btn => btn.setAttribute("aria-pressed",String(btn.dataset.part===name)));
  all("[data-info]").forEach(btn => {
    const selected = btn.dataset.info === name;
    btn.setAttribute("aria-expanded",String(selected));
    $("#info-"+btn.dataset.info).hidden = !selected;
  });
}
all("[data-part]").forEach(btn => btn.addEventListener("click", () => setPart(btn.dataset.part)));
all("[data-info]").forEach(btn => btn.addEventListener("click", () =>
  setPart(btn.getAttribute("aria-expanded")==="true" ? "" : btn.dataset.info)));

// Manuscript medians across the same 35 scans, with separate scales and units.
const metrics = {
  gray: {
    rows: [["GigaStitch",1.78],["OpenStitching",34.73],["EPBA",143.60]],
    unit: " px",
    title: ["Median landmark transfer RMSE","地标转移误差的中位数（RMSE）"],
    finding: ["GigaStitch aligned overlapping grayscale views more closely than both alternatives in all 35 scans. Its median error was 1.78 pixels, 94.9% below OpenStitching’s.","在 35 次扫描中，GigaStitch 每次都能更准确地对齐重叠灰度图。误差中位数为 1.78 像素，比 OpenStitching 低 94.9%。"],
    note: ["Measured in source pixels across 2,699 overlapping image pairs. The EPBA value is an estimate from interpolated rotations.","基于 2,699 对重叠图像，以原图像素计。EPBA 的数值由插值后的旋转量估算。"]
  },
  events: {
    rows: [["GigaStitch",3.72],["EROAM",21.22],["CMax-SLAM",24.66]],
    unit: "°",
    title: ["Median viewing direction error","视线方向误差中位数"],
    finding: ["GigaStitch recovered the viewing direction more accurately than either comparison method in all 35 scans. Its median angular error was 3.72°.","在全部 35 次扫描中，GigaStitch 估计的视线方向都最接近振镜反馈。角度误差中位数为 3.72°。"],
    note: ["For each scan, we averaged angular errors relative to mirror feedback on rows held out of global alignment.","在未参与全局配准的扫描行上，以实测振镜反馈为参考，先计算每次扫描的平均角度误差。"]
  }
};
let metric = "gray";
function showMetric(key) {
  metric = key;
  const m = metrics[key];
  all("[data-metric]").forEach(button => button.setAttribute("aria-pressed",String(button.dataset.metric === key)));
  $("#measure").textContent = local(m.title);
  $("#finding").textContent = local(m.finding);
  $("#metric-note").textContent = local(m.note);
  const max = Math.max(...m.rows.map(row => row[1]));
  $("#results").replaceChildren(...m.rows.map(([name, value]) => {
    const row = document.createElement("li");
    const line = document.createElement("i");
    line.style.setProperty("--width",value / max * 100 + "%");
    const number = document.createElement("strong");
    number.textContent = value.toFixed(2)+m.unit;
    row.append(name,line,number);
    return row;
  }));
}
all("[data-metric]").forEach(button => button.addEventListener("click", () => showMetric(button.dataset.metric)));

// Media files are fetched on demand and released when the dialog is dismissed.
const player = $("#player"), video = $("#player video");
function showFilm(btn) {
  stopScan();
  player.classList.remove("failed");
  player.classList.add("loading");
  const stem = "films/"+btn.dataset.film;
  $("#video-title").textContent = btn.dataset.film === "overview"
    ? local(["How NGC builds a panorama","NGC 如何生成全景"])
    : document.getElementById(btn.getAttribute("aria-labelledby")).textContent;
  $(".video-link").href = stem+".mp4";
  for (const lang of ["en","zh"]) {
    const t = document.createElement("track");
    t.kind = "captions";
    t.label = lang === "en" ? "English" : "中文";
    t.srclang = lang;
    t.src = stem+"."+lang+".vtt";
    t.default = lang === (zh ? "zh" : "en");
    video.append(t);
  }
  video.src = stem+".mp4";
  player.showModal();
  video.play().catch(() => {
    if (player.open && video.error) player.classList.add("failed");
  });
}
all("[data-film]").forEach(btn => btn.addEventListener("click", () => showFilm(btn)));
video.addEventListener("loadeddata",() => player.classList.remove("loading"));
video.addEventListener("error",() => player.classList.add("failed"));
player.addEventListener("close", () => {
  video.pause();
  video.removeAttribute("src");
  video.replaceChildren();
  video.load();
});
all("dialog").forEach(dialog => {
  dialog.querySelector(".close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
});

// Default to the manuscript language. Save a reader's explicit choice locally.
const langButton = $("#language");
const translations = all("[data-zh]").map(el => [el,el.textContent,el.dataset.zh]);
const labels = all("[data-aria-zh]").map(el => [el,el.getAttribute("aria-label"),el.dataset.ariaZh]);
function setLanguage(enabled) {
  zh = enabled;
  document.documentElement.lang = zh ? "zh-Hans" : "en";
  document.title = local(["Seeing Fast, Wide, and Far | Neuromorphic Gigapixel Camera","看得快，看得广，看得远 | 神经形态十亿像素相机"]);
  for (const [el,enText,zhText] of translations) el.textContent = zh ? zhText : enText;
  for (const [el,enText,zhText] of labels) el.setAttribute("aria-label",zh ? zhText : enText);
  const head = $(".hardware img");
  head.dataset.altEn ??= head.alt;
  head.alt = zh ? head.dataset.altZh : head.dataset.altEn;
  langButton.setAttribute("aria-label",zh ? "Switch to English" : "切换到中文");
  $("#language span").lang = zh ? "en" : "zh-Hans";
  $("#language span").textContent = zh ? "EN" : "中文";
  updateScene(scene,spot);
  showMetric(metric);
  markSection();
}
langButton.addEventListener("click", () => {
  setLanguage(!zh);
  try { localStorage.setItem("ngc-language",zh ? "zh" : "en"); } catch {}
});
let preference = "en";
try { preference = localStorage.getItem("ngc-language"); } catch {}
setLanguage(preference==="zh");
