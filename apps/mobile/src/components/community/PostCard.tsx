import { FACT_CHECK_LABELS } from '@mompick/shared';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/constants/theme';
import { CATEGORY_LABELS, type Post } from '@/lib/posts';
import { timeAgo } from '@/lib/time';

type Props = {
  post: Post;
};

export default function PostCard({ post }: Props) {
  const nickname = post.author?.nickname ?? '알 수 없음';

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/post/[id]', params: { id: post.id } })}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.copy}>
        <Text style={styles.title} numberOfLines={2}>
          {post.best_at ? <Text style={styles.best}>베스트 · </Text> : null}
          {post.title}
        </Text>
        <Text style={styles.details}>
          {nickname} · {post.neighborhood.dong} · {timeAgo(post.created_at)} · {CATEGORY_LABELS[post.category]}
          {post.like_count > 0 ? ` · 좋아요 ${post.like_count}` : ''}
          {post.fact_check_status ? (
            <Text style={post.fact_check_status === 'checked' ? styles.checked : styles.caution}>
              {' · '}{FACT_CHECK_LABELS[post.fact_check_status]}
            </Text>
          ) : null}
        </Text>
      </View>
      <View style={styles.comments}>
        <View style={styles.bubbleTail} />
        <Text accessibilityLabel={`댓글 ${post.comment_count}개`} style={styles.count}>
          {post.comment_count}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    backgroundColor: colors.surface,
    marginHorizontal: 18,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.background,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  title: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
    color: colors.text,
  },
  best: {
    color: colors.primary,
    fontWeight: '800',
  },
  details: {
    fontSize: 13,
    lineHeight: 18,
    color: '#796D67',
  },
  checked: {
    fontWeight: '600',
    color: '#2F7A4F',
  },
  caution: {
    fontWeight: '600',
    color: '#9A5B00',
  },
  comments: {
    minWidth: 32,
    paddingHorizontal: 7,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  bubbleTail: {
    position: 'absolute',
    bottom: -4,
    width: 7,
    height: 7,
    transform: [{ rotate: '45deg' }],
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  count: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
});
