import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '@/constants/theme';

type Props = {
  label: string;
  onPress: () => void;
  selected?: boolean;
  icon?: ComponentProps<typeof Ionicons>['name'];
  // 누르면 고르는 창이 열리는 칩 (▾ 표시)
  menu?: boolean;
  accessibilityLabel?: string;
};

// 마켓 목록 위쪽의 정렬·필터 칩. 켜진 칩은 진하게 칠한다.
export default function FilterChip({ label, onPress, selected = false, icon, menu = false, accessibilityLabel }: Props) {
  const tint = selected ? '#FFFFFF' : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      aria-pressed={menu ? undefined : selected}
      onPress={onPress}
      hitSlop={{ top: 2, bottom: 2 }}
      style={({ pressed }) => [styles.chip, selected && styles.selected, pressed && styles.pressed]}>
      {selected && !menu ? <Ionicons name="checkmark" size={16} color={tint} /> : icon ? <Ionicons name={icon} size={16} color={tint} /> : null}
      <Text style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
      {menu ? <Ionicons name="chevron-down" size={16} color={tint} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E3D9D1',
    backgroundColor: colors.surface,
  },
  selected: {
    borderColor: colors.text,
    backgroundColor: colors.text,
  },
  pressed: {
    opacity: 0.8,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.text,
  },
  selectedLabel: {
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
