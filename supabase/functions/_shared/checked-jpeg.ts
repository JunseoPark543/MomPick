import jpeg from "npm:jpeg-js@0.4.4";

// 원본 파일의 EXIF, 메모, 썸네일을 그대로 넘기지 않는다. 픽셀만 다시 JPEG로 저장한다.
export function cleanJpeg(bytes: Uint8Array, limit: number): Uint8Array | null {
  if (bytes.length < 4 || bytes.length > limit || bytes[0] !== 0xff || bytes[1] !== 0xd8 ||
      bytes[2] !== 0xff || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) return null;
  try {
    const { data, width, height } = jpeg.decode(bytes, {
      useTArray: true, tolerantDecoding: false, maxResolutionInMP: 5, maxMemoryUsageInMB: 80,
    });
    if (!width || !height || width > 4096 || height > 4096) return null;
    const result = jpeg.encode({ data, width, height }, 85).data;
    return result.length <= limit ? new Uint8Array(result) : null;
  } catch {
    return null;
  }
}

export function cleanAnalysisJpeg(base64: string) {
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  const result = cleanJpeg(bytes, 2 * 1024 * 1024);
  if (!result) return null;
  let raw = "";
  for (let i = 0; i < result.length; i += 16384) {
    raw += String.fromCharCode(...result.subarray(i, i + 16384));
  }
  return btoa(raw);
}
