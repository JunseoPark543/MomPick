import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, Image, Pressable, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';

import { CommunityIntro, GradeBanner } from '@/components/community/CommunityIntro';
import PostCard from '@/components/community/PostCard';
import TopBar from '@/components/TopBar';
import { areGradesVisible } from '@/constants/launch';
import { colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { fromBirthMonthDate } from '@/lib/childAge';
import { CATEGORY_LABELS, type Category, type Feed, type Post } from '@/lib/posts';
import { useProfile } from '@/lib/profile';
import { useRequireLogin } from '@/lib/requireLogin';
import { useCommunityPosts } from '@/lib/useCommunityPosts';

const headerLogo = require('../../../assets/images/logo-header.png');

const POSTS_BEFORE_HIGHLIGHTS = 5;

type CommunityTab = Feed | 'contests';

const boards: { value: CommunityTab; label: string }[] = [
  { value: 'all', label: '전체글 보기' },
  { value: 'local', label: '우리 동네' },
  { value: 'cohort', label: '동기 모임' },
  { value: 'best', label: '인기글' },
  { value: 'contests', label: '대회' },
];

export default function CommunityScreen() {
  const { session } = useAuth();
  const { profile, childBirthMonth } = useProfile();
  const requireLogin = useRequireLogin();
  const list = useRef<FlatList<Post>>(null);
  const sigungu = profile?.neighborhood?.sigungu ?? null;
  const { board } = useLocalSearchParams<{ board?: string }>();
  const selectedTab = boards.find(b => b.value === board)?.value ?? (session ? 'local' : 'all');
  const [category, setCategory] = useState<Category | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const tab = !session && (selectedTab === 'local' || selectedTab === 'cohort') ? 'all' : selectedTab;
  const showingContests = tab === 'contests';
  const feed = showingContests ? 'all' : tab;
  const overview = (feed === 'all' || feed === 'local') && !category && !search;
  const { posts, popularPosts, loading, refreshing, loadingMore, errorMessage, refresh, loadMore } = useCommunityPosts({
    feed, sigungu, cohortMonth: childBirthMonth, category, search, showPopular: overview, userId: session?.user.id,
    enabled: !showingContests && (feed !== 'cohort' || !!childBirthMonth),
  });

  function scrollToStart() {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }

  function selectBoard(next: CommunityTab) {
    const open = () => {
      router.setParams({ board: next });
      setCategory(null);
      setSearch('');
      setDraft('');
      setSearchOpen(false);
      scrollToStart();
    };
    if (next === 'local' || next === 'cohort') void requireLogin(open);
    else open();
  }

  function toggleSearch() {
    if (searchOpen) {
      setSearch('');
      setDraft('');
      scrollToStart();
    }
    setSearchOpen(!searchOpen);
  }

  function submitSearch() {
    setSearch(draft.trim());
    scrollToStart();
  }

  const titles = {
    all: '동네 육아 이야기',
    local: sigungu ? `${sigungu} 육아 이야기` : '우리 동네 이야기',
    cohort: cohortTitle(childBirthMonth),
    best: '동네 인기글',
  };
  const title = search ? `‘${search}’ 검색 결과` : category ? `${CATEGORY_LABELS[category]} 글` : titles[feed];

  function renderHighlights() {
    if (!areGradesVisible && popularPosts.length === 0) return null;
    return (
      <View>
        {areGradesVisible && <GradeBanner />}
        {popularPosts.length > 0 && (
          <View>
            <View style={styles.sectionHeading}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>인기글</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="인기글 더보기" onPress={() => selectBoard('best')} style={styles.more}>
                <Text style={styles.moreText}>더보기</Text>
                <Ionicons name="chevron-forward" size={15} color={colors.primary} />
              </Pressable>
            </View>
            {popularPosts.map(post => <PostCard key={post.id} post={post} />)}
          </View>
        )}
        {posts.length > POSTS_BEFORE_HIGHLIGHTS && <Text accessibilityRole="header" style={[styles.sectionTitle, styles.latest]}>최신글 이어보기</Text>}
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <View style={styles.column}>
        <TopBar>
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="맘픽 홈" onPress={() => router.navigate('/home')} style={styles.iconButton}>
              <Image alt="" source={headerLogo} resizeMode="contain" style={styles.brand} />
            </Pressable>
            <Text accessibilityRole="header" style={styles.headerTitle}>맘픽 동네모임</Text>
            <View style={styles.iconButton}>
              {!showingContests && (
                <Pressable accessibilityRole="button" accessibilityLabel={searchOpen ? '검색 닫기' : '게시글 검색'} aria-expanded={searchOpen} onPress={toggleSearch} style={styles.iconButton}>
                  <Ionicons name={searchOpen ? 'close-outline' : 'search-outline'} size={24} color={colors.text} />
                </Pressable>
              )}
            </View>
          </View>
        </TopBar>

        {searchOpen && (
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={colors.textMuted} />
            <TextInput
              autoFocus accessibilityLabel="검색할 글 제목" placeholder="글 제목 검색" placeholderTextColor={colors.textMuted}
              value={draft} onChangeText={setDraft} maxLength={100} returnKeyType="search" onSubmitEditing={submitSearch} style={styles.input}
            />
            <Pressable accessibilityRole="button" onPress={submitSearch} style={styles.searchSubmit}><Text style={styles.moreText}>검색</Text></Pressable>
          </View>
        )}
        <View style={styles.boardBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.boards}>
            {boards.map(({ value, label }) => (
              <Pressable key={value} accessibilityRole="button" aria-pressed={tab === value} onPress={() => selectBoard(value)} style={styles.board}>
                <Text style={[styles.boardLabel, tab === value && styles.boardSelected]}>{label}</Text>
                {tab === value && <View style={styles.underline} />}
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {tab === 'cohort' && !childBirthMonth ? (
          <View style={styles.contests}>
            <Ionicons name="people-outline" size={32} color={colors.primary} />
            <Text style={styles.contestsText}>출산 후 연월을 등록하면 같은 달에 태어난 동기들을 만날 수 있어요.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push({pathname:'/profile/[field]',params:{field:'child'}})}>
              <Text style={styles.moreText}>아이 출생 연월 등록하기</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => selectBoard('local')}><Text style={styles.moreText}>우리 동네에서 이야기하기</Text></Pressable>
          </View>
        ) : showingContests ? (
          <View style={styles.contests}>
            <Ionicons name="trophy-outline" size={30} color={colors.primary} />
            <Text style={styles.contestsText}>아직 등록된 대회가 없어요.</Text>
          </View>
        ) : (
          <>
            <FlatList
              ref={list} style={styles.list} data={posts} keyExtractor={post => post.id}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item, index }) => (
                <>
                  <PostCard post={item} />
                  {overview && index + 1 === Math.min(POSTS_BEFORE_HIGHLIGHTS, posts.length) && renderHighlights()}
                </>
              )}
              onEndReached={loadMore} onEndReachedThreshold={0.4}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
              ListHeaderComponent={
                <CommunityIntro category={category} onCategory={next => { setCategory(next); scrollToStart(); }} title={title} />
              }
              ListEmptyComponent={
                loading ? <ActivityIndicator accessibilityLabel="글 불러오는 중" color={colors.primary} style={styles.spinner} /> :
                !errorMessage ? (
                  <View>
                    <Text style={styles.empty}>{search || category ? '조건에 맞는 글이 없어요.' : feed === 'best' ? '아직 베스트로 선정된 글이 없어요.' : '아직 글이 없어요. 첫 이야기를 들려주세요.'}</Text>
                    {overview && renderHighlights()}
                  </View>
                ) : undefined
              }
              ListFooterComponent={errorMessage ? (
                <View style={styles.feedback}>
                  <Text style={styles.feedbackText}>{errorMessage}</Text>
                  <Pressable accessibilityRole="button" onPress={refresh} style={styles.searchSubmit}><Text style={styles.moreText}>다시 시도</Text></Pressable>
                </View>
              ) : loadingMore ? <ActivityIndicator color={colors.primary} /> : undefined}
              contentContainerStyle={styles.listContent}
            />

            <Pressable
              accessibilityRole="button" accessibilityLabel="글쓰기"
              onPress={() => requireLogin(() => router.push({ pathname: '/post/write', params: { board: feed === 'cohort' ? 'cohort' : 'local' } }))}
              style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}>
              <Ionicons name="add" size={26} color={colors.surface} />
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

function cohortTitle(birthMonth: string | null) {
  if (!birthMonth) return '동기 모임';
  const { year, month } = fromBirthMonthDate(birthMonth);
  return `${year}년 ${month}월생 동기 모임`;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background, alignItems: 'center' },
  column: { flex: 1, width: '100%', maxWidth: 680, backgroundColor: colors.surface },
  header: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  brand: { width: 44, height: 28 },
  headerTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  boardBar: { borderBottomWidth: 1, borderBottomColor: colors.border },
  boards: { flexGrow: 1, maxWidth: 416, paddingHorizontal: 4, justifyContent: 'space-evenly' },
  board: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  boardLabel: { fontSize: 15, fontWeight: '500', color: '#796D67' },
  boardSelected: { color: colors.text, fontWeight: '800' },
  underline: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, borderRadius: 2, backgroundColor: colors.primary },
  searchBox: { marginHorizontal: 18, paddingLeft: 12, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 9, borderWidth: 1, borderColor: colors.border },
  input: { minWidth: 0, flex: 1, paddingVertical: 9, fontSize: 16, color: colors.text },
  searchSubmit: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  list: { flex: 1 },
  listContent: { paddingBottom: 84 },
  sectionHeading: { marginHorizontal: 18, marginTop: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 18, lineHeight: 24, fontWeight: '800', color: colors.text },
  latest: { marginHorizontal: 18, marginTop: 14, marginBottom: 2 },
  more: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 3 },
  moreText: { fontSize: 14, fontWeight: '600', color: '#A33C46' },
  spinner: { marginVertical: 36 },
  contests: { paddingHorizontal: 18, paddingVertical: 48, alignItems: 'center', gap: 12 },
  contestsText: { color: colors.textMuted, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  empty: { margin: 24, paddingVertical: 14, lineHeight: 22, textAlign: 'center', fontSize: 15, color: colors.textMuted },
  feedback: { alignItems: 'center', margin: 24 },
  feedbackText: { color: colors.text, fontSize: 15, textAlign: 'center' },
  fab: {
    position: 'absolute', right: 14, bottom: 12, width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    boxShadow: '0 3px 12px rgba(124, 54, 64, 0.23)',
  },
  fabPressed: { opacity: 0.85 },
});
