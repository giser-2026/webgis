export function createDrawTool(viewer) {
    if (!viewer) return null;

    let active = false;
    let drawingType = null;
    let positions = [];
    let entities = [];
    let handler = null;

    function clear() {
        entities.forEach(e => viewer.entities.remove(e));
        entities = [];
        positions = [];
    }

    function start(type) {
        if (handler) stop();
        active = true;
        drawingType = type;
        clear();
        handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);

        if (type === 'point') {
            handler.setInputAction(function(click) {
                const cartesian = viewer.camera.pickEllipsoid(click.position, viewer.scene.globe.ellipsoid);
                if (cartesian) {
                    const point = viewer.entities.add({
                        position: cartesian,
                        point: {
                            pixelSize: 10,
                            color: Cesium.Color.CYAN,
                            outlineColor: Cesium.Color.WHITE,
                            outlineWidth: 2
                        }
                    });
                    entities.push(point);
                }
            }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
        } else if (type === 'polyline' || type === 'polygon') {
            handler.setInputAction(function(click) {
                const cartesian = viewer.camera.pickEllipsoid(click.position, viewer.scene.globe.ellipsoid);
                if (cartesian) {
                    positions.push(cartesian);
                    const point = viewer.entities.add({
                        position: cartesian,
                        point: {
                            pixelSize: 6,
                            color: Cesium.Color.CYAN
                        }
                    });
                    entities.push(point);
                    if (positions.length >= 2) {
                        if (type === 'polyline') {
                            const line = viewer.entities.add({
                                polyline: {
                                    positions: positions,
                                    width: 3,
                                    material: Cesium.Color.CYAN
                                }
                            });
                            entities.push(line);
                        } else if (type === 'polygon' && positions.length >= 3) {
                            const poly = viewer.entities.add({
                                polygon: {
                                    hierarchy: positions,
                                    material: Cesium.Color.CYAN.withAlpha(0.4),
                                    outline: true,
                                    outlineColor: Cesium.Color.CYAN
                                }
                            });
                            entities.push(poly);
                        }
                    }
                }
            }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
            handler.setInputAction(function() {
                stop();
            }, Cesium.ScreenSpaceEventType.RIGHT_CLICK);
        }
    }

    function stop() {
        active = false;
        drawingType = null;
        if (handler) {
            handler.destroy();
            handler = null;
        }
    }

    return { start, stop, clear, isActive: () => active, getType: () => drawingType };
}
