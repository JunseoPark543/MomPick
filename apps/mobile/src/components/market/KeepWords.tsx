import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

type Props = {
  text: string;
  style: StyleProp<TextStyle>;
  // 낱말 사이 간격 (글자 크기의 1/4 정도가 띄어쓰기 한 칸)
  gap?: number;
};

// 좁은 화면에서 '키즈 / 카페'처럼 낱말 중간에서 줄이 바뀌지 않게 띄어쓰기 단위로 나눠 그린다
export default function KeepWords({ text, style, gap = 5 }: Props) {
  return (
    <View accessible accessibilityLabel={text} style={[styles.row, { columnGap: gap }]}>
      {text.split(' ').map((word, i) => (
        <Text key={i} style={style}>
          {word}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexShrink: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
