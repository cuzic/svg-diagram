import type { ComicFinding } from '../types/comic.ts';
import type { Finding } from '../types/verdicts.ts';
export declare const comicRuleDocs: {
    readonly 'comic-bubble-wide': {
        readonly scope: 'band';
        readonly doc: 'マンガ(comic)のふきだしの文が全角 11 字(内側 198px)より広い、またはチャット(chat)の吹き出しが列の幅を超える(穴の長さ + 後ろのひらがな、または語が長い)。穴を短くするか、ひらがなを減らす';
    };
    readonly 'comic-orphan-line': {
        readonly scope: 'band';
        readonly doc: 'マンガ(comic)・チャット(chat)のふきだしの最後の行が 2 字以下(「…」「ね。」)。広げても直らなかった。台詞を言い換えて、最後の行を長くするか前の行に収める';
    };
    readonly 'comic-follower-split': {
        readonly scope: 'band';
        readonly doc: 'マンガ(comic)・チャット(chat)のふきだしで、穴の後ろのひらがなの連なり(3 字以下)が穴から切り離されている(助詞が次の行に回る、連なりの途中で割れる)。穴と一緒の行に収まるように言い換える';
    };
    readonly 'comic-value-invalid': {
        readonly scope: 'band';
        readonly doc: 'マンガの穴の値が空白だけ、複数行、制御文字を含む、最大字数を超える、または指定された候補にない。穴の規則に合う値を入力する';
    };
    readonly 'comic-values-unknown': {
        readonly scope: 'band';
        readonly doc: 'マンガの穴の定義にない id が values にある。定義済みの穴の id を使う';
    };
    readonly 'slot-overflow': {
        readonly scope: 'band';
        readonly doc: 'マンガの穴の文字が 14px でも収まらず、穴の矩形で切れる。穴の値や飛ばしの文言を短くする';
    };
};
/** The rules of chat()'s own problems (its shared rules are comic's, named for both bands). */
export declare const chatRuleDocs: {
    readonly 'chat-self-missing': {
        readonly scope: 'band';
        readonly doc: 'チャット(chat)で `self` を省いたのに `cast` に `me` が無く、全員が左に並ぶ。chat(sheet, {self: \'<castのキー>\'}) で右に置く人を指定する';
    };
    readonly 'chat-speaker-unknown': {
        readonly scope: 'band';
        readonly doc: 'チャット(chat)の台詞の話し手(who)が `cast` にない。cast に足すか、who を直す';
    };
    readonly 'chat-name-wide': {
        readonly scope: 'band';
        readonly doc: 'チャット(chat)の話し手の名前が、顔の横に残る幅より広く、枠の外に出る。名前を短くする、fontSize を小さくする、または width で帯を広げる';
    };
};
export declare function comicAcceptHint(rule: string): string | undefined;
/** Fold layout diagnostics into the diagram verdict. Filled values are checked by renderComic. */
export declare function comicProblems(band: {
    findings: readonly ComicFinding[];
}, label?: string): {
    rule: import("../types/comic.ts").ComicRule;
    severity: 'problem';
    message: string;
}[];
export declare function comicAdvice(band: {
    findings: readonly ComicFinding[];
}): Finding[];
