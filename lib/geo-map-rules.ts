// The rules of geoMap() (ADR 0126 D9): what its layout noticed. The map is drawn either way.
export const geoMapRules = /* @__PURE__ */ Object.freeze({
  'geo-map-listed': {doc: 'geoMap(): 印の周りの 8 か所のどこにも置けない名前を、番号だけ地図に残して図の下の一覧に送った。範囲を広げるか、labels: \'list\' にする', scope: 'band'},
  'geo-map-markers-overlap': {doc: 'geoMap(): 2 つの印が近く、番号が隠れる(下の印の番号は描かない)。印は本当の位置から動かさない。bounds で範囲を狭めるか、地図を分ける', scope: 'band'},
  'geo-map-distorted': {doc: 'geoMap(): 表示する範囲の上端と下端で、東西の縮尺が 5% を超えてずれる(南北に広い範囲)。範囲を狭めるか、地図を分ける', scope: 'band'},
  'geo-map-simplified': {doc: 'geoMap(): 輪郭の線と道の形の点を、描く点が 2000 以下になるよう間引いた(誤差 0.5〜4px)。4px でも多ければ線が重い', scope: 'band'},
  'geo-map-outline-outside': {doc: 'geoMap(): 表示する範囲を通らない輪郭の線があり、描かない。要らなければ outlines から除く', scope: 'band'},
  'geo-map-unexplained': {doc: 'geoMap(): 立ち寄る順の点線があるのに legend: false で注記を消した。点線が道の形でないことが図に無い。legend を消さないか、本文で説明して accept する', scope: 'band'},
  'geo-map-routes-alike': {doc: 'geoMap(): 2 本の経路の色の明るさの差が L* 10 未満で、線の形も同じ。白黒で見分けられない。tone を変える', scope: 'band'},
  'geo-map-no-source': {doc: 'geoMap(): 輪郭の線か道の座標があるのに source が無い。OpenStreetMap 由来なら出典の表示が要る', scope: 'band'},
} as const);
