// 채팅 내용을 별도 서버로 보내거나 판별 결과를 저장하지 않는다.
export function chatRisk(message: string): string | null {
  const text = message.normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g, '');
  if (/(?:https?:\s*\/\/|www\.|(?:^|[^\w@])(?:[a-z\d-]+\.)+(?:com|net|org|kr|me|io|co|ly|app|xyz|shop|site|link|info|to|cc)(?:\b|\/))/i.test(text)) {
    return '외부 링크를 열거나 로그인·결제 정보를 입력하지 마세요.';
  }
  if (/(?:카\s*톡|카\s*카\s*오(?:톡)?|오픈\s*채팅|kakao(?:talk)?|텔레그램|telegram|ㅋ\s*ㅌ)/i.test(text)) {
    return '다른 메신저로 이동하자는 요청에 주의하세요. 맘픽 채팅에서 대화해 주세요.';
  }
  if (/(?:계\s*좌|선\s*입\s*금|먼저\s*입금|송금|입금해|은행\s*\d)|(?:^|[^\d])\d(?:[ -]?\d){9,15}(?!\d)/.test(text)) {
    return '연락처나 계좌번호를 공유하지 말고, 물건을 직접 확인한 뒤 거래하세요.';
  }
  return null;
}

export function needsSafetyReview(category: string) {
  return category === 'carseat' || category === 'feeding';
}
