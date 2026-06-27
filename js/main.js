import { initViewer, switchBaseMap } from './mapInit.js';
import { LayerManager } from './layerManager.js';
import { formatDate, loadHTMLComponent, fetchJSON } from './common.js';
import { createDistanceMeasure } from './measureTool.js';
import { createDrawTool } from './drawTool.js';

let viewer, layerManager;
let LINES = [];
let STATION_MAP = [];
const activeEntities = [];
const stationEntities = [];
const lineEntities = [];
const highlightEntities = [];
const surroundEntities = [];
const aroundEntities = [];
const routeEntities = [];
const trainEntities = [];
let trainAnimations = [];
let selectedStationId = null;
let currentMode = 'lines';
let selectedLineIds = new Set();
let selectedStationLine = null;

let isPlaying = false;
let playTimer = null;
let currentPlayYear = 2011;

const ALERT_DATA = [
    {
        id: 1,
        level: 'high',
        title: '2号线客流预警',
        station: '光谷广场站',
        time: '2024-04-10 08:30',
        desc: '早高峰客流持续增长，已启动限流措施'
    },
    {
        id: 2,
        level: 'medium',
        title: '4号线设备维护',
        station: '武昌火车站',
        time: '2024-04-10 14:00',
        desc: '自动扶梯维护，持续2小时'
    },
    {
        id: 3,
        level: 'low',
        title: '6号线大客流',
        station: '东风公司站',
        time: '2024-04-10 18:00',
        desc: '晚高峰客流增大，已增加安保人员'
    }
];

const AMAP_KEY = '3109475dc45ee3da4d3df0084fb3494d';
let placeSearch = null;
let transfer = null;
let amapMap = null;

const HISTORY_TIMELINE = [
    { year: '2011.9', yearNum: 2011.75, label: '2011.9', milestone: '1号线二期开通' },
    { year: '2013.9', yearNum: 2013.75, label: '2013.9', milestone: '2号线开通' },
    { year: '2016.11', yearNum: 2016.9, label: '2016.11', milestone: '3号线开通，总里程97公里' },
    { year: '2018.12', yearNum: 2018.95, label: '2018.12', milestone: '7号线、11号线开通' },
    { year: '2020.12', yearNum: 2020.95, label: '2020.12', milestone: '8号线二期开通' },
    { year: '2020.12', yearNum: 2020.95, label: '2020.12', milestone: '多条线路延伸' },
    { year: '2021.4', yearNum: 2021.3, label: '2021.4', milestone: '16号线开通' },
    { year: '2025+', yearNum: 2025, label: '2025+', milestone: '持续扩展中' }
];

const AROUND_DATA = {
    hospital: [
        { name: '武汉市中心医院', desc: '三甲医院', dist: '320m' },
        { name: '同济医院', desc: '综合三甲', dist: '580m' },
        { name: '协和医院', desc: '综合三甲', dist: '750m' },
        { name: '亚洲心脏病医院', desc: '专科医院', dist: '900m' },
    ],
    restaurant: [
        { name: '海底捞火锅', desc: '人均120元', dist: '180m' },
        { name: '肯德基', desc: '快餐', dist: '250m' },
        { name: '麦当劳', desc: '快餐', dist: '280m' },
        { name: '星巴克', desc: '咖啡', dist: '350m' },
        { name: '必胜客', desc: '西餐', dist: '420m' },
    ],
    hotel: [
        { name: '武汉洲际酒店', desc: '五星级', dist: '450m' },
        { name: '万达嘉华酒店', desc: '五星级', dist: '600m' },
        { name: '7天连锁酒店', desc: '经济型', dist: '200m' },
        { name: '如家酒店', desc: '经济型', dist: '320m' },
    ],
    bus: [
        { name: '解放大道地铁站', desc: '1路/2路/3路', dist: '50m' },
        { name: '中山公园站', desc: '4路/5路', dist: '200m' },
        { name: '武商路站', desc: '6路/7路/8路', dist: '350m' },
        { name: '青年路站', desc: '9路/10路', dist: '500m' },
    ]
};

const GCJ_A = 6378245.0;
const GCJ_EE = 0.00669342162296594323;

function outOfChina(lon, lat) {
    if (lon < 72.004 || lon > 137.8347) return true;
    if (lat < 0.8293 || lat > 55.8271) return true;
    return false;
}

function transformLat(x, y) {
    let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
    ret += (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0;
    ret += (20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin(y / 3.0 * Math.PI)) * 2.0 / 3.0;
    ret += (160.0 * Math.sin(y / 12.0 * Math.PI) + 320 * Math.sin(y * Math.PI / 30.0)) * 2.0 / 3.0;
    return ret;
}

function transformLon(x, y) {
    let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
    ret += (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0;
    ret += (20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin(x / 3.0 * Math.PI)) * 2.0 / 3.0;
    ret += (150.0 * Math.sin(x / 12.0 * Math.PI) + 300.0 * Math.sin(x / 30.0 * Math.PI)) * 2.0 / 3.0;
    return ret;
}

function wgs84ToGcj02(lon, lat) {
    if (outOfChina(lon, lat)) return [lon, lat];
    let dLat = transformLat(lon - 105.0, lat - 35.0);
    let dLon = transformLon(lon - 105.0, lat - 35.0);
    const radLat = lat / 180.0 * Math.PI;
    let magic = Math.sin(radLat);
    magic = 1 - GCJ_EE * magic * magic;
    const sqrtMagic = Math.sqrt(magic);
    dLat = (dLat * 180.0) / ((GCJ_A * (1 - GCJ_EE)) / (magic * sqrtMagic) * Math.PI);
    dLon = (dLon * 180.0) / (GCJ_A / sqrtMagic * Math.cos(radLat) * Math.PI);
    const mgLat = lat + dLat;
    const mgLon = lon + dLon;
    return [mgLon, mgLat];
}

function el(id) {
    const e = document.getElementById(id);
    if (!e) console.warn(`DOM element not found: ${id}`);
    return e;
}

function clearEntities(collection) {
    collection.forEach(e => viewer.entities.remove(e));
    collection.length = 0;
}

function getStationById(id) {
    return STATION_MAP[id];
}

function createMarkerColor(station) {
    if (station.congestion >= 0.85) return '#ef4444';
    if (station.congestion >= 0.65) return '#f59e0b';
    return '#22c55e';
}

function drawStationSegment(station, color) {
    const stationColor = Cesium.Color.fromCssColorString(color || createMarkerColor(station));
    const markers = [
        { offset: 50, size: 10, alpha: 1 },
        { offset: 40, size: 7, alpha: 0.6 },
        { offset: 30, size: 5, alpha: 0.3 }
    ];
    markers.forEach(item => {
        const point = viewer.entities.add({
            position: Cesium.Cartesian3.fromDegrees(station.lon, station.lat, item.offset),
            point: {
                pixelSize: item.size,
                color: stationColor.withAlpha(item.alpha),
                outlineColor: Cesium.Color.WHITE,
                outlineWidth: 1.5,
                disableDepthTestDistance: Number.POSITIVE_INFINITY
            },
            stationId: station.id,
            entityType: 'station'
        });
        stationEntities.push(point);
    });
    const label = viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(station.lon, station.lat, 55),
        label: {
            text: station.id,
            font: 'bold 11px "Microsoft YaHei", sans-serif',
            fillColor: Cesium.Color.WHITE,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 2,
            pixelOffset: new Cesium.Cartesian2(0, -15),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            show: false
        },
        stationId: station.id,
        entityType: 'station'
    });
    stationEntities.push(label);
}

function drawLine(line, shownStations = new Set(), withStations = true) {
    if (!line.stations || line.stations.length < 2) return;
    const positions = line.stations.map(s =>
        Cesium.Cartesian3.fromDegrees(s.lon, s.lat, 50)
    );
    // 统一绘制一层，宽度适中，带发光效果
    const lineEntity = viewer.entities.add({
        polyline: {
            positions,
            width: 8,
            material: new Cesium.PolylineGlowMaterialProperty({
                color: Cesium.Color.fromCssColorString(line.color).withAlpha(0.85),
                glowPower: 0.25
            }),
            clampToGround: false,
            disableDepthTestDistance: Number.POSITIVE_INFINITY
        },
        name: line.name,
        lineId: line.id,
        entityType: 'line'
    });
    lineEntities.push(lineEntity);
    if (withStations) {
        line.stations.forEach(station => {
            if (!shownStations.has(station.id)) {
                drawStationSegment(station, line.color);
                shownStations.add(station.id);
            }
        });
    }
}

function showAllLines() {
    clearEntities(lineEntities);
    clearEntities(stationEntities);
    clearTrains();
    const shownStations = new Set();
    LINES.forEach(line => drawLine(line, shownStations));
    startTrains(LINES);
}

function showSelectedLines() {
    clearEntities(lineEntities);
    clearEntities(stationEntities);
    clearTrains();
    const shownStations = new Set();
    const selectedLines = LINES.filter(l => selectedLineIds.has(l.id));
    selectedLines.forEach(line => drawLine(line, shownStations));
    startTrains(selectedLines);
}

function clearTrains() {
    trainAnimations.forEach(anim => {
        if (anim.callback) viewer.clock.onTick.removeEventListener(anim.callback);
    });
    trainAnimations = [];
    clearEntities(trainEntities);
}

function startTrains(lines) {
    if (!viewer || !lines || lines.length === 0) return;
    
    lines.forEach(line => {
        if (!line.stations || line.stations.length < 2) return;
        
        const numTrains = Math.min(3, Math.max(1, Math.floor(line.stations.length / 3)));
        
        for (let i = 0; i < numTrains; i++) {
            createTrainAnimation(line, i, numTrains);
        }
    });
}

function createTrainAnimation(line, trainIndex, totalTrains) {
    const stations = line.stations;
    if (stations.length < 2) return;
    
    const totalLength = stations.length - 1;
    const startOffset = (trainIndex / totalTrains) * totalLength;
    
    const trainEntity = viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(stations[0].lon, stations[0].lat, 80),
        point: {
            pixelSize: 12,
            color: Cesium.Color.fromCssColorString(line.color),
            outlineColor: Cesium.Color.WHITE,
            outlineWidth: 2,
            disableDepthTestDistance: Number.POSITIVE_INFINITY
        },
        ellipse: {
            semiMinorAxis: 80,
            semiMajorAxis: 80,
            material: Cesium.Color.fromCssColorString(line.color).withAlpha(0.4),
            height: 50
        },
        entityType: 'train',
        lineId: line.id,
        lineName: line.name,
        trainIndex: trainIndex
    });
    trainEntities.push(trainEntity);
    
    const tailEntity = viewer.entities.add({
        polyline: {
            positions: [
                Cesium.Cartesian3.fromDegrees(stations[0].lon, stations[0].lat, 80),
                Cesium.Cartesian3.fromDegrees(stations[0].lon, stations[0].lat, 80)
            ],
            width: 6,
            material: new Cesium.PolylineGlowMaterialProperty({
                color: Cesium.Color.fromCssColorString(line.color).withAlpha(0.6),
                glowPower: 0.5
            }),
            clampToGround: false,
            disableDepthTestDistance: Number.POSITIVE_INFINITY
        }
    });
    trainEntities.push(tailEntity);
    
    let currentProgress = startOffset;
    let direction = 1;
    const speed = 0.004 + Math.random() * 0.003;
    const tailLength = 0.08;
    const tailPositions = [];
    
    const callback = () => {
        currentProgress += speed * direction;
        
        if (currentProgress >= totalLength) {
            currentProgress = totalLength;
            direction = -1;
        } else if (currentProgress <= 0) {
            currentProgress = 0;
            direction = 1;
        }
        
        const segIndex = Math.floor(currentProgress);
        const segFrac = currentProgress - segIndex;
        
        const startStation = stations[Math.min(segIndex, stations.length - 1)];
        const endStation = stations[Math.min(segIndex + 1, stations.length - 1)];
        
        if (!startStation || !endStation) return;
        
        const lon = startStation.lon + (endStation.lon - startStation.lon) * segFrac;
        const lat = startStation.lat + (endStation.lat - startStation.lat) * segFrac;
        
        const currentPos = Cesium.Cartesian3.fromDegrees(lon, lat, 80);
        trainEntity.position = currentPos;
        
        let tailProgress = currentProgress - tailLength * direction;
        tailProgress = Math.max(0, Math.min(totalLength, tailProgress));
        const tailSegIndex = Math.floor(tailProgress);
        const tailSegFrac = tailProgress - tailSegIndex;
        const tailStart = stations[Math.min(tailSegIndex, stations.length - 1)];
        const tailEnd = stations[Math.min(tailSegIndex + 1, stations.length - 1)];
        if (tailStart && tailEnd) {
            const tailLon = tailStart.lon + (tailEnd.lon - tailStart.lon) * tailSegFrac;
            const tailLat = tailStart.lat + (tailEnd.lat - tailStart.lat) * tailSegFrac;
            tailEntity.polyline.positions = [
                Cesium.Cartesian3.fromDegrees(tailLon, tailLat, 80),
                currentPos
            ];
        }
    };
    
    viewer.clock.onTick.addEventListener(callback);
    trainAnimations.push({ callback, lineId: line.id });
}

function toggleLine(lineId) {
    if (selectedLineIds.has(lineId)) {
        selectedLineIds.delete(lineId);
    } else {
        selectedLineIds.add(lineId);
    }
    updateLineButtons();
    showSelectedLines();
    updateSelectAllCheckbox();
}

function selectAllLines(checked) {
    if (checked) {
        LINES.forEach(line => selectedLineIds.add(line.id));
    } else {
        selectedLineIds.clear();
    }
    updateLineButtons();
    showSelectedLines();
}

function updateSelectAllCheckbox() {
    const checkbox = el('selectAllLines');
    if (!checkbox) return;
    checkbox.checked = selectedLineIds.size === LINES.length;
}

function updateLineButtons() {
    document.querySelectorAll('.line-btn').forEach(btn => {
        const lineId = btn.dataset.lineId;
        btn.classList.toggle('active', selectedLineIds.has(lineId));
    });
}

function buildLineButtons() {
    const container = el('lineButtons');
    if (!container) return;
    container.innerHTML = '';
    LINES.forEach(line => {
        const btn = document.createElement('button');
        btn.className = 'line-btn active';
        btn.dataset.lineId = line.id;
        selectedLineIds.add(line.id);
        btn.innerHTML = `
            <span class="line-color" style="background:${line.color}; color:${line.color}"></span>
            <span>${line.name}</span>
        `;
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleLine(line.id);
        });
        container.appendChild(btn);
    });
}

function buildTimelineDots() {
    const dotsContainer = el('timelineDots');
    const labelsContainer = el('timelineLabels');
    if (!dotsContainer || !labelsContainer) return;
    dotsContainer.innerHTML = '';
    labelsContainer.innerHTML = '';
    HISTORY_TIMELINE.forEach((item) => {
        const dot = document.createElement('div');
        dot.className = 'timeline-dot';
        dotsContainer.appendChild(dot);
        const label = document.createElement('span');
        label.textContent = item.label;
        labelsContainer.appendChild(label);
    });
}

let lastHistoryYear = 2011;
let historyDrawnLines = new Set();

function updateHistoryDisplay(yearNum) {
    currentPlayYear = yearNum;
    const filteredLines = LINES.filter(line => line.year <= yearNum);
    const newLineIds = new Set(filteredLines.map(l => l.id));
    
    filteredLines.forEach(line => {
        if (!historyDrawnLines.has(line.id)) {
            const shownStations = new Set();
            drawLine(line, shownStations);
            historyDrawnLines.add(line.id);
        }
    });
    
    let hasLineRemoved = false;
    historyDrawnLines.forEach(id => {
        if (!newLineIds.has(id)) {
            hasLineRemoved = true;
        }
    });
    
    if (hasLineRemoved) {
        clearEntities(lineEntities);
        clearEntities(stationEntities);
        clearTrains();
        historyDrawnLines.clear();
        const shownStations = new Set();
        filteredLines.forEach(line => drawLine(line, shownStations));
        historyDrawnLines = new Set(filteredLines.map(l => l.id));
    }
    
    if (Math.abs(yearNum - lastHistoryYear) > 0.3) {
        startTrains(filteredLines);
        lastHistoryYear = yearNum;
    }
    
    updateTimelineUI(yearNum);
    updateHistoryInfo(yearNum);
}

function resetHistoryState() {
    historyDrawnLines.clear();
    lastHistoryYear = 2011;
    clearEntities(lineEntities);
    clearEntities(stationEntities);
    clearTrains();
}

function updateTimelineUI(yearNum) {
    const minYear = 2011;
    const maxYear = 2025.5;
    const percent = ((yearNum - minYear) / (maxYear - minYear)) * 100;
    const clamped = Math.max(0, Math.min(100, percent));
    const progress = el('timelineProgress');
    const thumb = el('timelineThumb');
    if (progress) progress.style.width = clamped + '%';
    if (thumb) thumb.style.left = clamped + '%';
    const dots = document.querySelectorAll('.timeline-dot');
    dots.forEach((dot, idx) => {
        const dotYear = HISTORY_TIMELINE[idx]?.yearNum || 2011;
        dot.classList.toggle('active', yearNum >= dotYear);
    });
    const totalSec = 104;
    const currentSec = Math.floor((yearNum - 2011) / (2025.5 - 2011) * totalSec);
    const formatTime = (s) => {
        const m = Math.floor(s / 60);
        const sec = s % 60;
        return `00:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    };
    el('timelineTime').textContent = `${formatTime(currentSec)} / 00:01:44`;
}

function updateHistoryInfo(yearNum) {
    const year = Math.floor(yearNum);
    const linesByYear = LINES.filter(l => l.year <= year);
    
    const yearGroups = {};
    linesByYear.forEach(line => {
        if (!yearGroups[line.year]) {
            yearGroups[line.year] = [];
        }
        yearGroups[line.year].push(line);
    });
    
    const sortedYears = Object.keys(yearGroups).sort((a, b) => parseInt(b) - parseInt(a));
    
    let infoHtml = '';
    if (sortedYears.length === 0) {
        infoHtml = '<p>武汉地铁建设启动</p>';
    } else {
        const latestYear = sortedYears[0];
        const latestLines = yearGroups[latestYear];
        
        let totalKm = 0;
        linesByYear.forEach(line => {
            const stations = line.stations;
            for (let i = 1; i < stations.length; i++) {
                const dx = (stations[i].lon - stations[i-1].lon) * 111 * Math.cos(stations[i].lat * Math.PI / 180);
                const dy = (stations[i].lat - stations[i-1].lat) * 111;
                totalKm += Math.sqrt(dx*dx + dy*dy);
            }
        });
        totalKm = Math.round(totalKm);
        
        if (latestLines.length === 1) {
            const line = latestLines[0];
            infoHtml = `
                <p class="history-line-title">${line.openDate} · ${line.name}开通</p>
                <p class="history-line-desc">${line.description}</p>
                <p class="history-stats">截至${year}年，武汉地铁共开通${linesByYear.length}条线路，总里程约${totalKm}公里</p>
            `;
        } else {
            infoHtml = `
                <p class="history-line-title">${latestYear}年 · ${latestLines.length}条线路同步开通</p>
                <div class="history-multi-lines">
                    ${latestLines.map(line => `
                        <div class="history-line-item">
                            <span class="line-name">${line.name}</span>
                            <span class="line-date">${line.openDate}</span>
                            <p>${line.description}</p>
                        </div>
                    `).join('')}
                </div>
                <p class="history-stats">截至${year}年，武汉地铁共开通${linesByYear.length}条线路，总里程约${totalKm}公里</p>
            `;
        }
    }
    
    const infoEl = el('historyInfoText');
    if (infoEl) {
        infoEl.innerHTML = infoHtml;
    }
}

function togglePlay() {
    isPlaying = !isPlaying;
    const playIcon = el('playIcon');
    const pauseIcon = el('pauseIcon');
    const playBtn = el('playPauseBtn');
    if (isPlaying) {
        if (playIcon) playIcon.style.display = 'none';
        if (pauseIcon) pauseIcon.style.display = 'block';
        if (playBtn) playBtn.classList.add('active');
        startPlayback();
    } else {
        if (playIcon) playIcon.style.display = 'block';
        if (pauseIcon) pauseIcon.style.display = 'none';
        if (playBtn) playBtn.classList.remove('active');
        stopPlayback();
    }
}

function startPlayback() {
    if (playTimer) clearInterval(playTimer);
    const maxYear = 2025.5;
    if (currentPlayYear >= maxYear) {
        currentPlayYear = 2011;
    }
    playTimer = setInterval(() => {
        currentPlayYear += 0.04;
        if (currentPlayYear > maxYear) {
            currentPlayYear = maxYear;
            togglePlay();
            return;
        }
        updateHistoryDisplay(currentPlayYear);
    }, 80);
}

function stopPlayback() {
    if (playTimer) {
        clearInterval(playTimer);
        playTimer = null;
    }
}

function stopTimeline() {
    stopPlayback();
    isPlaying = false;
    currentPlayYear = 2011;
    const playIcon = el('playIcon');
    const pauseIcon = el('pauseIcon');
    const playBtn = el('playPauseBtn');
    if (playIcon) playIcon.style.display = 'block';
    if (pauseIcon) pauseIcon.style.display = 'none';
    if (playBtn) playBtn.classList.remove('active');
    resetHistoryState();
    updateHistoryDisplay(2011);
}

function setupTimelineDrag() {
    const track = el('timelineTrack');
    if (!track) return;
    let isDragging = false;
    const minYear = 2011;
    const maxYear = 2025.5;
    function handleMove(e) {
        const rect = track.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        let percent = (clientX - rect.left) / rect.width;
        percent = Math.max(0, Math.min(1, percent));
        const yearNum = minYear + percent * (maxYear - minYear);
        updateHistoryDisplay(yearNum);
    }
    track.addEventListener('mousedown', (e) => {
        isDragging = true;
        stopPlayback();
        handleMove(e);
    });
    document.addEventListener('mousemove', (e) => {
        if (isDragging) handleMove(e);
    });
    document.addEventListener('mouseup', () => {
        isDragging = false;
    });
}

function highlightStation(stationId) {
    selectedStationId = stationId;
    clearEntities(highlightEntities);
    const station = getStationById(stationId);
    if (!station) return;
    viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(station.lon, station.lat, 8000),
        duration: 1.2
    });
    const highlight = viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(station.lon, station.lat, 0),
        ellipse: {
            semiMinorAxis: 250,
            semiMajorAxis: 250,
            material: Cesium.Color.fromCssColorString('#00ffcc').withAlpha(0.2),
            height: 0
        }
    });
    highlightEntities.push(highlight);
    showStationInfoPanel(station);
    
    if (currentMode === 'around') {
        const activeTab = document.querySelector('.around-tab.active');
        const type = activeTab ? activeTab.dataset.type : 'hospital';
        loadAroundData(type);
    }
}

function showStationInfoPanel(station) {
    const panel = el('stationInfoPanel');
    if (!panel) return;
    panel.style.display = 'block';
    el('stationInfoName').textContent = station.id;
    el('infoName').textContent = station.id;
    el('infoFlow').textContent = Math.floor(station.congestion * 100);
    el('infoLines').textContent = station.lines.join('、');
    el('infoType').textContent = station.congestion > 0.7 ? '换乘站' : '地下站';
}

function hideAllPanels() {
    el('lineControlPanel').style.display = 'none';
    el('historyTimelinePanel').style.display = 'none';
    el('historyInfoBar').style.display = 'none';
    el('stationMenuPanel').style.display = 'none';
    el('stationInfoPanel').style.display = 'none';
    el('aroundPanel').style.display = 'none';
    el('routePanel').style.display = 'none';
    el('layerPanel').style.display = 'none';
}

function switchMode(mode) {
    currentMode = mode;
    document.querySelectorAll('.menu-btn[data-mode]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
    });
    hideAllPanels();
    clearEntities(lineEntities);
    clearEntities(stationEntities);
    clearEntities(highlightEntities);
    clearEntities(surroundEntities);
    clearEntities(aroundEntities);
    clearEntities(routeEntities);
    clearTrains();

    switch (mode) {
        case 'lines':
            el('lineControlPanel').style.display = 'block';
            showAllLines();
            break;
        case 'history':
            el('historyTimelinePanel').style.display = 'flex';
            el('historyInfoBar').style.display = 'block';
            resetHistoryState();
            updateHistoryDisplay(2011);
            break;
        case 'stations':
            el('stationMenuPanel').style.display = 'flex';
            showAllLines();
            buildStationMenu();
            break;
        case 'around':
            el('aroundPanel').style.display = 'block';
            showAllLines();
            initPlaceSearch();
            loadAroundData('hospital');
            break;
        case 'route':
            el('routePanel').style.display = 'block';
            showAllLines();
            populateRouteSelects();
            initAmapTransfer();
            break;
        case 'layers':
            el('layerPanel').style.display = 'block';
            el('lineControlPanel').style.display = 'block';
            showAllLines();
            buildLayerPanel();
            break;
        default:
            el('lineControlPanel').style.display = 'block';
            showAllLines();
            break;
    }
}

function buildStationMenu() {
    const lineList = el('stationLineList');
    if (!lineList) return;
    lineList.innerHTML = '';
    LINES.forEach((line, idx) => {
        const item = document.createElement('div');
        item.className = 'station-line-item' + (idx === 0 ? ' active' : '');
        item.innerHTML = `
            <span class="station-line-dot" style="background:${line.color}"></span>
            <span>${line.name}</span>
        `;
        item.addEventListener('click', () => {
            document.querySelectorAll('.station-line-item').forEach(i => i.classList.remove('active'));
            item.classList.add('active');
            selectedStationLine = line.id;
            updateStationGrid(line);
        });
        lineList.appendChild(item);
    });
    updateStationGrid(LINES[0]);
}

function updateStationGrid(line) {
    const grid = el('stationGrid');
    if (!grid || !line) return;
    grid.innerHTML = '';
    line.stations.forEach((station, idx) => {
        const item = document.createElement('div');
        item.className = 'station-item';
        item.textContent = station.id;
        item.addEventListener('click', () => {
            document.querySelectorAll('.station-item').forEach(i => i.classList.remove('active'));
            item.classList.add('active');
            highlightStation(station.id);
        });
        grid.appendChild(item);
    });
}

function populateRouteSelects() {
    const start = el('routeStart');
    const end = el('routeEnd');
    if (!start || !end) return;
    const allStations = [];
    LINES.forEach(line => {
        line.stations.forEach(s => {
            if (!allStations.find(st => st.id === s.id)) {
                allStations.push(s);
            }
        });
    });
    allStations.sort((a, b) => a.id.localeCompare(b.id, 'zh-CN'));
    [start, end].forEach(sel => {
        const current = sel.value;
        sel.innerHTML = '<option value="">选择站点</option>';
        allStations.forEach(s => {
            const opt = document.createElement('option');
            opt.value = s.id;
            opt.textContent = s.id;
            sel.appendChild(opt);
        });
        sel.value = current;
    });
}

function updateClock() {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('zh-CN', { hour12: false });
    const elTime = el('currentTime');
    if (elTime) elTime.textContent = timeStr;
}

function initPlaceSearch() {
    if (placeSearch) return placeSearch;
    if (typeof AMap === 'undefined' || typeof AMap.PlaceSearch === 'undefined') return null;
    try {
        placeSearch = new AMap.PlaceSearch({
            city: '武汉',
            pageSize: 10,
            pageIndex: 1
        });
        return placeSearch;
    } catch (e) {
        console.warn('PlaceSearch初始化失败:', e);
        return null;
    }
}

function loadAroundData(type) {
    const list = el('aroundList');
    if (!list) return;
    list.innerHTML = '<div class="route-empty">加载中...</div>';
    
    const typeMap = {
        hospital: '医院',
        restaurant: '餐饮',
        hotel: '酒店',
        bus: '公交车站'
    };
    const keyword = typeMap[type] || type;
    
    const ps = initPlaceSearch();
    
    if (selectedStationId) {
        const station = getStationById(selectedStationId);
        if (station && ps) {
            searchPOIAround(keyword, station.lon, station.lat);
            return;
        }
    }
    
    if (ps) {
        searchPOIAround(keyword, 114.31, 30.59);
    } else {
        const data = AROUND_DATA[type] || [];
        list.innerHTML = '';
        const icons = { hospital: '🏥', restaurant: '🍽️', hotel: '🏨', bus: '🚌' };
        data.forEach(item => {
            const div = document.createElement('div');
            div.className = 'around-item';
            div.innerHTML = `
                <div class="around-item-icon">${icons[type] || '📍'}</div>
                <div class="around-item-info">
                    <div class="around-item-name">${item.name}</div>
                    <div class="around-item-desc">${item.desc}</div>
                </div>
                <div class="around-item-dist">${item.dist}</div>
            `;
            list.appendChild(div);
        });
    }
}

function searchPOIAround(keyword, lon, lat) {
    if (!placeSearch || typeof AMap === 'undefined') {
        const list = el('aroundList');
        if (list) {
            list.innerHTML = '<div class="route-empty">高德地图未加载完成，请稍后再试</div>';
        }
        return;
    }
    try {
        const center = new AMap.LngLat(lon, lat);
        placeSearch.searchNearBy(keyword, center, 1000, function(status, result) {
            if (status === 'complete' && result.poiList && result.poiList.pois) {
                renderAroundList(result.poiList.pois);
                drawAroundPOIMarkers(result.poiList.pois);
            } else {
                const list = el('aroundList');
                if (list) list.innerHTML = '<div class="route-empty">未找到相关结果</div>';
            }
        });
    } catch (e) {
        console.warn('POI搜索失败:', e);
        const list = el('aroundList');
        if (list) list.innerHTML = '<div class="route-empty">搜索功能暂不可用</div>';
    }
}

function renderAroundList(pois) {
    const list = el('aroundList');
    if (!list) return;
    list.innerHTML = '';
    if (!pois || pois.length === 0) {
        list.innerHTML = '<div class="route-empty">未找到相关结果</div>';
        return;
    }
    pois.forEach(poi => {
        const div = document.createElement('div');
        div.className = 'around-item';
        const dist = poi.distance ? `${Math.round(poi.distance)}m` : '';
        const addr = poi.address || poi.pname || '';
        div.innerHTML = `
            <div class="around-item-icon">📍</div>
            <div class="around-item-info">
                <div class="around-item-name">${poi.name}</div>
                <div class="around-item-desc">${addr}</div>
            </div>
            <div class="around-item-dist">${dist}</div>
        `;
        list.appendChild(div);
    });
}

function drawAroundPOIMarkers(pois) {
    clearEntities(aroundEntities);
    if (!selectedStationId) return;
    const station = getStationById(selectedStationId);
    if (!station) return;
    const centerPoint = Cesium.Cartesian3.fromDegrees(station.lon, station.lat, 50);
    const radarCircle = viewer.entities.add({
        position: centerPoint,
        ellipse: {
            semiMinorAxis: 1000,
            semiMajorAxis: 1000,
            material: Cesium.Color.fromCssColorString('#00ffcc').withAlpha(0.08),
            outline: true,
            outlineColor: Cesium.Color.fromCssColorString('#00ffcc').withAlpha(0.5),
            outlineWidth: 2,
            height: 0
        }
    });
    aroundEntities.push(radarCircle);
    const rings = [250, 500, 750, 1000];
    rings.forEach(r => {
        const ring = viewer.entities.add({
            position: centerPoint,
            ellipse: {
                semiMinorAxis: r,
                semiMajorAxis: r,
                material: Cesium.Color.TRANSPARENT,
                outline: true,
                outlineColor: Cesium.Color.fromCssColorString('#00ffcc').withAlpha(0.25),
                outlineWidth: 1,
                height: 0
            }
        });
        aroundEntities.push(ring);
    });
    pois.forEach(poi => {
        if (poi.location && poi.location.lng && poi.location.lat) {
            const marker = viewer.entities.add({
                position: Cesium.Cartesian3.fromDegrees(poi.location.lng, poi.location.lat, 30),
                point: {
                    pixelSize: 10,
                    color: Cesium.Color.fromCssColorString('#f59e0b'),
                    outlineColor: Cesium.Color.WHITE,
                    outlineWidth: 2,
                    disableDepthTestDistance: Number.POSITIVE_INFINITY
                },
                label: {
                    text: poi.name,
                    font: '10px "Microsoft YaHei", sans-serif',
                    fillColor: Cesium.Color.WHITE,
                    style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                    outlineColor: Cesium.Color.BLACK,
                    outlineWidth: 2,
                    pixelOffset: new Cesium.Cartesian2(0, -14),
                    disableDepthTestDistance: Number.POSITIVE_INFINITY
                }
            });
            aroundEntities.push(marker);
        }
    });
}

function initAmapTransfer() {
    if (transfer) return transfer;
    if (typeof AMap === 'undefined' || typeof AMap.Transfer === 'undefined') return null;
    try {
        transfer = new AMap.Transfer({
            city: '武汉',
            nightflag: false,
            policy: AMap.TransferPolicy.LEAST_TIME,
            panel: 'routeResult'
        });
        return transfer;
    } catch (e) {
        console.warn('Transfer初始化失败:', e);
        return null;
    }
}

function searchRoute(startId, endId) {
    const panel = el('routeResult');
    if (!panel) return;
    
    const startStation = getStationById(startId);
    const endStation = getStationById(endId);
    if (!startStation || !endStation) {
        panel.innerHTML = '<div class="route-empty">请选择起点和终点</div>';
        return;
    }
    
    if (startId === endId) {
        panel.innerHTML = '<div class="route-empty">起点和终点不能相同</div>';
        return;
    }
    
    panel.innerHTML = '<div class="route-empty">路线规划中...</div>';
    
    const tr = initAmapTransfer();
    if (tr) {
        try {
            const gcj02Start = wgs84ToGcj02(startStation.lon, startStation.lat);
            const gcj02End = wgs84ToGcj02(endStation.lon, endStation.lat);
            const startPoint = new AMap.LngLat(gcj02Start[0], gcj02Start[1]);
            const endPoint = new AMap.LngLat(gcj02End[0], gcj02End[1]);
            tr.search(startPoint, endPoint, function(status, result) {
                if (status === 'complete' && result.plans && result.plans.length > 0) {
                    const loadingEl = panel.querySelector('.route-empty');
                    if (loadingEl) loadingEl.remove();
                    drawRouteOnMap(result.plans, startStation, endStation);
                    
                    const gcj02Start = wgs84ToGcj02(startStation.lon, startStation.lat);
                    const gcj02End = wgs84ToGcj02(endStation.lon, endStation.lat);
                    
                    panel.onclick = function(e) {
                        if (e.target.closest('.amap-call')) {
                            const fromName = encodeURIComponent(startStation.id);
                            const toName = encodeURIComponent(endStation.id);
                            const url = `https://uri.amap.com/navigation?from=${gcj02Start[0]},${gcj02Start[1]},${fromName}&to=${gcj02End[0]},${gcj02End[1]},${toName}&mode=bus&src=webapp`;
                            window.open(url, '_blank');
                        }
                    };
                } else if (status === 'complete') {
                    panel.innerHTML = '<div class="route-empty">未找到路线方案</div>';
                } else {
                    setTimeout(() => {
                        if (panel.querySelector('.route-empty') && !panel.querySelector('.amap-lib-transfer')) {
                            fallbackRouteCalc(startId, endId, startStation, endStation);
                        }
                    }, 2000);
                }
            });
        } catch (e) {
            console.warn('路线规划失败:', e);
            fallbackRouteCalc(startId, endId, startStation, endStation);
        }
    } else {
        fallbackRouteCalc(startId, endId, startStation, endStation);
    }
}

function fallbackRouteCalc(startId, endId, startStation, endStation) {
    const results = el('routeResult');
    if (!results) return;
    const routeOptions = [
        { name: '最快路线', lines: '2号线 → 4号线', time: '35分钟', distance: '12.5公里', price: '4元', transfers: 1 },
        { name: '少换乘', lines: '2号线直达', time: '45分钟', distance: '14.2公里', price: '5元', transfers: 0 },
        { name: '少步行', lines: '6号线 → 3号线 → 2号线', time: '40分钟', distance: '13.8公里', price: '4元', transfers: 2 }
    ];
    results.innerHTML = '';
    routeOptions.forEach(opt => {
        const div = document.createElement('div');
        div.className = 'route-option';
        div.innerHTML = `
            <div class="route-option-name">${opt.name}</div>
            <div class="route-option-detail">
                <span>🚇 ${opt.lines}</span>
            </div>
            <div class="route-option-info">
                <span>⏱ ${opt.time}</span>
                <span>📍 ${opt.distance}</span>
                <span>💰 ${opt.price}</span>
            </div>
        `;
        results.appendChild(div);
    });
    drawRouteLine(startId, endId, null);
}

function renderRouteResults(plans, startStation, endStation) {
    const results = el('routeResults');
    if (!results) return;
    results.innerHTML = '';
    if (!plans || plans.length === 0) {
        results.innerHTML = '<div class="route-empty">未找到路线方案</div>';
        return;
    }
    
    const summary = document.createElement('div');
    summary.className = 'route-summary';
    summary.innerHTML = `
        <div class="route-summary-item">
            <span class="route-summary-label">起点</span>
            <span class="route-summary-value">${startStation.id}</span>
        </div>
        <div class="route-summary-arrow">→</div>
        <div class="route-summary-item">
            <span class="route-summary-label">终点</span>
            <span class="route-summary-value">${endStation.id}</span>
        </div>
    `;
    results.appendChild(summary);
    
    plans.forEach((plan, idx) => {
        const div = document.createElement('div');
        div.className = 'route-option';
        const duration = Math.round(plan.duration / 60) + '分钟';
        const distance = (plan.distance / 1000).toFixed(1) + '公里';
        const transfers = plan.trans_num || 0;
        
        const segments = [];
        let walkDistance = 0;
        if (plan.segments) {
            plan.segments.forEach(seg => {
                if (seg.type === 'walk') {
                    walkDistance += seg.distance || 0;
                    segments.push({ type: 'walk', distance: seg.distance });
                } else if (seg.line && seg.line.name) {
                    segments.push({ type: 'subway', name: seg.line.name, stops: seg.off_station_name });
                }
            });
        }
        
        let segHtml = '';
        segments.slice(0, 6).forEach((seg, i) => {
            if (seg.type === 'walk') {
                segHtml += `<span class="route-seg walk">步行${Math.round((seg.distance || 0) / 100) * 100}米</span>`;
            } else {
                segHtml += `<span class="route-seg subway">🚇 ${seg.name}</span>`;
            }
            if (i < segments.slice(0, 6).length - 1) {
                segHtml += `<span class="route-seg-arrow">→</span>`;
            }
        });
        
        const price = plan.cost ? plan.cost + '元' : '--';
        const walkText = walkDistance > 0 ? (walkDistance / 1000).toFixed(1) + '公里' : '--';
        
        div.innerHTML = `
            <div class="route-option-header">
                <span class="route-option-name">方案${idx + 1}</span>
                <span class="route-option-time">${duration}</span>
            </div>
            <div class="route-option-segs">
                ${segHtml}
            </div>
            <div class="route-option-info">
                <div class="route-info-item">
                    <span class="route-info-icon">📍</span>
                    <span class="route-info-text">${distance}</span>
                </div>
                <div class="route-info-item">
                    <span class="route-info-icon">🔄</span>
                    <span class="route-info-text">换乘${transfers}次</span>
                </div>
                <div class="route-info-item">
                    <span class="route-info-icon">🚶</span>
                    <span class="route-info-text">${walkText}</span>
                </div>
                <div class="route-info-item">
                    <span class="route-info-icon">💰</span>
                    <span class="route-info-text">${price}</span>
                </div>
            </div>
        `;
        results.appendChild(div);
    });
}

function drawRouteOnMap(plans, startStation, endStation) {
    clearEntities(routeEntities);
    const startMarker = viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(startStation.lon, startStation.lat, 50),
        point: {
            pixelSize: 16,
            color: Cesium.Color.GREEN,
            outlineColor: Cesium.Color.WHITE,
            outlineWidth: 3,
            disableDepthTestDistance: Number.POSITIVE_INFINITY
        },
        label: {
            text: '起点: ' + startStation.id,
            font: 'bold 12px "Microsoft YaHei", sans-serif',
            fillColor: Cesium.Color.GREEN,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 2,
            pixelOffset: new Cesium.Cartesian2(0, -20),
            disableDepthTestDistance: Number.POSITIVE_INFINITY
        }
    });
    routeEntities.push(startMarker);
    const endMarker = viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(endStation.lon, endStation.lat, 50),
        point: {
            pixelSize: 16,
            color: Cesium.Color.RED,
            outlineColor: Cesium.Color.WHITE,
            outlineWidth: 3,
            disableDepthTestDistance: Number.POSITIVE_INFINITY
        },
        label: {
            text: '终点: ' + endStation.id,
            font: 'bold 12px "Microsoft YaHei", sans-serif',
            fillColor: Cesium.Color.RED,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 2,
            pixelOffset: new Cesium.Cartesian2(0, -20),
            disableDepthTestDistance: Number.POSITIVE_INFINITY
        }
    });
    routeEntities.push(endMarker);
    const positions = [
        Cesium.Cartesian3.fromDegrees(startStation.lon, startStation.lat, 100),
        Cesium.Cartesian3.fromDegrees((startStation.lon + endStation.lon) / 2, (startStation.lat + endStation.lat) / 2, 300),
        Cesium.Cartesian3.fromDegrees(endStation.lon, endStation.lat, 100)
    ];
    const routeLine = viewer.entities.add({
        polyline: {
            positions,
            width: 8,
            material: new Cesium.PolylineGlowMaterialProperty({
                color: Cesium.Color.fromCssColorString('#3b82f6').withAlpha(0.9),
                glowPower: 0.4
            }),
            clampToGround: false
        }
    });
    routeEntities.push(routeLine);
}

function buildLayerPanel() {
    const baseList = el('baseLayerList');
    const businessList = el('businessLayerList');
    if (!baseList || !businessList) return;
    
    const baseLayers = [
        { id: 'amap', name: '高德地图', active: true },
        { id: 'amapSatellite', name: '高德卫星', active: false },
        { id: 'dark', name: '深色底图', active: false }
    ];
    
    baseList.innerHTML = '';
    baseLayers.forEach(layer => {
        const item = document.createElement('div');
        item.className = 'layer-item' + (layer.active ? ' active' : '');
        item.innerHTML = `
            <input type="radio" name="baseLayer" value="${layer.id}" ${layer.active ? 'checked' : ''}>
            <span class="layer-item-label">${layer.name}</span>
        `;
        item.addEventListener('click', () => {
            document.querySelectorAll('#baseLayerList .layer-item').forEach(i => i.classList.remove('active'));
            item.classList.add('active');
            const radio = item.querySelector('input');
            if (radio) radio.checked = true;
            switchBaseLayer(layer.id);
        });
        baseList.appendChild(item);
    });
    
    const businessLayers = [
        { id: 'metroLines', name: '地铁线路', active: true },
        { id: 'metroStations', name: '地铁站点', active: true },
        { id: 'trains', name: '运行列车', active: true }
    ];
    
    businessList.innerHTML = '';
    businessLayers.forEach(layer => {
        const item = document.createElement('div');
        item.className = 'layer-item' + (layer.active ? ' active' : '');
        item.innerHTML = `
            <input type="checkbox" value="${layer.id}" ${layer.active ? 'checked' : ''}>
            <span class="layer-item-label">${layer.name}</span>
        `;
        const checkbox = item.querySelector('input');
        checkbox.addEventListener('change', () => {
            item.classList.toggle('active', checkbox.checked);
            toggleBusinessLayer(layer.id, checkbox.checked);
        });
        item.addEventListener('click', (e) => {
            if (e.target !== checkbox && !checkbox.contains(e.target)) {
                e.preventDefault();
                checkbox.checked = !checkbox.checked;
                item.classList.toggle('active', checkbox.checked);
                toggleBusinessLayer(layer.id, checkbox.checked);
            }
        });
        businessList.appendChild(item);
    });
}

function switchBaseLayer(id) {
    if (viewer && layerManager) {
        const keys = {
            'amap': 'amap',
            'amapSatellite': 'amapSatellite',
            'tianditu': 'tianditu',
            'dark': 'dark',
            'osm': 'osm',
            'stamen': 'stamen'
        };
        const key = keys[id] || id;
        try {
            if (typeof layerManager.switchBaseMap === 'function') {
                layerManager.switchBaseMap(key);
            } else if (typeof Cesium !== 'undefined' && Cesium.UrlTemplateImageryProvider) {
                switchBaseMapDirect(key);
            }
        } catch (e) {
            console.warn('切换底图失败:', e);
            switchBaseMapDirect(key);
        }
    }
}

function switchBaseMapDirect(key) {
    if (!viewer || !Cesium) return;
    const config = {
        amap: {
            url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}&key=3109475dc45ee3da4d3df0084fb3494d',
            subdomains: ['0','1','2','3'],
            max: 18
        },
        amapSatellite: {
            url: 'https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}&key=3109475dc45ee3da4d3df0084fb3494d',
            subdomains: ['0','1','2','3'],
            max: 18
        },
        tianditu: {
            url: 'https://t{s}.tianditu.gov.cn/vec_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=vec&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=174705aebfe31b79b3587279e211cb9a',
            subdomains: ['0','1','2','3','4','5','6','7'],
            max: 18
        },
        dark: {
            url: 'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
            subdomains: ['a','b','c','d'],
            max: 18
        },
        osm: {
            url: 'https://a.tile.openstreetmap.org/',
            subdomains: ['a','b','c'],
            max: 18
        },
        stamen: {
            url: 'https://stamen-tiles.a.ssl.fastly.net/watercolor/{z}/{x}/{y}.jpg',
            subdomains: ['a','b','c','d'],
            max: 18
        }
    };
    const cfg = config[key];
    if (!cfg) return;
    try {
        viewer.imageryLayers.removeAll();
        const provider = new Cesium.UrlTemplateImageryProvider({
            url: cfg.url,
            subdomains: cfg.subdomains,
            maximumLevel: cfg.max
        });
        viewer.imageryLayers.addImageryProvider(provider);
    } catch (e) {
        console.error('切换底图异常:', e);
    }
}

let showLines = true;
let showStations = true;
let showTrains = true;

function toggleBusinessLayer(id, show) {
    if (id === 'metroLines') {
        showLines = show;
        lineEntities.forEach(e => {
            if (e.polyline) e.polyline.show = show;
        });
    } else if (id === 'metroStations') {
        showStations = show;
        stationEntities.forEach(e => {
            if (e.point) e.point.show = show;
            if (e.label) e.label.show = show;
        });
    } else if (id === 'trains') {
        showTrains = show;
        trainEntities.forEach(e => { e.show = show; });
    }
}

async function loadDataAndPopulate() {
    try {
        const lines = await fetchJSON('data/lines.json');
        const stations = await fetchJSON('data/stations.json');
        const stationIndex = {};
        stations.forEach(s => {
            const [gcjLon, gcjLat] = wgs84ToGcj02(s.lon, s.lat);
            stationIndex[s.id] = { ...s, lon: gcjLon, lat: gcjLat, lines: [] };
        });
        lines.forEach(line => {
            line.stations = line.stations.map(name => stationIndex[name]).filter(Boolean);
            line.stations.forEach(s => {
                if (!s.lines.includes(line.name)) s.lines.push(line.name);
            });
        });
        LINES = lines;
        STATION_MAP = stationIndex;
        buildLineButtons();
        buildTimelineDots();
        buildYearSelector();
        showAllLines();
    } catch (error) {
        console.error('加载数据失败:', error);
    }
}

function buildYearSelector() {
    const selector = el('yearSelector');
    if (!selector || !LINES || LINES.length === 0) return;
    
    const years = [...new Set(LINES.map(l => l.year))].sort();
    const currentYear = new Date().getFullYear();
    const latestYear = Math.max(...years, currentYear);
    
    selector.innerHTML = '';
    for (let y = years[0]; y <= latestYear; y++) {
        const opt = document.createElement('option');
        opt.value = y;
        opt.textContent = y + '年';
        if (y === latestYear) opt.selected = true;
        selector.appendChild(opt);
    }
    
    selector.addEventListener('change', () => {
        updateOperationOverview(parseInt(selector.value));
    });
    
    updateOperationOverview(latestYear);
}

function updateOperationOverview(year) {
    const openLines = LINES.filter(l => l.year <= year);
    const lineCount = openLines.length;
    
    const stationSet = new Set();
    openLines.forEach(line => {
        line.stations.forEach(s => stationSet.add(s.id));
    });
    const stationCount = stationSet.size;
    
    let totalKm = 0;
    openLines.forEach(line => {
        const stations = line.stations;
        for (let i = 1; i < stations.length; i++) {
            const dx = (stations[i].lon - stations[i-1].lon) * 111 * Math.cos(stations[i].lat * Math.PI / 180);
            const dy = (stations[i].lat - stations[i-1].lat) * 111;
            totalKm += Math.sqrt(dx*dx + dy*dy);
        }
    });
    totalKm = Math.round(totalKm);
    
    const baseFlow = lineCount * 35 + stationCount * 0.8;
    const flow = Math.round(baseFlow * (1 + (year - 2004) * 0.03));
    
    el('totalLines').textContent = lineCount;
    el('totalStations').textContent = stationCount;
    el('totalKm').textContent = totalKm;
    el('totalFlow').textContent = flow;
}

function setupEventListeners() {
    document.querySelectorAll('.menu-btn[data-mode]').forEach(btn => {
        btn.addEventListener('click', () => switchMode(btn.dataset.mode));
    });

    const selectAll = el('selectAllLines');
    if (selectAll) {
        selectAll.addEventListener('change', (e) => selectAllLines(e.target.checked));
    }

    const playBtn = el('playPauseBtn');
    if (playBtn) playBtn.addEventListener('click', togglePlay);
    const stopBtn = el('stopBtn');
    if (stopBtn) stopBtn.addEventListener('click', stopTimeline);
    const closeBtn = el('closeTimelineBtn');
    if (closeBtn) closeBtn.addEventListener('click', () => switchMode('lines'));

    setupTimelineDrag();

    document.querySelectorAll('.station-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.station-tab').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.station-tab-content').forEach(c => c.classList.remove('active'));
            tab.classList.add('active');
            el('tab' + tab.dataset.tab.charAt(0).toUpperCase() + tab.dataset.tab.slice(1)).classList.add('active');
        });
    });

    document.querySelectorAll('.around-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.around-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            loadAroundData(tab.dataset.type);
        });
    });

    const aroundClose = el('aroundClose');
    if (aroundClose) aroundClose.addEventListener('click', () => switchMode('lines'));

    const routeClose = el('routeClose');
    if (routeClose) routeClose.addEventListener('click', () => switchMode('lines'));

    const layerClose = el('layerClose');
    if (layerClose) layerClose.addEventListener('click', () => switchMode('lines'));

    const routeSearch = el('routeSearchBtn');
    if (routeSearch) routeSearch.addEventListener('click', () => {
        const start = el('routeStart').value;
        const end = el('routeEnd').value;
        if (start && end) {
            searchRoute(start, end);
        }
    });

    const aroundSearchInput = el('aroundSearchInput');
    const aroundSearchBtn = el('aroundSearchBtn');
    if (aroundSearchBtn && aroundSearchInput) {
        aroundSearchBtn.addEventListener('click', () => {
            const keyword = aroundSearchInput.value.trim();
            if (keyword) {
                const list = el('aroundList');
                if (list) list.innerHTML = '<div class="route-empty">搜索中...</div>';
                if (selectedStationId) {
                    const station = getStationById(selectedStationId);
                    if (station && placeSearch) {
                        searchPOIAround(keyword, station.lon, station.lat);
                    }
                } else {
                    if (placeSearch) {
                        searchPOIAround(keyword, 114.31, 30.59);
                    }
                }
            }
        });
    }

    const compass = el('compassBtn');
    if (compass) {
        compass.addEventListener('click', () => {
            viewer.camera.flyTo({
                destination: Cesium.Cartesian3.fromDegrees(114.36, 30.52, 260000),
                duration: 1
            });
        });
    }
}

function initDraggablePanels() {
    const panels = document.querySelectorAll('.draggable-panel');
    panels.forEach(panel => {
        const handle = panel.querySelector('.panel-drag-handle');
        if (!handle) return;
        
        const opacitySlider = panel.querySelector('.opacity-slider');
        if (opacitySlider) {
            opacitySlider.addEventListener('input', (e) => {
                const opacity = parseFloat(e.target.value);
                panel.style.opacity = opacity;
            });
            opacitySlider.addEventListener('mousedown', (e) => {
                e.stopPropagation();
            });
        }
        
        let isDragging = false;
        let startX, startY, startLeft, startTop;
        
        handle.addEventListener('mousedown', (e) => {
            if (e.target.closest('.opacity-slider') || e.target.closest('.panel-close-btn')) return;
            
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
            
            const rect = panel.getBoundingClientRect();
            startLeft = rect.left;
            startTop = rect.top;
            
            panel.style.transform = 'none';
            panel.style.left = startLeft + 'px';
            panel.style.top = startTop + 'px';
            panel.style.right = 'auto';
            panel.style.bottom = 'auto';
            panel.style.zIndex = '1000';
            panel.style.margin = '0';
            
            document.body.style.cursor = 'grabbing';
            e.preventDefault();
            e.stopPropagation();
        });
        
        document.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            
            let newLeft = startLeft + dx;
            let newTop = startTop + dy;
            
            const panelWidth = panel.offsetWidth;
            const panelHeight = panel.offsetHeight;
            const windowWidth = window.innerWidth;
            const windowHeight = window.innerHeight;
            
            newLeft = Math.max(0, Math.min(newLeft, windowWidth - panelWidth));
            newTop = Math.max(0, Math.min(newTop, windowHeight - panelHeight));
            
            panel.style.left = newLeft + 'px';
            panel.style.top = newTop + 'px';
        });
        
        document.addEventListener('mouseup', () => {
            if (isDragging) {
                isDragging = false;
                document.body.style.cursor = '';
            }
        });
    });
}

function showTrainInfo(trainInfo) {
    const infoBar = document.getElementById('historyInfoBar');
    if (!infoBar) return;
    
    infoBar.style.display = 'block';
    infoBar.innerHTML = `<span style="color:#00ffcc">🚇 ${trainInfo.lineName}</span> - 列车 #${trainInfo.trainIndex + 1} 运行中`;
    
    setTimeout(() => {
        infoBar.style.display = 'none';
    }, 3000);
}

async function setup() {
    viewer = initViewer('cesiumContainer');
    layerManager = new LayerManager(viewer);
    await loadDataAndPopulate();
    setupEventListeners();
    initDraggablePanels();
    updateClock();
    setInterval(updateClock, 1000);
    if (viewer && viewer.scene) {
        const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
        handler.setInputAction(evt => {
            const picked = viewer.scene.pick(evt.position);
            if (Cesium.defined(picked) && picked.id) {
                if (picked.id.stationId) {
                    selectedStationId = picked.id.stationId;
                    if (currentMode === 'around') {
                        const activeTab = document.querySelector('.around-tab.active');
                        const type = activeTab ? activeTab.dataset.type : 'hospital';
                        loadAroundData(type);
                    }
                    highlightStation(picked.id.stationId);
                } else if (picked.id.entityType === 'train') {
                    const trainInfo = picked.id;
                    showTrainInfo(trainInfo);
                }
            }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
    }
}

window.addEventListener('DOMContentLoaded', () => setup());
export { viewer };
