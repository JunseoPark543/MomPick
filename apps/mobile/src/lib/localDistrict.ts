type District = [string, number[][]];

// 직선이 경계를 통과한 횟수로 다각형의 안팎을 판정한다. 섬과 내부 구멍도 구분한다.
function inside(ring: number[], x: number, y: number) {
  let odd = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i], yi = ring[i + 1], xj = ring[j], yj = ring[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) odd = !odd;
  }
  return odd;
}

export function districtAt(areas: District[], longitude: number, latitude: number) {
  const x = (longitude - 127) * 1e5;
  const y = (latitude - 37.5) * 1e5;
  return areas.find(([, rings]) => inside(rings[0], x, y) && !rings.slice(1).some((ring) => inside(ring, x, y)))?.[0] ?? null;
}

export async function findNearbyDistrict(): Promise<string | null> {
  if (!navigator.geolocation) throw new Error('위치 기능을 사용할 수 없어요.');
  const response = await fetch('/data/seoul-20261001.json');
  if (!response.ok) throw new Error('동네 경계 자료를 읽지 못했어요.');
  const areas: District[] = await response.json();
  const { coords } = await new Promise<GeolocationPosition>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }));
  if (!Number.isFinite(coords.accuracy) || coords.accuracy > 500) throw new Error('위치가 부정확해요.');
  return districtAt(areas, coords.longitude, coords.latitude);
}
