import { Platform } from 'react-native';

// 초기 웹 공개에서는 중고거래와 마켓을 준비 중으로 표시한다.
export const isCommercePreparing = Platform.OS === 'web';

// 중고 디자인은 개발 서버나 미리보기용 웹 빌드에서만 먼저 확인한다.
export const isUsedDesignPreview = __DEV__ || process.env.EXPO_PUBLIC_USED_DESIGN_PREVIEW === '1';
export const isUsedPreparing = isCommercePreparing && !isUsedDesignPreview;
