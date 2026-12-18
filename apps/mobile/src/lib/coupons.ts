import { areGradesVisible, isSterilizationEnabled } from '@/constants/launch';
import { formatNumber } from '@/lib/format';
import { supabase } from '@/lib/supabase';

export type CouponKind = 'market_amount' | 'market_free_shipping' | 'sterilization_percent' | 'used_fee_percent';

export type UserCoupon = {
  id: string;
  issued_at: string;
  expires_at: string;
  used_at: string | null;
  template: {
    name: string;
    grant_level: number | null;
    kind: CouponKind;
    value: number;
    min_order: number;
    funded_by: 'platform' | 'seller' | 'shared';
  };
};

export const COUPON_KIND_LABELS: Record<CouponKind, string> = {
  market_amount: '마켓 할인',
  market_free_shipping: '무료배송',
  sterilization_percent: '살균 할인',
  used_fee_percent: '안전결제 수수료 할인',
};

const COLUMNS = 'id, issued_at, expires_at, used_at, template:coupon_templates(name, grant_level, kind, value, min_order, funded_by)';

// 내 쿠폰 (kinds 를 주면 그 종류 중 지금 쓸 수 있는 것만)
export async function fetchMyCoupons(kinds?: CouponKind[]): Promise<UserCoupon[]> {
  let query = supabase.from('user_coupons').select(COLUMNS).order('expires_at');
  if (kinds) query = query.is('used_at', null).gt('expires_at', new Date().toISOString());
  const { data } = await query.returns<UserCoupon[]>();
  return (data ?? [])
    .filter(({ template }) => template && (isSterilizationEnabled || template.kind !== 'sterilization_percent'))
    .filter(({ template }) => !kinds || kinds.includes(template.kind))
    .map((coupon) => {
      // 이미 받은 쿠폰은 이름에 포함된 등급만 가리고 할인액·기한은 유지한다.
      if (areGradesVisible || coupon.template.grant_level == null) return coupon;
      return { ...coupon, template: { ...coupon.template, name: '맘픽 혜택 쿠폰' } };
    });
}

export function couponBenefit(c: UserCoupon): string {
  const t = c.template;
  if (t.kind === 'market_free_shipping') return '배송비 무료';
  if (t.kind === 'market_amount') return `${formatNumber(t.value)}원 할인`;
  return `${t.value}% 할인`;
}
