import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import CommerceComingSoon from '@/components/CommerceComingSoon';
import RegionPicker from '@/components/RegionPicker';
import TopBar from '@/components/TopBar';
import UsedMarketplace from '@/components/used/UsedMarketplace';
import UsedPhotoRegistration from '@/components/used/UsedPhotoRegistration';
import { UsedSections } from '@/components/used/UsedSections';
import { isUsedDesignPreview, isUsedPreparing } from '@/constants/launch';
import { colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { useProfile } from '@/lib/profile';
import { useRequireLogin } from '@/lib/requireLogin';
import { supabase } from '@/lib/supabase';
import { USED_COLUMNS, type UsedCategory, type UsedItem } from '@/lib/used';
import { prepareUsedListingDraft, type UsedListingDraft } from '@/lib/usedListingDraft';

const tabs = [
  { id: 'market', label: '중고마켓' },
  { id: 'owned', label: '내 육아용품' },
  { id: 'recommend', label: 'AI 추천' },
  { id: 'trades', label: '내 거래' },
] as const;
type Section = typeof tabs[number]['id'];

export default function UsedScreen() {
  return isUsedPreparing ? <CommerceComingSoon section="used" /> : <UsedHub />;
}

function UsedHub() {
  const params = useLocalSearchParams<{ section?: string; view?: string }>();
  const section = tabs.find(tab => tab.id === params.section)?.id ?? 'market';
  const photoOpen = params.view === 'photo';
  const { session } = useAuth();
  const requireLogin = useRequireLogin();
  const [searchOpen, setSearchOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');

  function select(next: Section) {
    router.setParams({ section: next, view: undefined });
    setSearchOpen(false);
    setDraft('');
    setSearch('');
  }

  function toggleSearch() {
    if (section === 'market' && !photoOpen && searchOpen) {
      setSearchOpen(false);
      setDraft('');
      setSearch('');
    } else {
      router.setParams({ section: 'market', view: undefined });
      setSearchOpen(true);
    }
  }

  function goBack() {
    if (photoOpen) router.setParams({ view: undefined });
    else if (router.canGoBack()) router.back();
    else router.navigate('/home');
  }

  const openPhoto = () => router.setParams({ view: 'photo' });
  const openManual = () => { void requireLogin(() => router.push('/used/new')); };
  const openChats = () => { void requireLogin(() => router.push('/chats')); };
  function openListingDraft(confirmed: UsedListingDraft) {
    void requireLogin(() => {
      if (!session) return;
      const token = prepareUsedListingDraft(session.user.id, confirmed);
      router.push({ pathname: '/used/new', params: { draft: token } });
    });
  }

  return (
    <View style={styles.page}>
      <View style={styles.column}>
        <TopBar>
          <View style={styles.header}>
            <View style={styles.headerSide}>
              <Pressable accessibilityRole="button" accessibilityLabel="뒤로 가기" onPress={goBack} style={styles.icon}>
                <Ionicons name="arrow-back-outline" size={24} color={colors.text} />
              </Pressable>
            </View>
            <Text accessibilityRole="header" style={styles.title}>중고</Text>
            <View style={[styles.headerSide, styles.right]}>
              <Pressable accessibilityRole="button" accessibilityLabel="매물 검색" aria-expanded={searchOpen && !photoOpen && section === 'market'} onPress={toggleSearch} style={styles.icon}>
                <Ionicons name="search-outline" size={23} color={colors.text} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="채팅 목록" onPress={openChats} style={styles.icon}>
                <Ionicons name="chatbubbles-outline" size={23} color={colors.text} />
              </Pressable>
            </View>
          </View>
        </TopBar>

        <View style={styles.tabs}>
          {tabs.map(tab => (
            <Pressable key={tab.id} accessibilityRole="button" aria-pressed={section === tab.id} onPress={() => select(tab.id)} style={styles.tab}>
              <Text style={[styles.tabLabel, section === tab.id && styles.activeLabel]}>{tab.label}</Text>
              {section === tab.id && <View style={styles.underline} />}
            </Pressable>
          ))}
        </View>

        {section === 'market' && !photoOpen && searchOpen && (
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={colors.textMuted} />
            <TextInput accessibilityLabel="검색할 매물 이름" placeholder="어떤 육아용품을 찾으세요?" placeholderTextColor={colors.textMuted} autoFocus
              value={draft} onChangeText={setDraft} maxLength={100} onSubmitEditing={() => setSearch(draft.trim())}
              returnKeyType="search" style={styles.input} />
            <Pressable accessibilityRole="button" onPress={() => setSearch(draft.trim())} style={styles.searchButton}><Text style={styles.searchLabel}>검색</Text></Pressable>
          </View>
        )}
        {photoOpen ? (
          <UsedPhotoRegistration onBack={() => router.setParams({ view: undefined })} onManual={openManual} onDraft={openListingDraft} />
        ) : section === 'market' ? (
          <MarketFeed search={search} onPhoto={openPhoto} onManual={openManual} />
        ) : (
          <ScrollView key={section}>
            <UsedSections section={section} showExamples={isUsedDesignPreview} onOpenChats={openChats} onAddItem={openPhoto} />
          </ScrollView>
        )}
      </View>
    </View>
  );
}

function MarketFeed({ search, onPhoto, onManual }: { search: string; onPhoto: () => void; onManual: () => void }) {
  const { profile } = useProfile();
  const mySigungu = profile?.neighborhood?.sigungu ?? null;
  const [region, setRegion] = useState<string | null | undefined>(undefined);
  const sigungu = region === undefined ? mySigungu : region;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [category, setCategory] = useState<'all' | UsedCategory>('all');
  const [items, setItems] = useState<UsedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const request = useRef<AbortController | null>(null);

  const load = useCallback(async (refresh: boolean) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(!refresh);
    setRefreshing(refresh);
    setLoadError(false);
    if (!refresh) setItems([]);

    let query = supabase.from('used_items').select(USED_COLUMNS);
    if (sigungu) query = query.eq('neighborhood.sigungu', sigungu);
    if (category !== 'all') query = query.eq('category', category);
    if (search) query = query.regexIMatch('title', `***=${search}`);
    try {
      const { data, error } = await query.order('created_at', { ascending: false }).limit(50).abortSignal(controller.signal).returns<UsedItem[]>();
      if (controller.signal.aborted) return;
      if (error) throw error;
      setItems(data ?? []);
    } catch {
      if (!controller.signal.aborted) setLoadError(true);
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [category, sigungu, search]);

  useFocusEffect(useCallback(() => {
    void load(false);
    return () => request.current?.abort();
  }, [load]));

  return (
    <>
      <UsedMarketplace items={items} category={category} onCategory={setCategory} region={sigungu ?? '서울 전체'} onRegion={() => setPickerOpen(true)}
        onPhoto={onPhoto} onManual={onManual} onItem={item => router.push({ pathname: '/used/[id]', params: { id: item.id } })}
        loading={loading} refreshing={refreshing} onRefresh={() => void load(true)} loadError={loadError} />
      <RegionPicker visible={pickerOpen} value={sigungu} mySigungu={mySigungu} onSelect={setRegion} onClose={() => setPickerOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', backgroundColor: colors.background },
  column: { flex: 1, width: '100%', maxWidth: 680, backgroundColor: colors.surface },
  header: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerSide: { width: 88, flexDirection: 'row' },
  right: { justifyContent: 'flex-end' },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
  tabs: { flexDirection: 'row', paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  tab: { flex: 1, minHeight: 44, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { fontSize: 15, fontWeight: '600', color: '#625955', textAlign: 'center' },
  activeLabel: { color: '#A33C46', fontWeight: '800' },
  underline: { position: 'absolute', bottom: 0, left: 6, right: 6, height: 3, borderRadius: 2, backgroundColor: colors.primary },
  searchBox: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginTop: 10, paddingLeft: 12, gap: 6, borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  input: { minWidth: 0, flex: 1, paddingVertical: 10, fontSize: 16, color: colors.text },
  searchButton: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  searchLabel: { color: '#A33C46', fontSize: 14, fontWeight: '700' },
});
