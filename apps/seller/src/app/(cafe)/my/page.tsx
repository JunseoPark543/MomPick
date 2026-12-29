import MyView from "./MyView";

// 신청 현황: 로그인 확인과 신청서 불러오기가 끝난 뒤 표시된다 (관리자 웹 instagram 화면과 같은 방식)
export const instant = false;

export default function Page() {
  return <MyView />;
}
