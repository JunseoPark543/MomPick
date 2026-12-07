import { FACT_CHECK_LABELS } from '@mompick/shared';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fontSize } from '@/constants/theme';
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
        <Text style={styles.byline} numberOfLines={1}>
          {nickname} · {post.neighborhood.dong}
        </Text>
        <Text style={styles.details}>
          {timeAgo(post.created_at)} · {CATEGORY_LABELS[post.category]}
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
    marginHorizontal: 24,
    paddingVertical: 17,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.background,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  title: {
    fontSize: fontSize.body,
    lineHeight: 24,
    fontWeight: '500',
    color: colors.text,
  },
  best: {
    color: colors.primary,
    fontWeight: '800',
  },
  byline: {
    color: colors.textMuted,
    fontSize: fontSize.caption,
    lineHeight: 20,
  },
  details: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textMuted,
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
    minWidth: 38,
    paddingHorizontal: 9,
    height: 27,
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
    fontSize: fontSize.caption,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
});
