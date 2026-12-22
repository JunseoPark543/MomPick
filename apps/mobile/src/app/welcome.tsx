import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';

import AppButton from '@/components/AppButton';
import FormScreen from '@/components/FormScreen';
import { colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { validGuide } from '@/lib/partner';
import { useProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

type Guide = { name: string; notice: string; offer: string; district: string; used_at: string | null };

export default function Welcome() {
  const { partner } = useLocalSearchParams<{ partner?: string }>();
  const { session } = useAuth();
  return <PartnerGuide key={String(partner) + '/' + (session?.user.id ?? '')} partner={partner} />;
}

function PartnerGuide({ partner }: { partner?: string }) {
  const { session } = useAuth();
  const member = session?.user.id;
  const { isOnboarded, hasChild } = useProfile();
  const [data, setData] = useState<Guide | null | undefined>(validGuide(partner) ? undefined : null);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!validGuide(partner)) return;
    supabase.rpc('open_partner_guide', { p_id: partner }).maybeSingle().then(result => {
      if (!active) return;
      if (result.error) setError('안내를 불러오지 못했어요. 연결을 확인해 주세요.');
      setData(result.data ?? null);
    });
    return () => { active = false; };
  }, [partner, member, retry]);

  async function redeem() {
    if (!member || busy || !validGuide(partner) || !data || data.used_at) return;
    if (!await confirm('현장에서 사용하시겠어요?', '직원에게 화면을 보여 준 후 한 번만 사용해 주세요. 사용하면 되돌릴 수 없어요.', '지금 사용')) return;
    setBusy(true);
    const result = await supabase.rpc('use_partner_offer', { p_id: partner });
    if (result.error) setError('사용 여부를 확인하지 못했어요. 안내를 다시 열어 확인해 주세요.');
    else {
      setData({ ...data, used_at: result.data });
      setError('');
    }
    setBusy(false);
  }

  return (
    <FormScreen>
      {data === undefined ? <ActivityIndicator color={colors.primary} /> : data && partner ? <>
        <View style={styles.card}>
          <Image source={require('../../assets/images/ulbebe.webp')} style={styles.mascot} accessibilityLabel="울베베" />
          <Text style={styles.kicker}>지역 제휴 안내 · {data.district}</Text>
          <Text accessibilityRole="header" style={styles.title}>{data.name}</Text>
          <Text style={styles.body}>{data.notice}</Text>
        </View>
        <Text style={styles.title}>집에 돌아온 뒤에도 함께해요</Text>
        <Text style={styles.body}>“유모차로 산책하기 좋은 길이 있을까요?”처럼 한 가지 질문으로 시작해 보세요.</Text>
        <Text style={styles.body}>출산 전에는 동네 이웃에게 물어보고, 출산 후에는 아이 출생 연월을 등록해 같은 달에 태어난 동기들을 만나세요. 개인정보는 글에 남기지 마세요.</Text>
        {!session ? <>
          <AppButton title="맘픽 시작하기" onPress={() => router.push({ pathname: '/signup', params: { partner } })} />
          <AppButton title="이미 회원이에요" variant="text" onPress={() => router.push('/login')} />
        </> : !isOnboarded ? <AppButton title="내 동네 설정하기" onPress={() => router.replace('/onboarding')} /> : <>
          <AppButton title="동네에 질문하기" onPress={() => router.push({ pathname: '/post/write', params: { board: 'local', prompt: 'first' } })} />
          {hasChild ? <AppButton title="동기 모임 보기" variant="text" onPress={() => router.push({ pathname: '/community', params: { board: 'cohort' } })} />
            : <AppButton title="출생 연월 등록하기" variant="text" onPress={() => router.push({ pathname: '/profile/[field]', params: { field: 'child', next: 'cohort' } })} />}
        </>}
        {data.offer ? <View style={styles.coupon}>
          <Text style={styles.kicker}>제휴 광고 · 현장 쿠폰</Text>
          <Text style={styles.title}>{data.offer}</Text>
          {data.used_at ? <Text style={styles.body}>사용 완료 · {new Date(data.used_at).toLocaleString('ko-KR', {timeZone:'Asia/Seoul'})}</Text>
            : member && isOnboarded ? <AppButton title="직원과 함께 쿠폰 사용" onPress={redeem} loading={busy} />
            : <Text style={styles.body}>로그인과 동네 설정 후 같은 QR을 다시 열면 한 번 사용할 수 있어요.</Text>}
          {!!error && <Text accessibilityRole="alert">{error}</Text>}
        </View> : null}
      </> : error ? <>
        <Text accessibilityRole="alert">{error}</Text>
        <AppButton title="다시 불러오기" onPress={() => { setError(''); setData(undefined); setRetry(n => n + 1); }} />
      </> : <Text style={styles.body}>안내가 종료되었거나 주소가 올바르지 않아요.</Text>}
      <AppButton title="맘픽 둘러보기" variant="text" onPress={() => router.replace(session && !isOnboarded ? '/onboarding' : '/home')} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.primarySoft, padding: 24, borderRadius: 22, gap: 10 },
  mascot: { width: 82, height: 82 },
  kicker: { fontSize: 14, fontWeight: '700', color: '#99424B' },
  title: { fontSize: 21, fontWeight: '800', color: colors.text },
  body: { fontSize: 16, lineHeight: 25, color: colors.text },
  coupon: { padding: 18, borderWidth: 1, borderColor: colors.border, borderRadius: 18, gap: 12 },
});
