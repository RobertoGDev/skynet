const RAD = Math.PI / 180;

export function distanceKm(lat1, lon1, lat2, lon2) {
    const a = Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lon2 - lon1) * RAD) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}
