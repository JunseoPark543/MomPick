import { fromBirthMonthDate, monthsOld } from './childAge';

// 새 글에 직접 쓸 수 있는 질문만 제시한다. URL과 초안에는 출생 연월을 넣지 않는다.
export function firstQuestion(birth: string | null) {
  if (!birth) return '우리 동네에서 유모차로 산책하기 좋은 길이 있을까요?';
  const months = monthsOld(fromBirthMonthDate(birth));
  if (months < 3) return '집에 돌아와서 가장 자주 쓰는 육아용품은 뭔가요?';
  if (months < 6) return '짧은 외출 때 꼭 챙겨 가는 물건이 궁금해요.';
  if (months < 12) return '요즘 아이와 함께 읽기 좋은 그림책이 있나요?';
  if (months < 18) return '집에서 자주 하는 놀이를 소개해 주실래요?';
  return '이번 주말에 아이와 어디로 나들이 가세요?';
}
