import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Platform, type ColorValue } from 'react-native';

import { colors, fontSize } from '@/constants/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

function tabIcon(name: IconName) {
  return function TabIcon({ color }: { color: ColorValue }) {
    return <Ionicons name={name} size={26} color={color as string} />;
  };
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: {
          fontSize: fontSize.tabLabel,
          fontWeight: '600',
          ...(Platform.OS === 'web' ? { lineHeight: 18 } : {}),
        },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          // 홈 화면의 하단 표시줄과 메뉴 글자 사이에 여백을 둔다.
          ...(Platform.OS === 'web' ? { height: 72, paddingBottom: 12 } : {}),
        },
        // 각 탭 화면이 위쪽 제목줄(TopBar)을 직접 그린다
        headerShown: false,
      }}>
      <Tabs.Screen name="home" options={{ title: '홈', tabBarIcon: tabIcon('home-outline') }} />
      <Tabs.Screen name="community" options={{ title: '동네', tabBarIcon: tabIcon('people-outline') }} />
      <Tabs.Screen name="used" options={{ title: '중고', tabBarIcon: tabIcon('swap-horizontal-outline') }} />
      <Tabs.Screen name="market" options={{ title: '마켓', tabBarIcon: tabIcon('bag-handle-outline') }} />
      <Tabs.Screen name="ulbebe" options={{ title: '울베베', tabBarIcon: tabIcon('heart-outline') }} />
      <Tabs.Screen name="my" options={{ title: '마이', tabBarIcon: tabIcon('person-outline') }} />
    </Tabs>
  );
}
