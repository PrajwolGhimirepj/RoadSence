const LOCATION_TIMEOUT = 20000;
const TARGET_ACCURACY = 50;

// Give a coarse first reading time to improve, then stop using the device sensor.
export function locateUser(geolocation, onPosition, onError) {
  if (!geolocation) {
    onError({ code: 0 });
    return () => {};
  }

  let active = true;
  let watchId;
  let bestAccuracy = Infinity;
  let lastError = { code: 3 };

  const stop = () => {
    active = false;
    clearTimeout(timer);
    if (watchId !== undefined) geolocation.clearWatch(watchId);
  };

  const timer = setTimeout(() => {
    stop();
    if (bestAccuracy === Infinity) onError(lastError);
  }, LOCATION_TIMEOUT);

  watchId = geolocation.watchPosition(
    (position) => {
      if (!active) return;
      const { latitude, longitude, accuracy } = position.coords;
      if (
        !Number.isFinite(latitude) ||
        Math.abs(latitude) > 90 ||
        !Number.isFinite(longitude) ||
        Math.abs(longitude) > 180 ||
        !Number.isFinite(accuracy) ||
        accuracy < 0 ||
        accuracy >= bestAccuracy
      )
        return;

      bestAccuracy = accuracy;
      onPosition(position);
      if (accuracy <= TARGET_ACCURACY) stop();
    },
    (error) => {
      if (!active) return;
      lastError = error;
      if (error.code === 1) {
        stop();
        onError(error);
      }
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: LOCATION_TIMEOUT },
  );

  return stop;
}
