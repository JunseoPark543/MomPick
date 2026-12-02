import { Platform } from 'react-native';

// 초기 웹 공개에서는 중고거래와 마켓을 준비 중으로 표시한다.
export const isCommercePreparing = Platform.OS === 'web';
