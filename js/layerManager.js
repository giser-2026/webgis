import { switchBaseMap } from './mapInit.js';

export class LayerManager {
    constructor(viewer) {
        this.viewer = viewer;
        this.currentBaseMap = 'amap';
        this.businessLayers = {
            metroLines: true,
            metroStations: true,
            trains: true
        };
    }

    switchBaseMap(type) {
        this.currentBaseMap = type;
        switchBaseMap(this.viewer, type);
    }

    toggleBusinessLayer(id, show) {
        this.businessLayers[id] = show;
    }

    getBusinessLayerState(id) {
        return this.businessLayers[id] !== false;
    }
}
