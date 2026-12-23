// The rules of terminal() (ADR 0137 D7): what its layout noticed. The figure is drawn either way.
export const terminalRules = /* @__PURE__ */ Object.freeze({
  'terminal-wrapped': {doc: 'terminal(): コマンドが続きの記号で折れた。見たとおりに打っても 1 つのコマンドとして動く。width を広げるか、短いオプションにする(折れたままでよければこのまま)', scope: 'band'},
  'terminal-long-command': {doc: 'terminal(): コマンドが 3 行以上に折れた。受講者が打ち間違えやすい。スクリプトにするか、手順を分ける', scope: 'band'},
  'terminal-too-many-lines': {doc: 'terminal(): 枠の中の行(折った後)が 14 行を超えた。スライドで文字が小さくなる。手順を 2 つの図かスライドに分ける', scope: 'band'},
  'terminal-slot-like': {doc: 'terminal(): コマンドの文字に、置き換える所に見える文字(<…>、YOUR_、xxx、○○)があり、slot(…) になっていない。slot で印を付ける', scope: 'band'},
  'terminal-slot-space': {doc: 'terminal(): 引用符の外の置き換える所の見本に空白がある。空白を入れて写すと 2 つの引数になる。引用符で囲む', scope: 'band'},
  'terminal-note-long': {doc: 'terminal(): 右の注が 20 字を超えた。注は一言にし、説明はスライドの lead かノートへ', scope: 'band'},
} as const);
