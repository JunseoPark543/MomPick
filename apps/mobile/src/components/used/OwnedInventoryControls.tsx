import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '@/constants/theme';
import type { OwnedItem } from '@/lib/ownedItems';
import { STATUS_LABELS } from '@/lib/used';

export const usageLabels = { unknown: '사용 여부 미확인', in_use: '사용 중', not_in_use: '미사용 · 정리 후보' } as const;

export function itemStatus(item: OwnedItem) {
  return item.listing_status ? STATUS_LABELS[item.listing_status] : usageLabels[item.usage_status];
}

export function InventoryAction({ label, onPress, primary, disabled, icon }: {
  label: string; onPress: () => void; primary?: boolean; disabled?: boolean; icon?: ComponentProps<typeof Ionicons>['name'];
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.action, primary && s.primary, (pressed || disabled) && s.dim]}>
    {icon && <Ionicons name={icon} size={18} color={primary ? colors.surface : colors.primary} />}
    <Text style={[s.actionLabel, primary && s.onPrimary]}>{label}</Text>
  </Pressable>;
}

export function useInventoryAction() {
  const active = useRef(false);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useFocusEffect(useCallback(() => {
    active.current = true;
    setBusy(lock.current);
    return () => { active.current = false; };
  }, []));

  async function run(action: () => Promise<void>, fallback: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch {
      if (active.current) setError(fallback);
    } finally {
      lock.current = false;
      if (active.current) setBusy(false);
    }
  }
  return { active, run, busy, error, setError };
}

export const s = StyleSheet.create({
  page: { padding: 16, paddingBottom: 28, gap: 14, backgroundColor: colors.surface },
  heading: { color: colors.text, fontSize: 21, lineHeight: 29, fontWeight: '800' },
  subhead: { color: colors.text, fontSize: 16, lineHeight: 23, fontWeight: '700' },
  note: { color: '#766A65', fontSize: 14, lineHeight: 21 },
  error: { color: colors.error, fontSize: 14, lineHeight: 21 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 13, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 5, backgroundColor: colors.surface },
  primary: { backgroundColor: colors.primary, borderColor: colors.primary },
  actionLabel: { fontSize: 14, fontWeight: '700', color: colors.text },
  onPrimary: { color: colors.surface },
  dim: { opacity: 0.6 },
  card: { borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12, gap: 10, backgroundColor: colors.surface },
  photo: { width: '100%', aspectRatio: 1.65, maxHeight: 320, borderRadius: 12, backgroundColor: colors.background },
  option: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 11, borderWidth: 1, borderColor: colors.border, borderRadius: 16 },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  selectedLabel: { color: '#A93649' },
});
