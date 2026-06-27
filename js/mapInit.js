const AMAP_KEY = '3109475dc45ee3da4d3df0084fb3494d';
const TIANDITU_KEY = '598ce47479003c6e213f687dd20193a8';

export function initViewer(containerId) {
    if (typeof Cesium === 'undefined') {
        console.error('Cesium is not loaded');
        return null;
    }

    Cesium.Ion.defaultAccessToken = '';

    const viewer = new Cesium.Viewer(containerId, {
        animation: false,
        timeline: false,
        baseLayerPicker: false,
        geocoder: false,
        homeButton: false,
        sceneModePicker: false,
        navigationHelpButton: false,
        fullscreenButton: false,
        infoBox: false,
        selectionIndicator: false,
        shouldAnimate: true
    });

    viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#0a1628');
    viewer.scene.backgroundColor = Cesium.Color.fromCssColorString('#0a1628');
    viewer.scene.skyBox.show = false;
    viewer.scene.skyAtmosphere.show = false;
    viewer.scene.fog.enabled = false;

    try {
        const amapProvider = new Cesium.UrlTemplateImageryProvider({
            url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}&key=' + AMAP_KEY,
            subdomains: ['0', '1', '2', '3'],
            maximumLevel: 18
        });
        viewer.imageryLayers.addImageryProvider(amapProvider);
    } catch (e) {
        console.warn('高德底图加载失败，使用深色背景', e);
    }

    viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(114.36, 30.52, 260000),
        duration: 0.1
    });

    return viewer;
}

export function switchBaseMap(viewer, type) {
    if (!viewer || !Cesium) return;

    const configs = {
        amap: {
            url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}&key=' + AMAP_KEY,
            subdomains: ['0', '1', '2', '3'],
            max: 18
        },
        amapSatellite: {
            url: 'https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}&key=' + AMAP_KEY,
            subdomains: ['0', '1', '2', '3'],
            max: 18
        },
        tianditu: {
            url: 'https://t{s}.tianditu.gov.cn/vec_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=vec&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=' + TIANDITU_KEY,
            subdomains: ['0', '1', '2', '3', '4', '5', '6', '7'],
            max: 18
        },
        dark: {
            url: '',
            subdomains: [],
            max: 18,
            solid: true
        }
    };

    const cfg = configs[type] || configs.amap;

    try {
        viewer.imageryLayers.removeAll();

        if (cfg.solid) {
            viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#0a1628');
            return;
        }

        viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#0a1628');
        const provider = new Cesium.UrlTemplateImageryProvider({
            url: cfg.url,
            subdomains: cfg.subdomains,
            maximumLevel: cfg.max
        });
        viewer.imageryLayers.addImageryProvider(provider);
    } catch (e) {
        console.error('切换底图失败:', e);
    }
}
