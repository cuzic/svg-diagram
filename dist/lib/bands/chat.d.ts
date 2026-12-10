import type { BandDef, WithBandDef } from '../band-def.ts';
import { chat as build } from '../dsl/chat.ts';
import type { ChatBand, ChatInput, ChatOpts, LaidOutChat } from '../types/chat.ts';
/** Builds a chat band for renderBands(). */
export declare function chat<const Id extends string = never, const Sheet extends ChatInput = ChatInput>(sheet: Sheet, opts?: ChatOpts & {
    id?: Id;
}): WithBandDef<ReturnType<typeof build<Id, Sheet>>, LaidOutChat>;
/** @internal The placed chat among the placed bands. */
export declare const isLaidOutChat: (b: {
    type: string;
}) => b is LaidOutChat;
/** @internal Definition used by the full renderer. */
export declare const chatDefinition: BandDef<ChatBand, LaidOutChat>;
