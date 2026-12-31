import type { LabLocale } from './types';

/* 자판기 안의 문구는 작품의 일부라 일본어로 둔다. 번역은 바깥 이름표에만 쓴다. */
export const LAB_COPY: Record<LabLocale, { region: string }> = {
  ko: { region: '도쿄 심야 자판기' },
  en: { region: 'Tokyo midnight vending machine' },
  jp: { region: '東京深夜自販機' },
};
