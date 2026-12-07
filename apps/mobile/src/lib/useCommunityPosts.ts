import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { fetchFeed, type Feed, type FeedFilter, type Post } from './posts';

const PAGE_SIZE = 20;
const LOAD_ERROR = '글을 불러오지 못했어요. 다시 시도해 주세요.';

type Options = FeedFilter & { feed: Feed; userId?: string | null; showPopular?: boolean; enabled?: boolean };
type Phase = 'loading' | 'refreshing' | 'more' | 'idle';
type FeedState = {
  key: string;
  posts: Post[];
  popularPosts: Post[];
  phase: Phase;
  hasMore: boolean;
  errorMessage: string;
};

function initialState(key: string): FeedState {
  return { key, posts: [], popularPosts: [], phase: 'loading', hasMore: false, errorMessage: '' };
}

export function useCommunityPosts({ feed, sigungu, cohortMonth, category, search, userId, showPopular, enabled = true }: Options) {
  const key = JSON.stringify([userId, feed, sigungu, cohortMonth, category, search, showPopular]);
  const [state, setState] = useState(() => initialState(key));
  const active = useRef<AbortController | null>(null);
  const cursor = useRef<number | null>(null);

  const fetchPage = useCallback(
    async (from: number, signal: AbortSignal) => {
      // 같은 페이지를 중복 요청하지 않도록 응답이 올 때까지 다음 위치를 비운다.
      cursor.current = null;
      try {
        const { data, error } = await fetchFeed(feed, { sigungu, cohortMonth, category, search }, from, PAGE_SIZE, signal);
        if (signal.aborted) return;
        if (error) throw error;
        const hasMore = data.length === PAGE_SIZE;
        cursor.current = hasMore ? from + data.length : null;
        setState(prev => {
          // 목록을 읽는 사이 새 글이 들어와도 같은 글을 두 번 표시하지 않는다.
          const seen = new Set(from ? prev.posts.map(post => post.id) : []);
          const posts = from ? [...prev.posts, ...data.filter(post => !seen.has(post.id))] : data;
          return { ...prev, posts, hasMore, phase: 'idle', errorMessage: '' };
        });
      } catch {
        if (!signal.aborted) {
          setState(prev => ({ ...prev, phase: 'idle', hasMore: false, errorMessage: LOAD_ERROR }));
        }
      }
    },
    [feed, sigungu, cohortMonth, category, search],
  );

  const reset = useCallback((refreshing: boolean) => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setState(prev => refreshing && prev.key === key
      ? { ...prev, phase: 'refreshing', errorMessage: '' }
      : initialState(key));

    if (showPopular) {
      void fetchFeed('best', { sigungu, cohortMonth }, 0, 2, controller.signal)
        .then(({ data }) => {
          if (!controller.signal.aborted) setState(prev => ({ ...prev, popularPosts: data ?? [] }));
        })
        .catch(() => {
          if (!controller.signal.aborted) setState(prev => ({ ...prev, popularPosts: [] }));
        });
    }
    return fetchPage(0, controller.signal);
  }, [key, showPopular, sigungu, cohortMonth, fetchPage]);

  useFocusEffect(useCallback(() => {
    if (!enabled) return;
    void reset(false);
    return () => {
      active.current?.abort();
      active.current = null;
      cursor.current = null;
    };
  }, [reset, enabled]));

  const refresh = () => reset(true);
  const loadMore = () => {
    if (state.key !== key || cursor.current === null || !active.current) return;
    setState(prev => ({ ...prev, phase: 'more' }));
    void fetchPage(cursor.current, active.current.signal);
  };
  const visible = state.key === key ? state : initialState(key);
  return {
    posts: visible.posts,
    popularPosts: visible.popularPosts,
    errorMessage: visible.errorMessage,
    hasMore: visible.hasMore,
    loading: visible.phase === 'loading',
    refreshing: visible.phase === 'refreshing',
    loadingMore: visible.phase === 'more',
    refresh,
    loadMore,
  };
}
