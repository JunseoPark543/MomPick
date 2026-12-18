import { router } from 'expo-router';
import { useCallback } from 'react';

import { areGradesVisible } from '@/constants/launch';
import { useProfile } from '@/lib/profile';

// 숨김 기간에는 활동 후 등급 재계산과 승급 쿠폰 발급, 축하 화면을 모두 건너뛴다.
export function useLevelCheck() {
  const { checkLevel } = useProfile();

  return useCallback(async () => {
    if (!areGradesVisible) return;
    const result = await checkLevel();
    if (result && result.level > result.previous_level && result.level >= 1) {
      router.push({ pathname: '/level-up', params: { level: String(result.level) } });
    }
  }, [checkLevel]);
}
