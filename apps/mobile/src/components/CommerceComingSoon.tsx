import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import TopBar from '@/components/TopBar';
import { colors, fontSize } from '@/constants/theme';

const copy = {
  used: {
    title: '중고',
    headline: '중고 장터 준비 중이에요',
    emoji: '🧸',
    message: '장난감들이 새 집에 가려고 짐을 싸고 있어요.',
  },
  market: {
    title: '마켓',
    headline: '마켓 준비 중이에요',
    emoji: '🛒',
    message: '장바구니가 아직 낮잠 자는 중이에요.',
  },
};

export default function CommerceComingSoon({ section, children }: PropsWithChildren<{ section: keyof typeof copy }>) {
  const { title, headline, emoji, message } = copy[section];
  const isMarket = section === 'market';

  return (
    <View style={styles.container}>
      <TopBar>
        <Text style={styles.heading}>{title}</Text>
      </TopBar>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.preview} aria-hidden pointerEvents="none">
          <View style={styles.search} />
          <View style={styles.filters}>
            {[0, 1, 2, 3].map((number) => (
              <View key={number} style={styles.filter} />
            ))}
          </View>
          <View style={isMarket ? styles.grid : styles.list}>
            {[0, 1, 2, 3].map((number) => (
              <View key={number} style={isMarket ? styles.tile : styles.row}>
                <View style={[styles.thumbnail, isMarket && styles.marketThumbnail]} />
                <View style={styles.lines}>
                  <View style={styles.longLine} />
                  <View style={styles.shortLine} />
                </View>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.notice}>
          <Text style={styles.emoji} aria-hidden>{emoji}</Text>
          <Text accessibilityRole="header" style={styles.headline}>{headline}</Text>
          <Text style={styles.message}>{message}</Text>
          {children}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  heading: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.text,
  },
  content: {
    position: 'relative',
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 24,
  },
  preview: {
    position: 'absolute',
    top: 8,
    width: '100%',
    maxWidth: 640,
    paddingHorizontal: 16,
    gap: 18,
    opacity: 0.8,
    filter: 'blur(7px)',
  },
  search: {
    height: 44,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 2,
  },
  filters: {
    flexDirection: 'row',
    gap: 12,
  },
  filter: {
    flex: 1,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.primarySoft,
  },
  list: {
    gap: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  tile: {
    width: '48%',
    gap: 14,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  thumbnail: {
    width: 72,
    height: 72,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
  },
  marketThumbnail: {
    width: '100%',
    height: 112,
  },
  lines: {
    gap: 10,
    flexGrow: 1,
  },
  longLine: {
    width: '90%',
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.border,
  },
  shortLine: {
    width: '54%',
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.border,
  },
  notice: {
    width: '100%',
    maxWidth: 390,
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 22,
    paddingVertical: 28,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  emoji: {
    fontSize: 42,
  },
  headline: {
    fontSize: fontSize.title,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
  },
  message: {
    fontSize: fontSize.body,
    lineHeight: 25,
    color: colors.text,
    textAlign: 'center',
  },
});
