export function createDistanceMeasure(viewer) {
    if (!viewer) return null;

    let active = false;
    let positions = [];
    let entities = [];
    let handler = null;

    function clear() {
        entities.forEach(e => viewer.entities.remove(e));
        entities = [];
        positions = [];
    }

    function start() {
        if (handler) return;
        active = true;
        clear();
        handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
        handler.setInputAction(function(click) {
            const cartesian = viewer.camera.pickEllipsoid(click.position, viewer.scene.globe.ellipsoid);
            if (cartesian) {
                positions.push(cartesian);
                const point = viewer.entities.add({
                    position: cartesian,
                    point: {
                        pixelSize: 8,
                        color: Cesium.Color.YELLOW,
                        outlineColor: Cesium.Color.WHITE,
                        outlineWidth: 2
                    }
                });
                entities.push(point);
                if (positions.length >= 2) {
                    const line = viewer.entities.add({
                        polyline: {
                            positions: positions,
                            width: 3,
                            material: Cesium.Color.YELLOW
                        }
                    });
                    entities.push(line);
                    const dist = Cesium.Cartesian3.distance(positions[positions.length - 2], positions[positions.length - 1]);
                    const label = viewer.entities.add({
                        position: positions[positions.length - 1],
                        label: {
                            text: (dist / 1000).toFixed(2) + ' km',
                            font: '14px sans-serif',
                            fillColor: Cesium.Color.WHITE,
                            outlineColor: Cesium.Color.BLACK,
                            outlineWidth: 2,
                            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                            pixelOffset: new Cesium.Cartesian2(0, -20)
                        }
                    });
                    entities.push(label);
                }
            }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
        handler.setInputAction(function() {
            stop();
        }, Cesium.ScreenSpaceEventType.RIGHT_CLICK);
    }

    function stop() {
        active = false;
        if (handler) {
            handler.destroy();
            handler = null;
        }
    }

    return { start, stop, clear, isActive: () => active };
}
