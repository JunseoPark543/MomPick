import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

import { areGradesVisible, arePerksVisible, isCommercePreparing, isSterilizationEnabled } from '@/constants/launch';
import { colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { preventWebOverscroll } from '@/lib/preventWebOverscroll';
import { ProfileProvider, useProfile } from '@/lib/profile';
import { clearUsedListingDraft } from '@/lib/usedListingDraft';
import { recordMemberActivity } from '@/lib/partner';
import { recordBuyerWebVisit } from '@/lib/webActivity';

// 로그인 상태를 확인할 때까지 시작 화면(스플래시)을 유지한다
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS === 'web') return preventWebOverscroll();
  }, []);

  useEffect(() => {
    void recordBuyerWebVisit().catch(() => {});
  }, []);

  return (
    <AuthProvider>
      <ProfileProvider>
        <StatusBar style="dark" />
        <RootNavigator />
      </ProfileProvider>
    </AuthProvider>
  );
}

function RootNavigator() {
  const { session, isLoading: authLoading } = useAuth();
  const { isOnboarded, isLoading: profileLoading } = useProfile();
  const memberId = session?.user.id;

  useEffect(() => {
    if (!memberId || typeof document === 'undefined') return;
    const record = () => {
      if (!document.hidden) void recordMemberActivity(memberId);
    };
    record();
    document.addEventListener('visibilitychange', record);
    return () => document.removeEventListener('visibilitychange', record);
  }, [memberId]);
  useEffect(() => () => clearUsedListingDraft(), [session?.user.id]);

  useEffect(() => {
    if (Platform.OS !== 'web' || authLoading || profileLoading) return;
    const startup = document.getElementById('mompik-startup');
    if (!startup) return;

    let fading = false;
    let removalTimer: ReturnType<typeof setTimeout> | undefined;
    const onFadeEnd = (event: AnimationEvent) => {
      if (event.target === startup && event.animationName === 'mompik-startup-fade') startup.remove();
    };
    startup.addEventListener('animationend', onFadeEnd);

    const visibleTimer = setTimeout(() => {
      // 시작 화면이 이미 시간 초과로 숨겨진 경우 다시 보이지 않게 한다.
      if (window.getComputedStyle(startup).visibility === 'hidden') {
        startup.remove();
        return;
      }
      fading = true;
      startup.setAttribute('data-ready', 'true');
      startup.setAttribute('aria-hidden', 'true');
      // 애니메이션 종료 이벤트가 오지 않아도 화면을 가리지 않도록 한다.
      removalTimer = setTimeout(() => startup.remove(), 1100);
    }, 1800);

    return () => {
      clearTimeout(visibleTimer);
      if (removalTimer) clearTimeout(removalTimer);
      startup.removeEventListener('animationend', onFadeEnd);
      if (fading) startup.remove();
    };
  }, [authLoading, profileLoading]);

  // 웹에서 상세 주소를 직접 열면 로그인 정보와 프로필이 서로 다른 시점에 복원된다.
  // 그 사이에는 온보딩 여부를 아직 알 수 없으므로 Stack.Protected가 현재 상세 화면을
  // 첫 화면으로 바꾸지 않게, 두 정보가 준비될 때까지 화면 전환 자체를 미룬다.
  if (authLoading || profileLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  SplashScreen.hide();
  const loggedIn = !!session;

  return (
    <View style={styles.flex}>
      <Stack screenOptions={{ headerShown: false }}>
        {/* 누구나: 상태에 맞는 화면으로 보내주는 안내 화면 */}
        <Stack.Screen name="index" />
        <Stack.Screen name="welcome" options={{ ...detailHeader, title: '지역 제휴 안내' }} />
        {/* 누구나: 약관·개인정보처리방침 (가입 화면에서도 열 수 있게) */}
        <Stack.Screen name="legal/[doc]" options={{ ...detailHeader, title: '' }} />

        {/* 둘러보기: 비회원 + 시작하기를 마친 회원 */}
        <Stack.Protected guard={!loggedIn || isOnboarded}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="post/[id]" options={{ ...detailHeader, title: '' }} />
          <Stack.Screen name="used/[id]" options={{ ...detailHeader, title: '' }} />
          <Stack.Screen name="product/[id]" options={{ ...detailHeader, title: '' }} />
          <Stack.Screen name="market/kids-cafes" options={{ ...detailHeader, ...marketHeader, title: '키즈카페' }} />
          <Stack.Screen name="market/partner-cafes" options={{ ...detailHeader, ...marketHeader, title: '맘픽 제휴 키즈카페' }} />
          <Stack.Screen name="market/cafe/[id]" options={{ ...detailHeader, ...marketHeader, title: '' }} />
          <Stack.Screen name="market/babyfood" options={{ ...detailHeader, ...marketHeader, title: '이유식' }} />
          <Stack.Protected guard={areGradesVisible}>
            <Stack.Screen name="grades" options={{ ...detailHeader, title: '등급 안내' }} />
          </Stack.Protected>
        </Stack.Protected>

        {/* 글쓰기·신고: 시작하기까지 마친 회원만 */}
        <Stack.Protected guard={loggedIn && isOnboarded}>
          <Stack.Screen name="post/write" options={{ ...detailHeader, title: '글쓰기' }} />
          <Stack.Screen name="report" options={{ ...detailHeader, title: '신고하기', presentation: 'modal' }} />
          <Stack.Screen name="used/new" options={{ ...detailHeader, title: '내 물건 팔기' }} />
          <Stack.Screen name="chats" options={{ ...detailHeader, title: '채팅' }} />
          <Stack.Screen name="chat/[roomId]" options={{ ...detailHeader, title: '채팅' }} />
          <Stack.Screen name="profile/edit" options={{ ...detailHeader, title: '내 정보 수정' }} />
          <Stack.Screen name="profile/[field]" options={{ ...detailHeader, title: '' }} />
          <Stack.Screen name="checkout" options={{ ...detailHeader, title: '주문하기' }} />
          <Stack.Screen name="subscribe" options={{ ...detailHeader, title: '정기 구독' }} />
          <Stack.Protected guard={!isCommercePreparing}>
            <Stack.Screen name="orders" options={{ ...detailHeader, title: '주문·구독 내역' }} />
          </Stack.Protected>
          <Stack.Protected guard={isSterilizationEnabled}>
            <Stack.Screen name="sterilize/new" options={{ ...detailHeader, title: '살균 서비스 신청' }} />
            <Stack.Screen name="sterilize/history" options={{ ...detailHeader, title: '살균 신청 내역' }} />
          </Stack.Protected>
          <Stack.Protected guard={areGradesVisible}>
            <Stack.Screen name="level-up" options={{ ...detailHeader, title: '', presentation: 'modal' }} />
          </Stack.Protected>
          <Stack.Protected guard={arePerksVisible}>
            <Stack.Screen name="perks" options={{ ...detailHeader, title: '숲 맘 특권' }} />
          </Stack.Protected>
          <Stack.Screen name="coupons" options={{ ...detailHeader, title: '쿠폰함' }} />
          <Stack.Screen name="settings" options={{ ...detailHeader, title: '설정' }} />
        </Stack.Protected>

        {/* 가입했지만 닉네임·아이·동네를 아직 안 정한 회원 */}
        <Stack.Protected guard={loggedIn && !isOnboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>

        {/* 로그인 안 한 사람 */}
        <Stack.Protected guard={!loggedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
    </View>
  );
}

// 탭 바깥 화면(글 상세 등)의 위쪽 제목줄 모양
const detailHeader = {
  headerShown: true,
  headerStyle: { backgroundColor: colors.background },
  headerTitleStyle: { fontSize: 20, fontWeight: '700' as const, color: colors.text },
  headerTintColor: colors.text,
  headerShadowVisible: false,
  headerBackButtonDisplayMode: 'minimal' as const,
};

// 마켓 목록은 흰 바탕이라 제목줄도 흰색으로 맞춘다
const marketHeader = {
  headerStyle: { backgroundColor: colors.surface },
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
