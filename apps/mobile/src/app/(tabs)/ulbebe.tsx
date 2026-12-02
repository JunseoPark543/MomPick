import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import TopBar from '@/components/TopBar';
import { colors, fontSize } from '@/constants/theme';

export default function UlbebeScreen() {
  return (
    <View style={styles.container}>
      <TopBar>
        <Text accessibilityRole="header" style={styles.heading}>
          울베베
        </Text>
      </TopBar>
      <View style={styles.content}>
        <View style={styles.icon} aria-hidden>
          <Ionicons name="hourglass-outline" size={32} color={colors.primary} />
        </View>
        <Text style={styles.message}>준비 중이에요</Text>
      </View>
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
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  message: {
    fontSize: fontSize.title,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
  },
});
