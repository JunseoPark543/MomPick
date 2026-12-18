import { areGradesVisible, isSterilizationEnabled } from '@mompick/shared';
import { Platform } from 'react-native';

export { areGradesVisible, isSterilizationEnabled };

// 초기 웹 공개에서는 마켓 주문·구독을 가린다.
export const isCommercePreparing = Platform.OS === 'web';
export const arePerksVisible = areGradesVisible && !isCommercePreparing;

// 울베베 탭을 공개한 뒤에도 실제 대화는 관리자 설정에서 켜야 한다.
export const isUlbebePreparing = Platform.OS === 'web';

// 중고는 별도로 공개한다. 웹 빌드에서 0을 지정하면 준비 중 안내로 돌아간다.
export const isUsedDesignPreview = process.env.EXPO_PUBLIC_USED_DESIGN_PREVIEW !== '0';
export const isUsedPreparing = isCommercePreparing && !isUsedDesignPreview;

export const isUsedPhotoAnalysisEnabled = process.env.EXPO_PUBLIC_USED_PHOTO_AI_ENABLED === '1';
export const isUsedInventoryEnabled = process.env.EXPO_PUBLIC_USED_INVENTORY_ENABLED === '1';
