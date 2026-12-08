import type { DeptId, Effect, IndustryId, TaskChoice } from '../types'

export interface TaskTemplate {
  id: string
  dept: DeptId
  title: string
  icon: string
  industries?: IndustryId[]
  /** Việc hệ thống do luật hoặc tình trạng sinh ra, không rút ngẫu nhiên. */
  system?: boolean
  needsBranch: boolean
  cost: number
  dueIn: number
  weight: number
  /** Số tháng tối thiểu trước khi việc này xuất hiện lại cho cùng chi nhánh. */
  cooldown?: number
  choices: TaskChoice[]
  expire: Effect[]
  ruleKey?: string
}

const skip: TaskChoice = { id: 'skip', label: 'Bỏ qua', cashCost: 0, effects: [] }

export const taskTemplates: TaskTemplate[] = [
  // Mua hàng
  { id: 'choose_quality', dept: 'purchasing', title: 'Chọn chất lượng nguyên liệu, hàng hóa', icon: 'sliders', needsBranch: true, cost: 1, dueIn: 1, weight: 3,
    choices: [
      { id: 'up', label: 'Nâng 1 mức chất lượng (giá vốn tăng)', cashCost: 0, effects: [{ kind: 'quality', delta: 1 }] },
      { id: 'keep', label: 'Giữ nguyên', cashCost: 0, effects: [] },
      { id: 'down', label: 'Hạ 1 mức chất lượng (giá vốn giảm)', cashCost: 0, effects: [{ kind: 'quality', delta: -1 }] },
    ], expire: [] },
  { id: 'negotiate_supplier', dept: 'purchasing', title: 'Đàm phán với nhà cung cấp', icon: 'handshake', needsBranch: false, cost: 2, dueIn: 1, weight: 2,
    choices: [
      { id: 'discount', label: 'Đàm phán giảm 5% giá nhập trong 6 tháng', cashCost: 0, effects: [{ kind: 'cogsPct', pct: -5, months: 6 }] },
      { id: 'credit', label: 'Xin trả chậm tiền hàng 1 tháng, trong 6 tháng', cashCost: 0, effects: [{ kind: 'supplierCredit', months: 6 }] },
      skip,
    ], expire: [] },
  { id: 'bulk_lot', dept: 'purchasing', title: 'Nhà cung cấp chào lô hàng lớn', icon: 'package', industries: ['retail'], needsBranch: true, cost: 1, dueIn: 1, weight: 2,
    choices: [
      { id: 'buy', label: 'Nhập lô 300.000.000 ₫ (được giảm giá mua sỉ)', cashCost: 300_000_000, effects: [{ kind: 'restock', value: 300_000_000 }] },
      skip,
    ], expire: [] },
  { id: 'seasonal_menu', dept: 'purchasing', title: 'Đổi thực đơn theo mùa', icon: 'chef-hat', industries: ['restaurant'], needsBranch: false, cost: 1, dueIn: 1, weight: 2,
    choices: [
      { id: 'do', label: 'Đổi thực đơn (khách tăng 5% trong 3 tháng)', cashCost: 5_000_000, effects: [{ kind: 'demandPct', pct: 5, months: 3 }] },
      skip,
    ], expire: [] },
  // Mặt bằng
  { id: 'lease_renewal', dept: 'premises', title: 'Gia hạn hợp đồng thuê mặt bằng', icon: 'file-signature', needsBranch: true, cost: 2, dueIn: 2, weight: 2, cooldown: 12,
    choices: [
      { id: 'accept', label: 'Gia hạn, chấp nhận tăng 5% tiền thuê', cashCost: 0, effects: [{ kind: 'rentPct', pct: 5 }] },
      { id: 'negotiate', label: 'Thuê môi giới đàm phán giữ giá', cashCost: 3_000_000, effects: [] },
    ], expire: [{ kind: 'rentPct', pct: 15 }] },
  { id: 'repair', dept: 'premises', title: 'Cửa hàng cần sửa chữa', icon: 'hammer', needsBranch: true, cost: 1, dueIn: 2, weight: 2, cooldown: 6,
    choices: [
      { id: 'fix', label: 'Sửa ngay', cashCost: 15_000_000, effects: [{ kind: 'service', delta: 5 }] },
      skip,
    ], expire: [{ kind: 'service', delta: -10 }] },
  { id: 'facade', dept: 'premises', title: 'Cải tạo mặt tiền', icon: 'paint-roller', needsBranch: true, cost: 2, dueIn: 1, weight: 1,
    choices: [
      { id: 'do', label: 'Cải tạo (vị trí dễ thấy hơn)', cashCost: 40_000_000, effects: [{ kind: 'location', delta: 8 }] },
      skip,
    ], expire: [] },
  // Pháp lý: việc ngẫu nhiên
  { id: 'labor_contracts', dept: 'legal', title: 'Rà soát hợp đồng lao động', icon: 'file-text', needsBranch: false, cost: 1, dueIn: 2, weight: 2,
    choices: [{ id: 'do', label: 'Rà soát và ký bổ sung', cashCost: 2_000_000, effects: [] }],
    expire: [{ kind: 'violation', reason: 'Hợp đồng lao động không đầy đủ' }] },
  { id: 'fire_safety', dept: 'legal', title: 'Kiểm tra phòng cháy chữa cháy', icon: 'flame', needsBranch: true, cost: 1, dueIn: 2, weight: 1,
    choices: [{ id: 'do', label: 'Trang bị đủ thiết bị', cashCost: 8_000_000, effects: [] }],
    expire: [{ kind: 'fine', amount: 20_000_000, reason: 'Thiếu thiết bị phòng cháy' }, { kind: 'violation', reason: 'Thiếu thiết bị phòng cháy' }] },
  // Pháp lý: việc hệ thống
  { id: 'tax_filing', dept: 'legal', title: 'Kê khai thuế', icon: 'receipt', system: true, needsBranch: false, cost: 2, dueIn: 1, weight: 0, ruleKey: 'household.filing_months',
    choices: [
      { id: 'self', label: 'Tự kê khai', cashCost: 0, effects: [{ kind: 'taxFiled' }] },
      { id: 'service', label: 'Thuê dịch vụ kế toán (tốn ít sức xử lý hơn)', cashCost: 2_000_000, effects: [{ kind: 'taxFiled' }] },
    ], expire: [] },
  { id: 'revenue_notice', dept: 'legal', title: 'Thông báo doanh thu năm', icon: 'clipboard-list', system: true, needsBranch: false, cost: 1, dueIn: 1, weight: 0, ruleKey: 'household.revenue_notice_month',
    choices: [{ id: 'do', label: 'Gửi thông báo doanh thu', cashCost: 0, effects: [{ kind: 'revenueNotified' }] }],
    expire: [{ kind: 'fine', amount: 5_000_000, reason: 'Thông báo doanh thu trễ' }, { kind: 'violation', reason: 'Thông báo doanh thu trễ' }] },
  { id: 'food_permit', dept: 'legal', title: 'Gia hạn giấy chứng nhận an toàn thực phẩm', icon: 'shield-check', system: true, industries: ['restaurant'], needsBranch: true, cost: 1, dueIn: 2, weight: 0,
    choices: [{ id: 'do', label: 'Gia hạn (hiệu lực 3 năm)', cashCost: 5_000_000, effects: [{ kind: 'permit', permit: 'food_safety', months: 36 }] }],
    expire: [] },
  { id: 'einvoice_register', dept: 'legal', title: 'Đăng ký hóa đơn điện tử', icon: 'file-check', system: true, needsBranch: false, cost: 1, dueIn: 1, weight: 0, ruleKey: 'household.einvoice_above',
    choices: [{ id: 'do', label: 'Đăng ký và mua phần mềm hóa đơn', cashCost: 3_000_000, effects: [{ kind: 'einvoice' }] }],
    expire: [] },
  // Tài chính
  { id: 'reconcile', dept: 'finance', title: 'Đối chiếu sổ sách', icon: 'book-open', needsBranch: false, cost: 2, dueIn: 1, weight: 2,
    choices: [{ id: 'do', label: 'Đối chiếu', cashCost: 0, effects: [] }],
    expire: [{ kind: 'fine', amount: 3_000_000, reason: 'Sai lệch sổ sách' }] },
  { id: 'collect_debt', dept: 'finance', title: 'Thu công nợ khách sỉ', icon: 'hand-coins', industries: ['retail'], needsBranch: false, cost: 1, dueIn: 1, weight: 3,
    choices: [
      { id: 'call', label: 'Gọi điện đòi nợ (thu sớm 30% công nợ)', cashCost: 0, effects: [{ kind: 'collectReceivables', pct: 30, discountBp: 0 }] },
      { id: 'discount', label: 'Chiết khấu 2% để thu sớm 60% công nợ', cashCost: 0, effects: [{ kind: 'collectReceivables', pct: 60, discountBp: 200 }] },
      skip,
    ], expire: [] },
  // Nhân sự
  { id: 'hire', dept: 'hr', title: 'Tuyển thêm nhân viên', icon: 'user-plus', needsBranch: true, cost: 1, dueIn: 1, weight: 2,
    choices: [{ id: 'hire', label: 'Tuyển 1 người', cashCost: 2_000_000, effects: [{ kind: 'staff', delta: 1 }, { kind: 'service', delta: 8 }] }, skip],
    expire: [] },
  { id: 'raise', dept: 'hr', title: 'Nhân viên đề nghị tăng lương', icon: 'badge-dollar-sign', needsBranch: true, cost: 1, dueIn: 1, weight: 2,
    choices: [
      { id: 'raise', label: 'Tăng lương 10%', cashCost: 0, effects: [{ kind: 'wagePct', pct: 10 }, { kind: 'service', delta: 5 }] },
      { id: 'keep', label: 'Giữ nguyên lương', cashCost: 0, effects: [{ kind: 'service', delta: -5 }] },
    ], expire: [{ kind: 'staff', delta: -1 }, { kind: 'service', delta: -10 }] },
  { id: 'training', dept: 'hr', title: 'Đào tạo kỹ năng phục vụ', icon: 'graduation-cap', needsBranch: true, cost: 1, dueIn: 1, weight: 1,
    choices: [{ id: 'do', label: 'Mở lớp đào tạo', cashCost: 10_000_000, effects: [{ kind: 'service', delta: 10 }] }, skip],
    expire: [] },
  // Marketing
  { id: 'ads', dept: 'marketing', title: 'Chạy quảng cáo mạng xã hội', icon: 'megaphone', needsBranch: false, cost: 1, dueIn: 1, weight: 3,
    choices: [
      { id: 'small', label: 'Gói nhỏ', cashCost: 10_000_000, effects: [{ kind: 'awareness', delta: 10 }] },
      { id: 'big', label: 'Gói lớn', cashCost: 30_000_000, effects: [{ kind: 'awareness', delta: 25 }] },
      skip,
    ], expire: [] },
  { id: 'promo', dept: 'marketing', title: 'Chương trình khuyến mãi', icon: 'ticket-percent', needsBranch: false, cost: 1, dueIn: 1, weight: 2,
    choices: [{ id: 'do', label: 'Khuyến mãi 2 tháng (khách tăng 15%)', cashCost: 15_000_000, effects: [{ kind: 'demandPct', pct: 15, months: 2 }] }, skip],
    expire: [] },
  // Kho vận
  { id: 'stocktake', dept: 'logistics', title: 'Kiểm kê kho', icon: 'clipboard-check', needsBranch: false, cost: 1, dueIn: 1, weight: 2,
    choices: [{ id: 'do', label: 'Kiểm kê', cashCost: 0, effects: [] }],
    expire: [{ kind: 'cogsPct', pct: 3, months: 3 }] },
  { id: 'delivery', dept: 'logistics', title: 'Tối ưu tuyến giao hàng', icon: 'truck', needsBranch: false, cost: 2, dueIn: 1, weight: 1,
    choices: [{ id: 'do', label: 'Tối ưu (giá vốn giảm 3% trong 12 tháng)', cashCost: 20_000_000, effects: [{ kind: 'cogsPct', pct: -3, months: 12 }] }, skip],
    expire: [] },
]
