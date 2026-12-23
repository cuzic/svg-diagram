// The rules of calendar() (ADR 0130 D9): what its layout noticed. The figure is drawn either way.
export const calendarRules = /* @__PURE__ */ Object.freeze({
  'calendar-listed': {doc: 'calendar(): 名前がマスに入らない予定・帯・休み、1 日に入りきらない予定、段に入らない帯を、図の下の番号の一覧に送った。幅を広げるか、名前を短くするか、maxPerDay を増やす', scope: 'band'},
  'calendar-narrow': {doc: 'calendar(): 1 マスが 48px(canvas では geometryScale 倍)より狭い。名前はほぼすべて番号になる。図を広くする(幅 440 で 56px)', scope: 'band'},
} as const);
