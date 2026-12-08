import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import AppButton from '@/components/AppButton';
import AppTextInput from '@/components/AppTextInput';
import { colors, fontSize } from '@/constants/theme';
import { authErrorMessage } from '@/lib/authErrors';
import { supabase } from '@/lib/supabase';
import { recordBuyerWebLogin } from '@/lib/webActivity';

// 마이 탭과 다른 화면에서 열린 로그인 페이지가 같은 로그인 양식을 사용한다.
export default function EmailLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    if (loading) return;
    if (!email.trim() || !password) {
      setErrorMessage('이메일과 비밀번호를 입력해 주세요.');
      return;
    }

    setLoading(true);
    setErrorMessage('');
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);

    if (error) {
      setErrorMessage(authErrorMessage(error));
    } else if (data.session) {
      void recordBuyerWebLogin().catch(() => {});
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.intro}>
        <Text style={styles.title}>로그인</Text>
        <Text style={styles.description}>이메일로 맘픽에 로그인해 주세요.</Text>
      </View>

      <View style={styles.form}>
        <AppTextInput
          label="이메일"
          accessibilityLabel="이메일"
          value={email}
          onChangeText={setEmail}
          placeholder="example@email.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
        />
        <AppTextInput
          label="비밀번호"
          accessibilityLabel="비밀번호"
          value={password}
          onChangeText={setPassword}
          placeholder="비밀번호"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          onSubmitEditing={handleLogin}
        />
        {errorMessage ? <Text style={styles.error} accessibilityLiveRegion="polite">{errorMessage}</Text> : null}
        <AppButton title="로그인" onPress={handleLogin} loading={loading} />
      </View>

      <View style={styles.signup}>
        <Text style={styles.description}>아직 맘픽 계정이 없나요?</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/signup')}
          style={({ pressed }) => [styles.signupButton, pressed && styles.pressed]}>
          <Text style={styles.signupLabel}>회원가입</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 28 },
  intro: { gap: 8 },
  title: { fontSize: 28, fontWeight: '800', color: colors.text },
  description: { fontSize: fontSize.body, color: colors.textMuted, lineHeight: 25 },
  form: { gap: 18 },
  error: { fontSize: fontSize.body, color: colors.error },
  signup: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 24, gap: 14 },
  signupButton: {
    minHeight: 56,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  signupLabel: { fontSize: fontSize.button, fontWeight: '700', color: colors.text },
  pressed: { opacity: 0.7 },
});
