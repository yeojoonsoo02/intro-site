// 외주 문의 폼의 선택지. 폼(클라이언트)과 /api/inquiry(서버)가 같이 쓴다 —
// 'use client' 파일에서 가져오면 서버에서는 값이 아닌 참조가 되므로 따로 둔다.
export const INQUIRY_PRODUCTS = ['landing', 'viral', 'other'] as const
export type InquiryProduct = (typeof INQUIRY_PRODUCTS)[number]

export const INQUIRY_BUDGETS = ['undecided', 'under30', '30to80', '80to150', 'over150'] as const
export type InquiryBudget = (typeof INQUIRY_BUDGETS)[number]
