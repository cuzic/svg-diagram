import type { Declares, HandleOf } from '../strict.ts';
import type { ChatBand, ChatInput, ChatOpts } from '../types/chat.ts';
export type { ChatBand, ChatInput, ChatMessage, ChatOpts, ChatSheet } from '../types/chat.ts';
/** The ids of the blanks of a worksheet or a list, for the handle types (a literal worksheet declares its slot keys). */
type Lines<S> = S extends {
    panels: readonly {
        dialogue: readonly unknown[];
    }[];
} ? S['panels'][number]['dialogue'][number] : S extends {
    dialogue: readonly unknown[];
} ? S['dialogue'][number] : never;
type SlotIds<D> = D extends {
    slots?: infer Slots;
} ? Extract<keyof NonNullable<Slots>, string> : never;
/**
 * A chat screen: the dialogue stacked from the top, the `self` speaker (default `me`) on the right, the others on the left with a round face and their name.
 * It takes the same worksheet as comic(), so a value of a blank is drawn the same in both.
 *   chat({version: 1, title: '相談', cast: {me: {name: '私'}, ai: {name: 'アシスタント'}}, dialogue: [{id: 'a', who: 'me', kind: 'say', tpl: '{doc}をまとめてください'}], ...}, {input: true})
 */
export declare function chat<const Id extends string = never, const Sheet extends ChatInput = ChatInput>(sheet: Sheet, opts?: ChatOpts & {
    id?: Id;
}): ChatBand & Declares<Id | SlotIds<Lines<Sheet>>> & HandleOf<Id>;
