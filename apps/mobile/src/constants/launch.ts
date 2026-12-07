import { Platform } from 'react-native';

// 초기 웹 공개에서는 중고거래와 마켓을 준비 중으로 표시한다.
export const isCommercePreparing = Platform.OS === 'web';

// 중고 탭은 보관함·추천의 화면 예시를 공개한다. 웹 빌드에서 0을 지정하면 준비 중 안내로 돌아간다.
export const isUsedDesignPreview = process.env.EXPO_PUBLIC_USED_DESIGN_PREVIEW !== '0';
export const isUsedPreparing = isCommercePreparing && !isUsedDesignPreview;

export const isUsedPhotoAnalysisEnabled = process.env.EXPO_PUBLIC_USED_PHOTO_AI_ENABLED === '1';
export const isUsedInventoryEnabled = process.env.EXPO_PUBLIC_USED_INVENTORY_ENABLED === '1';
