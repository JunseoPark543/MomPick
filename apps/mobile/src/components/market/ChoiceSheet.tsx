import Ionicons from '@expo/vector-icons/Ionicons';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fontSize } from '@/constants/theme';

export type Choice = { key: string; label: string };

type Props = {
  visible: boolean;
  title: string;
  choices: Choice[];
  // 지금 고른 항목 (null 이면 '전체')
  value: string | null;
  allLabel: string;
  onSelect: (key: string | null) => void;
  onClose: () => void;
};

// 아래에서 올라오는 고르기 창 (지역 고르기 창과 같은 모양)
export default function ChoiceSheet({ visible, title, choices, value, allLabel, onSelect, onClose }: Props) {
  const options = [{ key: null, label: allLabel }, ...choices];
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="닫기" />
      <SafeAreaView edges={['bottom']} style={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <Pressable accessibilityLabel="닫기" onPress={onClose} hitSlop={10}>
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>
        <FlatList
          data={options}
          keyExtractor={(o) => o.key ?? 'all'}
          renderItem={({ item }) => {
            const selected = item.key === value;
            return (
              <Pressable
                accessibilityRole="button"
                aria-selected={selected}
                onPress={() => {
                  onSelect(item.key);
                  onClose();
                }}
                style={[styles.option, selected && styles.optionSelected]}>
                <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>{item.label}</Text>
                {selected ? <Ionicons name="checkmark" size={22} color={colors.primary} /> : null}
              </Pressable>
            );
          }}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    maxHeight: '70%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: 20,
  },
  optionSelected: {
    backgroundColor: colors.primarySoft,
  },
  optionLabel: {
    fontSize: fontSize.body,
    color: colors.text,
  },
  optionLabelSelected: {
    fontWeight: '700',
    color: colors.primary,
  },
});
