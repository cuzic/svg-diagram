// The rules of routeStrip() (ADR 0125 D8): what its layout noticed. The figure is drawn either way.
export const routeStripRules = /* @__PURE__ */ Object.freeze({
  'route-strip-padded': {doc: 'routeStrip(): 文字が入らない短い区間に、時間を表さない余白(細い線)を足した。太い帯と点線は時間に比例したまま。図の下の注記が細い線の意味を言う', scope: 'band'},
  'route-strip-distorted': {doc: 'routeStrip(): 1 本の線の 40% より多くが、時間を表さない余白。height を大きくするか、短い立ち寄りをまとめるか、時間を表さないなら steps を使う', scope: 'band'},
  'route-strip-narrow': {doc: 'routeStrip(): 場所の名前の欄が 180px(canvas では geometryScale 倍)より狭い。図を広くするか、名前を短くする', scope: 'band'},
  'route-strip-unexplained': {doc: 'routeStrip(): 余白の細い線があるのに legend: false で注記を消した。細い線の意味が図に無い。legend を消さないか、本文で説明して accept する', scope: 'band'},
} as const);
