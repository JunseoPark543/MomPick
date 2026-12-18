import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';

import TopBar from '@/components/TopBar';
import { colors, fontSize } from '@/constants/theme';

const mascotLabel = '분홍 포대기에 싸인 울베베 마스코트';

export default function UlbebeComingSoon() {
  return (
    <View style={styles.container}>
      <TopBar>
        <Text accessibilityRole="header" style={styles.title}>울베베</Text>
      </TopBar>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.notice}>
          <View style={styles.illustration}>
            <View style={styles.glow} aria-hidden />
            <Ionicons name="sparkles" size={26} color="#F8B755" style={styles.sparkles} aria-hidden />
            <Image
              source={require('../../assets/images/ulbebe.webp')}
              resizeMode="contain"
              style={styles.mascot}
              accessibilityLabel={mascotLabel}
              alt={mascotLabel}
            />
            <View style={styles.shadow} aria-hidden />
          </View>
          <Text accessibilityRole="header" style={styles.headline}>육아 AI 시스템</Text>
          <Text style={styles.message}>준비 중입니다</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  notice: {
    width: '100%',
    maxWidth: 390,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 28,
    paddingBottom: 36,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: '0 10px 36px rgba(141, 71, 47, 0.06)',
  },
  illustration: {
    width: '100%',
    maxWidth: 208,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  glow: {
    position: 'absolute',
    width: '89%',
    aspectRatio: 1,
    backgroundColor: colors.primarySoft,
    borderRadius: 100,
    filter: 'blur(23px)',
  },
  sparkles: { position: 'absolute', right: '5%', top: '16%' },
  mascot: { width: '100%', height: '100%' },
  shadow: {
    position: 'absolute',
    bottom: 0,
    width: '46%',
    height: 9,
    borderRadius: '50%',
    backgroundColor: 'rgba(209, 86, 85, 0.19)',
    filter: 'blur(4px)',
  },
  headline: { color: colors.text, fontSize: fontSize.title, fontWeight: '800', textAlign: 'center' },
  message: { marginTop: 8, color: '#77635D', fontSize: fontSize.body, lineHeight: 25, textAlign: 'center' },
});
