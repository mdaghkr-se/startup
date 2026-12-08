import type { EndingId } from '../types'

export const endingTexts: Record<EndingId, { title: string; cause: string; icon: string }> = {
  cash_out: { title: 'Cạn tiền mặt', cause: 'Chi phí tăng cao hơn doanh thu và không được kiểm soát.', icon: 'flame' },
  debt_default: { title: 'Không trả được nợ', cause: 'Khoản vay đến hạn nhưng doanh nghiệp không xoay xở được tiền trả.', icon: 'landmark' },
  cashflow_chaos: { title: 'Mất kiểm soát dòng tiền', cause: 'Tiền vào và tiền ra không được quản lý, tiền mặt âm.', icon: 'shuffle' },
  penalty_suspension: { title: 'Phạt hoặc đình chỉ', cause: 'Thiếu sót thủ tục pháp lý và thuế dẫn tới tiền phạt hoặc bị đình chỉ.', icon: 'gavel' },
  profitable_but_broke: { title: 'Phá sản dù đang có lãi', cause: 'Sổ sách có lãi nhưng tiền nằm ở công nợ và hàng tồn, tiền mặt hết.', icon: 'scale' },
  lost_customers: { title: 'Mất khách vào đối thủ', cause: 'Đối thủ cùng khu vực, cùng ngành chiếm dần khách của doanh nghiệp.', icon: 'users' },
}

export const endingThresholds = {
  penaltyShareBp: 1500,
  shareDropBp: 4000,
  costGrowthGapBp: 1000,
}
